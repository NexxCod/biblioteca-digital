// backend/controllers/ordenController.js
//
// Panel «Orden» (contrato de adopción, sección 4): para admin y docente.
// Todo lo que se lista aquí es una PROPUESTA; nada se aplica solo. Las rutas
// que escriben devuelven primero una vista previa y solo escriben con
// { confirmar: true } en el cuerpo.
//
// Proponer (GET):
//   /api/orden/sugerencias      estante/tipo sugeridos, con su motivo
//   /api/orden/duplicados       posibles duplicados (mismo nombre y tamaño, o mismo enlace)
//   /api/orden/carpetas         carpetas por simplificar (+ las archivadas)
//   /api/orden/sin-descripcion  archivos sin descripción ni tema
// Aplicar lo que una persona confirma (POST):
//   /api/orden/clasificar                    { cambios: [{ id, estante?, tipoMaterial? }], confirmar? }
//   /api/orden/carpetas/:id/archivar         { confirmar? }  solo si está vacía
//   /api/orden/carpetas/:id/desarchivar
//   /api/orden/carpetas/:id/subir-contenido  { confirmar? }  mueve archivos y subcarpetas a la madre
//
// Alcance: el admin ve y aplica sobre todo. El docente, sobre los archivos que
// subió o que están en carpetas donde puede escribir (utils/folderPermissions),
// y sobre las carpetas que creó. Lo manual manda: clasificar solo llena
// estante/tipo vacíos (utils/orden.js), nunca pisa lo puesto. Archivar no
// borra (la carpeta deja de listarse y se puede desarchivar) y subir el
// contenido no borra ningún archivo. Cada aplicación queda en AuditLog.
// Las respuestas no incluyen datos de quien subió cada archivo.

import mongoose from "mongoose";
import File from "../models/File.js";
import Folder from "../models/Folder.js";
import { logAudit } from "../utils/auditLog.js";
import { alcanceDeOrden } from "../utils/alcanceOrden.js";
import { userCanWriteFolder } from "../utils/folderPermissions.js";
import { normalizarTexto } from "../utils/clasificacion.js";
import {
  construirMapaCarpetas,
  rutaDe,
  proponerClasificaciones,
  detectarDuplicados,
  sinDescripcionNiTema,
  carpetasPorSimplificar,
  validarCambios,
  planClasificar,
  resumenPlan,
  ejecutarPlan,
} from "../utils/orden.js";

const CAMPOS_ARCHIVO =
  "filename fileType folder size secureUrl estante tipoMaterial tema description uploadedBy createdAt status";
const MAX_GRUPOS_DUPLICADOS = 100;

const repoMongo = {
  listarCarpetas: () =>
    Folder.find({})
      .select("name parentFolder archivedAt createdBy assignedGroup")
      .lean(),
  listarArchivos: (filtro = {}) =>
    File.find(filtro).select(CAMPOS_ARCHIVO).sort({ createdAt: -1 }).lean(),
  archivosPorIds: (ids) =>
    File.find({ _id: { $in: ids } }).select(CAMPOS_ARCHIVO).lean(),
  conteoPorCarpeta: async () =>
    new Map(
      (await File.aggregate([{ $group: { _id: "$folder", n: { $sum: 1 } } }])).map(
        (r) => [String(r._id), r.n]
      )
    ),
  contarArchivosEn: (folderId) => File.countDocuments({ folder: folderId }),
  // Solo escribe si el campo sigue vacío EN LA BASE (lo manual manda).
  fijarSiVacio: async (id, campo, valor) =>
    (
      await File.updateOne(
        { _id: id, [campo]: null },
        { $set: { [campo]: valor, clasificadoAt: new Date() } }
      )
    ).modifiedCount > 0,
  marcarOrigen: (id) =>
    File.updateOne(
      { _id: id, clasificacionOrigen: null },
      { $set: { clasificacionOrigen: "propuesta" } }
    ),
  archivarCarpeta: async (id, userId) =>
    (
      await Folder.updateOne(
        { _id: id, archivedAt: null },
        { $set: { archivedAt: new Date(), archivedBy: userId } }
      )
    ).modifiedCount > 0,
  desarchivarCarpeta: async (id) =>
    (
      await Folder.updateOne(
        { _id: id, archivedAt: { $ne: null } },
        { $set: { archivedAt: null, archivedBy: null } }
      )
    ).modifiedCount > 0,
  idsDeArchivosEn: async (folderId) =>
    (await File.find({ folder: folderId }).select("_id").lean()).map((f) => f._id),
  // Mueve SOLO los ids listados (los que quedaron en la auditoría) y solo si
  // siguen en la carpeta de origen.
  moverArchivos: async (ids, desde, hacia) =>
    (
      await File.updateMany(
        { _id: { $in: ids }, folder: desde },
        { $set: { folder: hacia } }
      )
    ).modifiedCount,
  moverCarpeta: (id, nuevoPadre) =>
    Folder.updateOne({ _id: id }, { $set: { parentFolder: nuevoPadre } }),
  auditar: (entrada) => logAudit(entrada),
};

