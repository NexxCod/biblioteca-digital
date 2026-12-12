// backend/controllers/zipDownloadController.js
//
// POST /api/files/zip  body: { ids: [fileId, ...] }
//
// Descarga varios archivos juntos en un .zip armado en streaming (no se
// guarda nada en disco ni se arma el zip entero en memoria).
//
// Decisiones (documentadas también en README.md, «Descarga múltiple en .zip»):
// - Permisos: cada archivo pasa por `userCanAccessFile`, la MISMA regla que la
//   descarga individual (POST /api/files/:id/access). Si UNO no existe o no se
//   puede ver, se rechaza TODO el pedido (404 / 403 con los ids) antes de
//   escribir un solo byte: nunca se arma un zip a medias por permisos.
// - Topes: hasta ZIP_MAX_ARCHIVOS archivos (50) y ZIP_MAX_TOTAL_MB (300 MB)
//   sumando el `size` guardado. Mientras se transmite se cuentan los bytes
//   reales; si superan el tope (+10 % de holgura, por si el `size` guardado
//   está desactualizado) se corta la descarga.
// - Enlaces (video_link / generic_link) no van en el zip: se listan con su
//   URL en LEEME.txt dentro del zip.
// - Si un archivo no se puede leer del almacenamiento (p. ej. se borró en
//   Drive), se omite y se lista en LEEME.txt; los demás se descargan. Si
//   falla A MITAD de transmitirse, la descarga se corta (el zip quedaría
//   corrupto) y el navegador la muestra como fallida.
// - Nombres: saneados (sin rutas, caracteres inválidos ni nombres reservados
//   de Windows) y sin colisiones: «informe.pdf», «informe (2).pdf».
// - Acceso: cada archivo incluido se anota con `recordFileAccess` y la acción
//   "download", igual que la descarga individual, al terminar el zip.
// - Nunca viajan al cliente ids de Drive, tokens ni URLs firmadas: el
//   contenido se lee en el servidor con las credenciales del backend.

import path from "node:path";
import { Transform } from "node:stream";
import archiver from "archiver";
import mongoose from "mongoose";
import File from "../models/File.js";
import { getActiveGoogleDriveClient } from "../config/googleDriveConfig.js";
import {
  userCanAccessFile,
  recordFileAccess,
} from "./fileAccessController.js";

const numeroDeEntorno = (valor, porDefecto) => {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : porDefecto;
};

const ZIP_MAX_ARCHIVOS = numeroDeEntorno(process.env.ZIP_MAX_ARCHIVOS, 50);
const ZIP_MAX_TOTAL_MB = numeroDeEntorno(process.env.ZIP_MAX_TOTAL_MB, 300);
const HOLGURA_TRANSMISION = 1.1;
const NOMBRE_LEEME = "LEEME.txt";
const TIPOS_ENLACE = new Set(["video_link", "generic_link"]);
const LARGO_MAXIMO_NOMBRE = 150;
const RESERVADOS_WINDOWS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

const esEnlace = (file) => TIPOS_ENLACE.has(file?.fileType);

const separarExtension = (nombre) => {
  const ext = path.extname(nombre);
  // Una «extensión» absurdamente larga es parte del nombre.
  if (!ext || ext.length > 16 || ext === nombre) return { base: nombre, ext: "" };
  return { base: nombre.slice(0, -ext.length), ext };
};

