// backend/utils/reconocimiento.js
//
// Reconocimiento sin rankings (contrato de adopción, sección 5).
//
// 1) Aviso mensual: quien subió algo recibe UNA notificación dentro de la
//    Biblioteca —nunca un correo— con cuántas veces se abrieron sus archivos el
//    mes anterior. Solo si N > 0, y solo si la persona no apagó los avisos en
//    la app (notificationPreferences.inApp === false). No cuentan las aperturas
//    del propio autor. Idempotente: la clave «reconocimiento:AAAA-MM» impide
//    repetir el aviso si la tarea corre dos veces (reinicios, ejecución manual).
//    La programa utils/cronWorker.js (primeros días de cada mes, hora UTC);
//    también se puede invocar a mano (ver README, «Reconocimiento mensual»).
//
// 2) «Mis aportes» (GET /api/users/me/aportes): cuántos archivos subió la
//    persona y cuántas veces se abrieron. Solo los ve su autor: la ruta usa el
//    usuario de la sesión, nunca un id de la URL. Nunca se comparan personas.
//
// «Abrir» = las acciones view, preview y open_link de FileAccessLog (las
// mismas que suben viewCount); «descargar» = download.

import FileAccessLog from "../models/FileAccessLog.js";
import File from "../models/File.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";

const ACCIONES_APERTURA = ["view", "preview", "open_link"];
const TIPO_AVISO = "monthly_recognition";
const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// "AAAA-MM" → { desde, hasta, clave, nombre } en UTC. Sin mes: el anterior a `ahora`.
const periodoMensual = (mes, ahora = new Date()) => {
  let anio;
  let indice;
  if (mes !== undefined && mes !== null && mes !== "") {
    const m = /^(\d{4})-(\d{2})$/.exec(String(mes));
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) {
      throw new Error('mes debe tener la forma "AAAA-MM".');
    }
    anio = Number(m[1]);
    indice = Number(m[2]) - 1;
  } else {
    const d = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - 1, 1));
    anio = d.getUTCFullYear();
    indice = d.getUTCMonth();
  }
  const desde = new Date(Date.UTC(anio, indice, 1));
  const hasta = new Date(Date.UTC(anio, indice + 1, 1));
  const clave = `${anio}-${String(indice + 1).padStart(2, "0")}`;
  return { desde, hasta, clave, nombre: `${MESES[indice]} de ${anio}` };
};

const textoAviso = (n, nombreMes) => ({
  title: `Tus archivos se abrieron ${n} ${n === 1 ? "vez" : "veces"} el mes pasado`,
  body: `En ${nombreMes}, sin contar tus propias aperturas. Gracias por compartir material.`,
  link: "/profile",
});

const repoMongo = {
  // [{ autor, n }]: aperturas del período por autor del archivo, sin las del propio autor.
  aperturasPorAutor: ({ desde, hasta }) =>
    FileAccessLog.aggregate([
      { $match: { createdAt: { $gte: desde, $lt: hasta }, action: { $in: ACCIONES_APERTURA } } },
      {
        $lookup: {
          from: File.collection.name,
          localField: "file",
          foreignField: "_id",
          as: "archivo",
        },
      },
      { $unwind: "$archivo" },
      { $project: { user: 1, "archivo.uploadedBy": 1 } },
      { $match: { $expr: { $ne: ["$user", "$archivo.uploadedBy"] } } },
      { $group: { _id: "$archivo.uploadedBy", n: { $sum: 1 } } },
      { $project: { _id: 0, autor: "$_id", n: 1 } },
    ]),
  preferencias: (ids) =>
    User.find({ _id: { $in: ids } }).select("_id notificationPreferences").lean(),
  yaAvisado: async (userId, clave) =>
    Boolean(await Notification.exists({ user: userId, type: TIPO_AVISO, clave })),
  crearAviso: (doc) => Notification.create(doc),
  // Mis aportes
  contarSubidos: (userId) =>
    File.countDocuments({ uploadedBy: userId, status: { $ne: "rejected" } }),
  idsDeArchivosDe: async (userId) =>
    (await File.find({ uploadedBy: userId }).select("_id").lean()).map((f) => f._id),
  accesosAjenos: ({ archivos, userId, desde = null }) =>
    FileAccessLog.aggregate([
      {
        $match: {
          file: { $in: archivos },
          user: { $ne: userId },
          ...(desde ? { createdAt: { $gte: desde } } : {}),
        },
      },
      {
        $group: {
          _id: { $cond: [{ $eq: ["$action", "download"] }, "descarga", "apertura"] },
          n: { $sum: 1 },
        },
      },
    ]),
};

