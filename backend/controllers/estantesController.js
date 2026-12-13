// backend/controllers/estantesController.js
//
// Inicio por estantes y subida (contrato de adopción, secciones 1 y 4), con el
// trabajo en el servidor y no en el navegador:
//
//   GET  /api/files/estantes    conteos por estante y tipo (+ porOrdenar para
//                               admin y docente)
//   GET  /api/files?estante=&tipoMaterial=&sinTipo=1&search=&page=&limit=
//                               el listado de archivos filtrado por estante y
//                               tipo, siempre paginado (routes/fileRoutes.js
//                               lo deriva aquí cuando llega uno de esos filtros)
//   POST /api/files/sugerencia  { nombre, extension?, mime?, carpetaId? } →
//                               { estante, tipoMaterial, motivo }
//
// Decisiones:
// - Visibilidad: la MISMA regla que la descarga individual. La consulta lleva
//   buildFilePermissionFilter (fileController) y, en el listado, cada fila
//   pasa además por userCanAccessFile (fileAccessController): un error en la
//   consulta nunca deja salir un archivo de otro grupo. Solo material
//   disponible (aprobado o antiguo sin estado), nunca pendientes ni
//   rechazados, ni siquiera los propios: igual que la API de integración.
// - porOrdenar (solo admin y docente): los archivos sin estante o sin tipo
//   dentro del alcance del panel «Orden» (utils/alcanceOrden.js), el mismo
//   número que el total de /api/orden/sugerencias, contado en la base.
// - La sugerencia usa utils/sugeridorClasificacion.js, el mismo sugeridor del
//   panel «Orden» y de la migración en seco. Va por POST para que el nombre del
//   archivo no quede en registros de URLs. La carpeta elegida solo cuenta si
//   quien pide puede escribir en ella (es donde va a subir).
//
// Igual que integracionBibliotecaController, se arma con un `repo`
// inyectable: las pruebas lo cambian por dobles y no necesitan Mongo.

import mongoose from "mongoose";
import File from "../models/File.js";
import Folder from "../models/Folder.js";
import Tag from "../models/Tag.js";
import { buildFilePermissionFilter } from "./fileController.js";
import { userCanAccessFile } from "./fileAccessController.js";
import {
  ESTANTES,
  CLAVES_ESTANTE,
  CLAVES_TIPO_MATERIAL,
  regexSinTildes,
} from "../utils/clasificacion.js";
import { sugerirClasificacion } from "../utils/sugeridorClasificacion.js";
import { construirMapaCarpetas } from "../utils/orden.js";
import { alcanceDeOrden } from "../utils/alcanceOrden.js";
import { userCanWriteFolder } from "../utils/folderPermissions.js";
import { getFolderPath } from "../utils/folderPath.js";

// Material disponible: lo antiguo no tiene `status`, por eso $nin.
const DISPONIBLE = { status: { $nin: ["pending", "rejected"] } };
const disponible = (f) => !f.status || f.status === "approved";
const SIN_VALOR = { $in: [null, ""] };
const NOMBRE_MAX = 255;

const CAMPOS_LISTADO =
  "filename description fileType driveFileId secureUrl size folder tags uploadedBy assignedGroup status rejectionReason viewCount downloadCount lastAccessedAt estante tipoMaterial tema createdAt updatedAt";

const errorHttp = (status, message) => Object.assign(new Error(message), { status });

// Mongo no castea en `aggregate` (los ids de grupo llegan como texto): se
// castea con el esquema de File, igual que hace `find`.
const castear = (filtro) => File.where().cast(File, filtro);

const repoMongo = {
  conteoPorEstanteYTipo: async (filtro) =>
    (
      await File.aggregate([
        { $match: castear(filtro) },
        {
          $group: {
            _id: { estante: "$estante", tipoMaterial: "$tipoMaterial" },
            n: { $sum: 1 },
          },
        },
      ])
    ).map((r) => ({
      estante: r._id?.estante ?? null,
      tipoMaterial: r._id?.tipoMaterial ?? null,
      n: r.n,
    })),
  listarCarpetas: () =>
    Folder.find({})
      .select("name parentFolder archivedAt createdBy assignedGroup")
      .lean(),
  contar: (filtro) => File.countDocuments(filtro),
  listarPagina: ({ filtro, orden, salto, limite }) =>
    File.find(filtro)
      .sort(orden)
      .skip(salto)
      .limit(limite)
      .select(CAMPOS_LISTADO)
      .populate("folder", "name")
      .populate("uploadedBy", "username email")
      .populate("tags", "name")
      .populate("assignedGroup", "name")
      .lean(),
  idsDeEtiquetas: async (regex) =>
    (await Tag.find({ name: regex }).select("_id").limit(200).lean()).map((t) => t._id),
  buscarCarpeta: (id) =>
    Folder.findById(id).select("name parentFolder createdBy assignedGroup").lean(),
  rutaDeCarpeta: async (id) => (await getFolderPath(id)).map((c) => c.name),
};