// Nombre seguro para una entrada del zip: sin separadores de ruta (no hay
// «../» posible), sin caracteres de control ni inválidos en Windows, sin
// puntos/espacios al inicio o final y sin nombres reservados (CON, NUL…).
const sanearNombre = (nombre) => {
  let n = String(nombre ?? "").normalize("NFC");
  n = n.replace(/[\u0000-\u001f\u007f]/g, "");
  n = n.replace(/[/\\?%*:|"<>]/g, "_");
  n = n.replace(/\s+/g, " ").trim();
  n = n.replace(/^[.\s]+/, "").replace(/[.\s]+$/, "");
  if (!n) n = "archivo";

  let { base, ext } = separarExtension(n);
  if (!base) base = "archivo";
  if (RESERVADOS_WINDOWS.test(base)) base = `_${base}`;
  if (base.length + ext.length > LARGO_MAXIMO_NOMBRE) {
    base = base.slice(0, LARGO_MAXIMO_NOMBRE - ext.length).trim() || "archivo";
  }
  return `${base}${ext}`;
};

// Evita colisiones (sin distinguir mayúsculas, como Windows y macOS).
// `usados` es un Set de nombres en minúscula que se va llenando.
const nombreUnico = (nombre, usados) => {
  const { base, ext } = separarExtension(nombre);
  let candidato = nombre;
  let i = 2;
  while (usados.has(candidato.toLowerCase())) {
    candidato = `${base} (${i})${ext}`;
    i += 1;
  }
  usados.add(candidato.toLowerCase());
  return candidato;
};

const nombreDelZip = (fecha = new Date()) =>
  `biblioteca-${fecha.toISOString().slice(0, 10)}.zip`;

const urlMostrable = (url) => {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
};

const textoLeeme = ({ enlaces, omitidos, fecha }) => {
  const lineas = [
    "Descarga de la Biblioteca Digital",
    `Fecha: ${fecha.toISOString()}`,
    "",
  ];
  if (enlaces.length) {
    lineas.push("Enlaces (no se descargan: ábrelos en el navegador):");
    for (const f of enlaces) {
      lineas.push(`- ${f.filename}: ${urlMostrable(f.secureUrl) || "(enlace no válido)"}`);
    }
    lineas.push("");
  }
  if (omitidos.length) {
    lineas.push("No incluidos (no se pudieron leer del almacenamiento):");
    for (const nombre of omitidos) lineas.push(`- ${nombre}`);
    lineas.push("");
  }
  // BOM + CRLF: se lee bien con tildes en el Bloc de notas de Windows.
  return `﻿${lineas.join("\r\n")}`;
};

// Valida el pedido completo SIN tocar el almacenamiento. Devuelve
// { error: { status, body } } o { incluir: [{file, nombre}], enlaces }.
const planificarZip = ({ req, ids, archivos, maxBytes }) => {
  const porId = new Map(archivos.map((f) => [String(f._id), f]));

  const noEncontrados = ids.filter((id) => !porId.has(id));
  if (noEncontrados.length) {
    return {
      error: {
        status: 404,
        body: {
          message: "Algunos archivos ya no existen. Actualiza la página y vuelve a intentarlo.",
          code: "ZIP_NOT_FOUND",
          ids: noEncontrados,
        },
      },
    };
  }

  const sinPermiso = ids.filter((id) => !userCanAccessFile(req, porId.get(id)));
  if (sinPermiso.length) {
    return {
      error: {
        status: 403,
        body: {
          message: "No tienes permiso para descargar algunos de los archivos seleccionados.",
          code: "ZIP_FORBIDDEN",
          ids: sinPermiso,
        },
      },
    };
  }

  const ordenados = ids.map((id) => porId.get(id));
  const enlaces = ordenados.filter(esEnlace);
  const descargables = ordenados.filter((f) => !esEnlace(f));

  const totalBytes = descargables.reduce((s, f) => s + (Number(f.size) || 0), 0);
  if (totalBytes > maxBytes) {
    return {
      error: {
        status: 413,
        body: {
          message: `La selección pesa más de ${Math.round(maxBytes / 1024 / 1024)} MB. Descárgala en partes.`,
          code: "ZIP_TOO_LARGE",
          maxTotalMb: Math.round(maxBytes / 1024 / 1024),
        },
      },
    };
  }

  const usados = new Set([NOMBRE_LEEME.toLowerCase()]);
  const incluir = descargables.map((file) => ({
    file,
    nombre: nombreUnico(sanearNombre(file.filename), usados),
  }));
  return { incluir, enlaces };
};

// --- Dependencias reales (en las pruebas se reemplazan por dobles) ---

const buscarArchivosEnMongo = (ids) =>
  File.find({ _id: { $in: ids } })
    .select("filename fileType driveFileId secureUrl size uploadedBy assignedGroup status")
    .lean();

const abrirDesdeDrive = async (file) => {
  if (!file.driveFileId) throw new Error("Archivo sin origen en el almacenamiento.");
  const drive = await getActiveGoogleDriveClient();
  const respuesta = await drive.files.get(
    { fileId: file.driveFileId, alt: "media", supportsAllDrives: true },
    { responseType: "stream" }
  );
  return respuesta.data;
};

const contadorDeBytes = (estado, limite) =>
  new Transform({
    transform(chunk, _enc, cb) {
      estado.bytes += chunk.length;
      if (estado.bytes > limite) {
        const e = new Error("La descarga superó el tope de tamaño.");
        e.code = "ZIP_TOO_LARGE_STREAM";
        return cb(e);
      }
      cb(null, chunk);
    },
  });

const crearDescargaZip = ({
  buscarArchivos = buscarArchivosEnMongo,
  abrirContenido = abrirDesdeDrive,
  registrarAcceso = recordFileAccess,
  maxArchivos = ZIP_MAX_ARCHIVOS,
  maxTotalMb = ZIP_MAX_TOTAL_MB,
  ahora = () => new Date(),
  log = console,
} = {}) => {
  const maxBytes = maxTotalMb * 1024 * 1024;

  return async (req, res) => {
    if (!req.user) {
      return res.status(401).json({ message: "Usuario no autenticado." });
    }

    const crudos = req.body?.ids;
    if (!Array.isArray(crudos) || crudos.length === 0) {
      return res.status(400).json({
        message: "Selecciona al menos un archivo.",
        code: "ZIP_EMPTY",
      });
    }
    const ids = [...new Set(crudos.map((id) => String(id)))];
    if (ids.length > maxArchivos) {
      return res.status(413).json({
        message: `Puedes descargar hasta ${maxArchivos} archivos a la vez.`,
        code: "ZIP_TOO_MANY_FILES",
        maxFiles: maxArchivos,
      });
    }
    const invalidos = ids.filter((id) => !mongoose.Types.ObjectId.isValid(id));
    if (invalidos.length) {
      return res.status(400).json({
        message: "Hay identificadores de archivo inválidos.",
        code: "ZIP_INVALID_IDS",
        ids: invalidos,
      });
    }

    let plan;
    try {
      const archivos = await buscarArchivos(ids);
      plan = planificarZip({ req, ids, archivos, maxBytes });
    } catch (error) {
      log.error("Error preparando la descarga .zip:", error);
      return res.status(500).json({
        message: "No se pudo preparar la descarga. Inténtalo de nuevo en unos minutos.",
        code: "ZIP_PREPARE_FAILED",
      });
    }
    if (plan.error) {
      return res.status(plan.error.status).json(plan.error.body);
    }

    // --- Desde aquí se transmite: ya no hay vuelta a un JSON de error. ---
    const fecha = ahora();
    res.status(200);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${nombreDelZip(fecha)}"`
    );
    res.setHeader("Cache-Control", "no-store");

    // Store (sin comprimir): PDF, imágenes, video y Office ya vienen
    // comprimidos; recomprimirlos gasta CPU sin ahorrar casi nada.
    const archive = archiver("zip", { store: true });
    let cortado = false;
    let fuenteActual = null;
    // Se cumple al cortar. Toda espera (cada entrada, finalize) compite con
    // ella: si el cliente corta, `destroy()` cierra la fuente SIN error y ni
    // 'entry' ni 'error' llegarían nunca; sin esto la petición quedaba
    // colgada en memoria.
    let avisarCorte;
    const corte = new Promise((resolve) => {
      avisarCorte = resolve;
    });
    const hastaElCorte = (promesa) => Promise.race([promesa, corte]);

    const cortar = (motivo) => {
      if (cortado) return;
      cortado = true;
      if (motivo) log.error("Descarga .zip cortada:", motivo);
      avisarCorte();
      fuenteActual?.destroy?.();
      archive.abort();
      res.destroy();
    };

    archive.on("error", cortar);
    archive.on("warning", (w) => log.warn("Aviso al armar el .zip:", w));
    res.on("close", () => {
      if (!res.writableFinished) cortar();
    });
    archive.pipe(res);

    const estado = { bytes: 0 };
    const limiteReal = Math.ceil(maxBytes * HOLGURA_TRANSMISION);
    const incluidos = [];
    const omitidos = [];

    for (const { file, nombre } of plan.incluir) {
      if (cortado) return;
      let origen;
      try {
        origen = await abrirContenido(file);
      } catch (error) {
        log.error(`No se pudo leer el archivo ${file._id} para el .zip:`, error?.message);
        omitidos.push(file.filename);
        continue;
      }
      if (cortado) {
        origen?.destroy?.();
        return;
      }
      fuenteActual = origen;
      try {
        await hastaElCorte(
          new Promise((resolve, reject) => {
            const contador = contadorDeBytes(estado, limiteReal);
            origen.once("error", reject);
            contador.once("error", reject);
            archive.once("entry", resolve);
            archive.append(origen.pipe(contador), { name: nombre });
          })
        );
      } catch (error) {
        return cortar(error);
      }
      if (cortado) return;
      fuenteActual = null;
      incluidos.push(file);
    }

    if (cortado) return;
    if (plan.enlaces.length || omitidos.length) {
      archive.append(
        textoLeeme({ enlaces: plan.enlaces, omitidos, fecha }),
        { name: NOMBRE_LEEME }
      );
    }

    try {
      await hastaElCorte(archive.finalize());
    } catch (error) {
      return cortar(error);
    }
    if (cortado) return;

    for (const file of incluidos) {
      try {
        await registrarAcceso({
          fileId: file._id,
          userId: req.user._id,
          action: "download",
        });
      } catch (error) {
        log.error("No se pudo registrar el acceso de la descarga .zip:", error?.message);
      }
    }
  };
};

const downloadFilesZip = crearDescargaZip();

export {
  downloadFilesZip,
  crearDescargaZip,
  sanearNombre,
  nombreUnico,
  ZIP_MAX_ARCHIVOS,
  ZIP_MAX_TOTAL_MB,
};