// Crea los avisos del mes. Devuelve un resumen SOLO con conteos.
const ejecutarReconocimientoMensual = async ({
  mes,
  ahora = new Date(),
  repo = repoMongo,
  log = console,
} = {}) => {
  const periodo = periodoMensual(mes, ahora);
  const clave = `reconocimiento:${periodo.clave}`;
  const filas = ((await repo.aperturasPorAutor(periodo)) || []).filter(
    (f) => f.autor && Number(f.n) > 0
  );
  const resumen = { mes: periodo.clave, autores: filas.length, avisados: 0, yaAvisados: 0, silenciados: 0, errores: 0 };
  if (!filas.length) return resumen;

  const prefs = new Map(
    ((await repo.preferencias(filas.map((f) => f.autor))) || []).map((u) => [String(u._id), u])
  );
  for (const { autor, n } of filas) {
    try {
      const usuario = prefs.get(String(autor));
      if (!usuario) continue; // cuenta borrada
      if (usuario.notificationPreferences?.inApp === false) {
        resumen.silenciados += 1;
        continue;
      }
      if (await repo.yaAvisado(autor, clave)) {
        resumen.yaAvisados += 1;
        continue;
      }
      try {
        await repo.crearAviso({
          user: autor,
          type: TIPO_AVISO,
          clave,
          ...textoAviso(Number(n), periodo.nombre),
        });
      } catch (error) {
        // Otra instancia lo creó entre la consulta y la creación: el índice
        // único {user, type, clave} lo impide y aquí cuenta como ya avisado.
        if (error?.code === 11000) {
          resumen.yaAvisados += 1;
          continue;
        }
        throw error;
      }
      resumen.avisados += 1;
    } catch (error) {
      resumen.errores += 1;
      log.error("Reconocimiento mensual: no se pudo crear un aviso:", error?.message);
    }
  }
  return resumen;
};

// «Mis aportes» de una persona (solo números, solo de ella).
const misAportes = async ({ userId, ahora = new Date(), repo = repoMongo }) => {
  const inicioMes = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1));
  const [subidos, archivos] = await Promise.all([
    repo.contarSubidos(userId),
    repo.idsDeArchivosDe(userId),
  ]);
  if (!archivos.length) {
    return { archivosSubidos: Number(subidos) || 0, aperturas: 0, descargas: 0, aperturasEsteMes: 0 };
  }
  const [total, esteMes] = await Promise.all([
    repo.accesosAjenos({ archivos, userId }),
    repo.accesosAjenos({ archivos, userId, desde: inicioMes }),
  ]);
  const de = (filas, tipo) => Number((filas || []).find((f) => f._id === tipo)?.n || 0);
  return {
    archivosSubidos: Number(subidos) || 0,
    aperturas: de(total, "apertura"),
    descargas: de(total, "descarga"),
    aperturasEsteMes: de(esteMes, "apertura"),
  };
};

export {
  ACCIONES_APERTURA,
  TIPO_AVISO,
  periodoMensual,
  textoAviso,
  ejecutarReconocimientoMensual,
  misAportes,
  repoMongo as repoReconocimientoMongo,
};