// Filtro de lo que la cuenta puede ver + `criterio`. null si su rol no ve nada.
const filtroVisible = (req, criterio = null) => {
  const permiso = buildFilePermissionFilter(req);
  if (permiso === null) return null;
  const partes = [DISPONIBLE];
  if (Object.keys(permiso).length) partes.push(permiso);
  if (criterio && Object.keys(criterio).length) partes.push(criterio);
  return { $and: partes };
};

const esVerdadero = (v) => v === "1" || v === "true";

// ¿Trae la consulta un filtro de estante o tipo? Entonces el listado de
// archivos lo atiende este controlador (routes/fileRoutes.js).
const tieneFiltroDeEstante = (query = {}) =>
  ["estante", "tipoMaterial", "sinTipo"].some(
    (k) => query[k] !== undefined && query[k] !== ""
  );

const leerFiltros = (query = {}) => {
  const { estante, tipoMaterial, sinTipo, folderId } = query;
  const criterio = {};
  if (estante !== undefined && estante !== "") {
    if (typeof estante !== "string" || !CLAVES_ESTANTE.includes(estante)) {
      throw errorHttp(400, `estante inválido. Valores aceptados: ${CLAVES_ESTANTE.join(", ")}.`);
    }
    criterio.estante = estante;
  }
  const quiereSinTipo = sinTipo !== undefined && sinTipo !== "";
  if (quiereSinTipo && !esVerdadero(sinTipo)) {
    throw errorHttp(400, 'sinTipo solo acepta "1" o "true".');
  }
  if (tipoMaterial !== undefined && tipoMaterial !== "") {
    if (quiereSinTipo) {
      throw errorHttp(400, "Usa tipoMaterial o sinTipo, no los dos.");
    }
    if (typeof tipoMaterial !== "string" || !CLAVES_TIPO_MATERIAL.includes(tipoMaterial)) {
      throw errorHttp(
        400,
        `tipoMaterial inválido. Valores aceptados: ${CLAVES_TIPO_MATERIAL.join(", ")}.`
      );
    }
    criterio.tipoMaterial = tipoMaterial;
  } else if (quiereSinTipo) {
    criterio.tipoMaterial = SIN_VALOR;
  }
  if (typeof folderId === "string" && folderId.trim()) {
    if (!mongoose.Types.ObjectId.isValid(folderId.trim())) {
      throw errorHttp(400, "folderId inválido.");
    }
    criterio.folder = folderId.trim();
  }
  return criterio;
};

const leerPaginacion = ({ page, limit, sortBy, sortOrder } = {}) => {
  const pagina = Math.max(parseInt(page, 10) || 1, 1);
  const limite = Math.min(Math.max(parseInt(limit, 10) || 24, 1), 100);
  const campo = ["createdAt", "filename"].includes(sortBy) ? sortBy : "createdAt";
  const sentido = sortOrder === "asc" ? 1 : -1;
  // _id desempata: sin él, dos archivos con la misma fecha pueden repetirse
  // o perderse entre páginas.
  return { pagina, limite, orden: { [campo]: sentido, _id: sentido } };
};

// MIME → lo que el sugeridor entiende (tipo de archivo o extensión).
const PRESENTACIONES = new Set([
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.oasis.opendocument.presentation",
]);