const idDe = (v) => (v ? String(v?._id || v) : null);

const leerPagina = (query) => {
  const pagina = Math.max(parseInt(query.pagina, 10) || 1, 1);
  const limite = Math.min(Math.max(parseInt(query.limite, 10) || 50, 1), 200);
  return { pagina, limite };
};

const paginar = (lista, { pagina, limite }) => ({
  total: lista.length,
  pagina,
  limite,
  items: lista.slice((pagina - 1) * limite, pagina * limite),
});

const crearOrden = ({ repo = repoMongo, log = console } = {}) => {
  const contexto = async (req) => {
    const mapa = construirMapaCarpetas(await repo.listarCarpetas());
    const alcance = alcanceDeOrden(req, mapa);
    return { mapa, alcance };
  };

  const archivosEnAlcance = async (alcance) =>
    ((await repo.listarArchivos(alcance.filtro)) || []).filter(alcance.puedeArchivo);

  const manejar = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      log.error("Error en el panel Orden:", error);
      res.status(500).json({ message: "Error interno del panel Orden." });
    }
  };

  const sugerencias = manejar(async (req, res) => {
    const { mapa, alcance } = await contexto(req);
    const archivos = await archivosEnAlcance(alcance);
    let propuestas = proponerClasificaciones(archivos, mapa);
    const conSugerencia = propuestas.filter((p) =>
      Object.values(p.sugerencia).some(Boolean)
    ).length;
    if (req.query.soloConSugerencia === "1" || req.query.soloConSugerencia === "true") {
      propuestas = propuestas.filter((p) => Object.values(p.sugerencia).some(Boolean));
    }
    const pagina = paginar(propuestas, leerPagina(req.query));
    res.status(200).json({
      total: pagina.total,
      conSugerencia,
      pagina: pagina.pagina,
      limite: pagina.limite,
      archivos: pagina.items,
    });
  });

  const duplicados = manejar(async (req, res) => {
    const { mapa, alcance } = await contexto(req);
    const grupos = detectarDuplicados(await archivosEnAlcance(alcance), mapa);
    res.status(200).json({
      total: grupos.length,
      grupos: grupos.slice(0, MAX_GRUPOS_DUPLICADOS),
    });
  });

  const sinDescripcion = manejar(async (req, res) => {
    const { mapa, alcance } = await contexto(req);
    const lista = sinDescripcionNiTema(await archivosEnAlcance(alcance), mapa);
    const pagina = paginar(lista, leerPagina(req.query));
    res.status(200).json({
      total: pagina.total,
      pagina: pagina.pagina,
      limite: pagina.limite,
      archivos: pagina.items,
    });
  });

  const carpetas = manejar(async (req, res) => {
    const { mapa, alcance } = await contexto(req);
    const conteo = await repo.conteoPorCarpeta();
    const propuestas = carpetasPorSimplificar(mapa, conteo).filter((p) =>
      alcance.puedeCarpeta(mapa.get(p.carpeta.id))
    );
    const archivadas = [...mapa.values()]
      .filter((c) => c.archivada && alcance.puedeCarpeta(c))
      .map((c) => ({ id: c.id, nombre: c.nombre, ruta: rutaDe(mapa, c.id).join(" / ") }));
    res.status(200).json({ carpetas: propuestas, archivadas });
  });

  const clasificar = manejar(async (req, res) => {
    const { cambios, confirmar } = req.body || {};
    const validados = validarCambios(cambios);
    if (validados.error) return res.status(400).json({ message: validados.error });

    const idsValidos = validados.cambios
      .map((c) => c.id)
      .filter((id) => mongoose.Types.ObjectId.isValid(id));
    const { alcance } = await contexto(req);
    const actuales = idsValidos.length ? await repo.archivosPorIds(idsValidos) : [];
    const porId = new Map((actuales || []).map((f) => [String(f._id), f]));
    const plan = planClasificar(validados.cambios, porId, alcance.puedeArchivo);

    if (confirmar !== true) {
      return res.status(200).json({ vistaPrevia: true, ...resumenPlan(plan) });
    }

    const hecho = await ejecutarPlan(plan, {
      fijarSiVacio: repo.fijarSiVacio,
      marcarOrigen: repo.marcarOrigen,
    });
    if (hecho.archivos > 0) {
      await repo.auditar({
        req,
        action: "classify_files",
        targetType: "file",
        targetId: null,
        targetName: `${hecho.archivos} archivo(s)`,
        metadata: {
          origen: "orden",
          archivos: hecho.archivos,
          campos: hecho.campos,
          cambios: plan.aplicar
            .filter((a) => hecho.ids.includes(a.id))
            .slice(0, 500)
            .map((a) => ({ id: a.id, ...a.set })),
        },
      });
    }
    res.status(200).json({
      vistaPrevia: false,
      aplicados: { archivos: hecho.archivos, campos: hecho.campos },
      // Lo que estaba en el plan pero no se escribió (alguien lo llenó entre
      // la vista previa y la confirmación) también cuenta como omitido.
      omitidos: [
        ...plan.omitidos,
        ...plan.aplicar
          .filter((a) => !hecho.ids.includes(a.id))
          .map((a) => ({ id: a.id, motivo: "ya_clasificado" })),
      ],
    });
  });

  // Resuelve la carpeta de la URL y verifica que quien pide pueda tocarla.
  const carpetaDeRuta = async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: "ID de carpeta inválido." });
      return null;
    }
    const { mapa, alcance } = await contexto(req);
    const carpeta = mapa.get(String(id));
    if (!carpeta) {
      res.status(404).json({ message: "Carpeta no encontrada." });
      return null;
    }
    if (!alcance.puedeCarpeta(carpeta)) {
      res.status(403).json({ message: "Solo quien creó la carpeta o un admin puede ordenarla." });
      return null;
    }
    return { mapa, carpeta };
  };

  const hijasActivas = (mapa, id) =>
    [...mapa.values()].filter((c) => c.padre === id && !c.archivada);

  const archivar = manejar(async (req, res) => {
    const r = await carpetaDeRuta(req, res);
    if (!r) return;
    const { mapa, carpeta } = r;
    if (carpeta.archivada) {
      return res.status(409).json({ message: "La carpeta ya está archivada." });
    }
    const archivos = await repo.contarArchivosEn(carpeta.id);
    const subcarpetas = hijasActivas(mapa, carpeta.id).length;
    const vistaPrevia = { archivos, subcarpetas };
    if (archivos > 0 || subcarpetas > 0) {
      return res.status(409).json({
        message: "Solo se archivan carpetas vacías.",
        vistaPrevia,
      });
    }
    const ruta = rutaDe(mapa, carpeta.id).join(" / ");
    if (req.body?.confirmar !== true) {
      return res.status(200).json({ vistaPrevia: true, accion: "archivar", carpeta: { id: carpeta.id, ruta }, cambian: vistaPrevia });
    }
    const ok = await repo.archivarCarpeta(carpeta.id, req.user._id);
    if (ok) {
      await repo.auditar({
        req,
        action: "archive_folder",
        targetType: "folder",
        targetId: carpeta.id,
        targetName: carpeta.nombre,
        metadata: { origen: "orden", ruta },
      });
    }
    res.status(200).json({ vistaPrevia: false, archivada: ok, carpeta: { id: carpeta.id, ruta } });
  });

  const desarchivar = manejar(async (req, res) => {
    const r = await carpetaDeRuta(req, res);
    if (!r) return;
    const { mapa, carpeta } = r;
    const ok = await repo.desarchivarCarpeta(carpeta.id);
    const ruta = rutaDe(mapa, carpeta.id).join(" / ");
    if (ok) {
      await repo.auditar({
        req,
        action: "unarchive_folder",
        targetType: "folder",
        targetId: carpeta.id,
        targetName: carpeta.nombre,
        metadata: { origen: "orden", ruta },
      });
    }
    res.status(200).json({ desarchivada: ok, carpeta: { id: carpeta.id, ruta } });
  });

  // Sube un nivel el contenido de una carpeta: sus archivos y subcarpetas
  // pasan a la carpeta madre. No borra nada; la carpeta queda (vacía si todo
  // se movió) y se puede archivar después. Una subcarpeta cuyo nombre ya
  // existe en la madre no se mueve (se informa como conflicto). Si la carpeta
  // y su madre tienen distinto grupo asignado no se sube nada: vaciar una
  // carpeta del grupo G en una madre pública (o de otro grupo) expondría su
  // contenido. La vista previa lo dice y la confirmación responde 409.
  const subirContenido = manejar(async (req, res) => {
    const r = await carpetaDeRuta(req, res);
    if (!r) return;
    const { mapa, carpeta } = r;
    if (!carpeta.padre || !mapa.has(carpeta.padre)) {
      return res.status(409).json({ message: "La carpeta está en la raíz: no hay un nivel al que subir su contenido." });
    }
    const madre = mapa.get(carpeta.padre);
    if (!userCanWriteFolder(req, madre.original)) {
      return res.status(403).json({ message: "No tienes permiso para escribir en la carpeta madre." });
    }
    const nombresEnMadre = new Set(
      [...mapa.values()]
        .filter((c) => c.padre === madre.id && c.id !== carpeta.id)
        .map((c) => normalizarTexto(c.nombre))
    );
    const subcarpetas = [...mapa.values()].filter((c) => c.padre === carpeta.id);
    const movibles = subcarpetas.filter((c) => !nombresEnMadre.has(normalizarTexto(c.nombre)));
    const conflictos = subcarpetas
      .filter((c) => nombresEnMadre.has(normalizarTexto(c.nombre)))
      .map((c) => ({ id: c.id, nombre: c.nombre, motivo: "Ya existe una carpeta con ese nombre en la madre." }));
    const archivos = await repo.contarArchivosEn(carpeta.id);
    const ruta = rutaDe(mapa, carpeta.id).join(" / ");
    const destino = { id: madre.id, ruta: rutaDe(mapa, madre.id).join(" / ") };
    const cambian = { archivos, subcarpetas: movibles.length };
    const bloqueo =
      (carpeta.assignedGroup || null) !== (madre.assignedGroup || null)
        ? "La carpeta y su madre tienen distinto grupo asignado: subir el contenido cambiaría quién lo ve. Muévelo a mano si corresponde."
        : null;

    if (req.body?.confirmar !== true) {
      return res.status(200).json({
        vistaPrevia: true,
        accion: "subir_contenido",
        carpeta: { id: carpeta.id, ruta },
        destino,
        cambian,
        conflictos,
        puedeConfirmar: !bloqueo,
        bloqueo,
      });
    }
    if (bloqueo) {
      return res.status(409).json({ message: bloqueo, code: "GRUPOS_DISTINTOS" });
    }

    // Los ids de lo que se mueve se fijan ANTES de mover y la auditoría va en
    // `finally`: si algo falla a mitad, queda registrado qué se movió y qué
    // no (resultado «parcial»), con origen y destino, para poder deshacerlo.
    const idsArchivos = ((await repo.idsDeArchivosEn(carpeta.id)) || []).map(String);
    const hecho = { archivos: 0, subcarpetas: [] };
    let fallo = null;
    try {
      hecho.archivos = await repo.moverArchivos(idsArchivos, carpeta.id, madre.id);
      for (const sub of movibles) {
        await repo.moverCarpeta(sub.id, madre.id);
        hecho.subcarpetas.push(sub.id);
      }
    } catch (error) {
      fallo = error;
      throw error;
    } finally {
      await repo.auditar({
        req,
        action: "flatten_folder",
        targetType: "folder",
        targetId: carpeta.id,
        targetName: carpeta.nombre,
        metadata: {
          origen: "orden",
          ruta,
          desde: carpeta.id,
          destino: destino.id,
          archivos: idsArchivos,
          subcarpetas: movibles.map((c) => c.id),
          conflictos: conflictos.map((c) => c.id),
          resultado: fallo ? "parcial" : "completo",
          movidos: { archivos: hecho.archivos, subcarpetas: hecho.subcarpetas },
          ...(fallo ? { error: String(fallo?.message || fallo).slice(0, 300) } : {}),
        },
      });
    }
    const movidos = hecho.archivos;
    res.status(200).json({
      vistaPrevia: false,
      carpeta: { id: carpeta.id, ruta },
      destino,
      movidos: { archivos: movidos, subcarpetas: movibles.length },
      conflictos,
    });
  });

  return {
    sugerencias,
    duplicados,
    sinDescripcion,
    carpetas,
    clasificar,
    archivar,
    desarchivar,
    subirContenido,
  };
};

const orden = crearOrden();

export { crearOrden, repoMongo as repoOrdenMongo };
export default orden;