const crearApiEstantes = ({ repo = repoMongo, log = console } = {}) => {
  const manejar = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      if (error?.status && error.status < 500) {
        return res.status(error.status).json({ message: error.message });
      }
      log.error("Error en estantes:", error);
      return res.status(500).json({ message: "Error interno del servidor." });
    }
  };

  const contarPorOrdenar = async (req) => {
    if (!["admin", "docente"].includes(req.user?.role)) return undefined;
    const mapa =
      req.user.role === "admin"
        ? new Map()
        : construirMapaCarpetas(await repo.listarCarpetas());
    const alcance = alcanceDeOrden(req, mapa);
    const falta = { $or: [{ estante: SIN_VALOR }, { tipoMaterial: SIN_VALOR }] };
    const filtro = Object.keys(alcance.filtro).length
      ? { $and: [alcance.filtro, falta] }
      : falta;
    return repo.contar(filtro);
  };

  // GET /api/files/estantes
  const conteos = manejar(async (req, res) => {
    const filtro = filtroVisible(req);
    const filas = filtro ? (await repo.conteoPorEstanteYTipo(filtro)) || [] : [];
    const vacioPorTipo = () =>
      Object.fromEntries([...CLAVES_TIPO_MATERIAL, "sinTipo"].map((t) => [t, 0]));
    const porEstante = new Map(
      ESTANTES.map((e) => [e.clave, { archivos: 0, porTipo: vacioPorTipo() }])
    );
    let total = 0;
    let sinEstante = 0;
    for (const { estante, tipoMaterial, n } of filas) {
      const cuenta = Number(n) || 0;
      total += cuenta;
      const destino = porEstante.get(estante);
      if (!destino) {
        sinEstante += cuenta;
        continue;
      }
      destino.archivos += cuenta;
      const tipo = CLAVES_TIPO_MATERIAL.includes(tipoMaterial) ? tipoMaterial : "sinTipo";
      destino.porTipo[tipo] += cuenta;
    }
    const cuerpo = {
      total,
      sinEstante,
      estantes: ESTANTES.map((e) => ({
        clave: e.clave,
        rotulo: e.rotulo,
        ...porEstante.get(e.clave),
      })),
    };
    const porOrdenar = await contarPorOrdenar(req);
    if (porOrdenar !== undefined) cuerpo.porOrdenar = porOrdenar;
    res.status(200).json(cuerpo);
  });

  // GET /api/files con estante / tipoMaterial / sinTipo.
  const listar = manejar(async (req, res) => {
    const criterio = leerFiltros(req.query);
    const { pagina, limite, orden } = leerPaginacion(req.query);

    const partes = [criterio];
    const texto = typeof req.query.search === "string" ? req.query.search.trim() : "";
    if (texto) {
      if (texto.length > 120) throw errorHttp(400, "search admite hasta 120 caracteres.");
      // Sin tildes ni mayúsculas, en título, tema, descripción y etiquetas.
      const rx = regexSinTildes(texto);
      const etiquetas = (await repo.idsDeEtiquetas(rx)) || [];
      const o = [{ filename: rx }, { tema: rx }, { description: rx }];
      if (etiquetas.length) o.push({ tags: { $in: etiquetas } });
      partes.push({ $or: o });
    }
    const filtro = filtroVisible(req, partes.length > 1 ? { $and: partes } : criterio);
    if (!filtro) return res.status(403).json({ message: "Rol no autorizado." });

    const [filas, totalItems] = await Promise.all([
      repo.listarPagina({ filtro, orden, salto: (pagina - 1) * limite, limite }),
      repo.contar(filtro),
    ]);
    // Por si acaso: la regla individual también decide cada fila.
    const items = (filas || []).filter((f) => disponible(f) && userCanAccessFile(req, f));
    const totalPages = Math.max(Math.ceil(totalItems / limite), 1);
    res.status(200).json({
      items,
      pagination: {
        page: pagina,
        limit: limite,
        totalItems,
        totalPages,
        hasNextPage: pagina < totalPages,
        hasPrevPage: pagina > 1,
      },
    });
  });

  // POST /api/files/sugerencia
  const sugerencia = manejar(async (req, res) => {
    const { nombre, extension, mime, carpetaId } = req.body || {};
    if (typeof nombre !== "string" || !nombre.trim()) {
      throw errorHttp(400, 'Falta "nombre".');
    }
    if (nombre.length > NOMBRE_MAX) {
      throw errorHttp(400, `"nombre" admite hasta ${NOMBRE_MAX} caracteres.`);
    }
    let filename = nombre.trim();
    const ext =
      typeof extension === "string"
        ? extension.trim().toLowerCase().replace(/^\./, "").slice(0, 10)
        : "";
    const tipoMime = typeof mime === "string" ? mime.trim().toLowerCase().slice(0, 120) : "";
    const tieneExtension = /\.[a-z0-9]{1,10}$/i.test(filename);
    if (!tieneExtension && /^[a-z0-9]+$/.test(ext)) filename = `${filename}.${ext}`;
    else if (!tieneExtension && PRESENTACIONES.has(tipoMime)) filename = `${filename}.pptx`;
    const fileType = tipoMime.startsWith("video/") ? "video" : "";

    let carpetas = [];
    if (carpetaId !== undefined && carpetaId !== null && carpetaId !== "") {
      if (typeof carpetaId !== "string" || !mongoose.Types.ObjectId.isValid(carpetaId)) {
        throw errorHttp(400, "carpetaId inválido.");
      }
      const carpeta = await repo.buscarCarpeta(carpetaId);
      if (!carpeta) throw errorHttp(404, "La carpeta no existe.");
      if (!userCanWriteFolder(req, carpeta)) {
        throw errorHttp(403, "No puedes subir a esa carpeta.");
      }
      carpetas = (await repo.rutaDeCarpeta(carpetaId)) || [];
    }

    const s = sugerirClasificacion({ filename, fileType, carpetas });
    res.status(200).json({
      estante: s.estante?.valor || null,
      tipoMaterial: s.tipoMaterial?.valor || null,
      motivo: {
        estante: s.estante?.motivo || null,
        tipoMaterial: s.tipoMaterial?.motivo || null,
      },
    });
  });

  return { conteos, listar, sugerencia };
};

const apiEstantes = crearApiEstantes();

export { crearApiEstantes, apiEstantes, tieneFiltroDeEstante, filtroVisible };
