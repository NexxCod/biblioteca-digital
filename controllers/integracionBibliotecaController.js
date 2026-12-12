// backend/controllers/integracionBibliotecaController.js
//
// API de integración nueva (contrato de adopción, sección 2), consumida por
// preinforme-analytics. Va montada en routes/integrationRoutes.js, detrás de
// integrationAuth (llave compartida, fail-closed) como las rutas existentes.
//
//   GET  /api/integration/novedades  usuario, n (1–10, 3), dias (1–365, 30)
//   GET  /api/integration/buscar     usuario, q (2–80), n (1–10, 5)
//   GET  /api/integration/material   usuario, tema (2–120), estante?, n (1–10, 5)
//   POST /api/integration/cobertura  { temas: [≤ 200 textos de ≤ 120] }
//   GET  /api/integration/uso        meses (1–12, 6)
//
// Decisiones:
// - Visibilidad: la de la cuenta `usuario` (id de la Biblioteca), con la MISMA
//   regla que la descarga individual. La consulta usa
//   buildFilePermissionFilter (fileController) y además cada resultado pasa
//   por userCanAccessFile (fileAccessController), así un error en la consulta
//   nunca deja salir un archivo de otro grupo. Solo material disponible
//   (nunca pendientes ni rechazados, ni siquiera los propios).
// - `usuario` ausente o con formato inválido → 400; inexistente → 404. En ambos
//   casos no se lista nada. Rol «usuario» (cuenta sin activar) → lista vacía.
// - Topes: los números fuera de rango se ajustan al tope (n=50 → 10); un
//   número ilegible o un texto fuera de largo → 400.
// - Forma de cada archivo: { id, titulo, tipoMaterial, estante, tema,
//   creadoAt, url }, con url = `${FRONTEND_URL}/file/<id>`. Nunca ids de Drive,
//   URLs firmadas ni datos de quien subió.
// - Búsqueda sin tildes ni mayúsculas (regexSinTildes): «torax» encuentra
//   «Tórax». Por contención: el campo CONTIENE el texto pedido.
// - /cobertura cuenta lo visible para el rol residente sin grupos (lo público)
//   con el mismo criterio que /material sin estante: tema, etiqueta o título.
// - /uso: solo agregados por mes (UTC), sin nombres ni ids de personas.
//
// Igual que zipDownloadController, el controlador se arma con un `repo`
// inyectable: las pruebas lo cambian por dobles y no necesitan Mongo.

import mongoose from "mongoose";
import File from "../models/File.js";
import FileAccessLog from "../models/FileAccessLog.js";
import Tag from "../models/Tag.js";
import User from "../models/User.js";
import { buildFilePermissionFilter } from "./fileController.js";
import { userCanAccessFile } from "./fileAccessController.js";
import {
  CLAVES_ESTANTE,
  TEMA_MAX,
  regexSinTildes,
} from "../utils/clasificacion.js";

const TOPES = {
  n: { min: 1, max: 10 },
  dias: { min: 1, max: 365, porDefecto: 30 },
  meses: { min: 1, max: 12, porDefecto: 6 },
  q: { min: 2, max: 80 },
  tema: { min: 2, max: TEMA_MAX },
  temas: { max: 200 },
};

// Material disponible: lo antiguo no tiene `status`, por eso $nin.
const DISPONIBLE = { status: { $nin: ["pending", "rejected"] } };
const CAMPOS = "_id filename description estante tipoMaterial tema tags createdAt uploadedBy assignedGroup status";
const APERTURAS = ["view", "preview", "open_link"];

const errorHttp = (status, message) => Object.assign(new Error(message), { status });

// Lee un entero de la query. Ausente → porDefecto; ilegible → 400; fuera de
// rango → se ajusta al tope.
const leerEntero = (valor, nombre, { min, max, porDefecto }) => {
  if (valor === undefined || valor === "") return porDefecto;
  if (typeof valor !== "string" && typeof valor !== "number") {
    throw errorHttp(400, `Parámetro "${nombre}" inválido.`);
  }
  const n = Number(valor);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    throw errorHttp(400, `Parámetro "${nombre}" debe ser un entero.`);
  }
  return Math.min(Math.max(n, min), max);
};

const leerTexto = (valor, nombre, { min, max }) => {
  if (typeof valor !== "string") {
    throw errorHttp(400, `Falta el parámetro "${nombre}".`);
  }
  const limpio = valor.replace(/\s+/g, " ").trim();
  if (limpio.length < min || limpio.length > max) {
    throw errorHttp(400, `"${nombre}" debe tener entre ${min} y ${max} caracteres.`);
  }
  return limpio;
};

const urlDelArchivo = (id) => {
  const base = String(process.env.FRONTEND_URL || "").trim().replace(/\/+$/, "");
  return `${base}/file/${id}`;
};

// La forma pública de un archivo: SOLO estos campos salen de la Biblioteca.
const aArchivoPublico = (f) => ({
  id: String(f._id),
  titulo: f.filename,
  tipoMaterial: f.tipoMaterial || null,
  estante: f.estante || null,
  tema: f.tema || null,
  creadoAt: f.createdAt,
  url: urlDelArchivo(f._id),
});

const reqDe = (usuario) => ({
  user: usuario,
  userGroupIds: (usuario.groups || []).map((g) => String(g?._id || g)),
});

const disponible = (f) => !f.status || f.status === "approved";

// Filtro completo de lo que la cuenta puede ver + `criterio`. null si su rol
// no ve nada.
const filtroVisible = (req, criterio = null) => {
  const permiso = buildFilePermissionFilter(req);
  if (permiso === null) return null;
  const partes = [DISPONIBLE];
  if (Object.keys(permiso).length) partes.push(permiso);
  if (criterio) partes.push(criterio);
  return { $and: partes };
};

const repoMongo = {
  buscarUsuario: (id) =>
    User.findById(id).select("_id role groups").lean(),
  listarArchivos: ({ filtro, orden = { createdAt: -1 }, limite }) =>
    File.find(filtro).sort(orden).limit(limite).select(CAMPOS).lean(),
  idsDeEtiquetas: async (regex) =>
    (await Tag.find({ name: regex }).select("_id").limit(200).lean()).map((t) => t._id),
  listarParaCobertura: ({ filtro }) =>
    File.find(filtro)
      .select("filename tema tags uploadedBy assignedGroup status")
      .populate("tags", "name")
      .lean(),
  accesosPorMes: (desde) =>
    FileAccessLog.aggregate([
      { $match: { createdAt: { $gte: desde } } },
      {
        $group: {
          _id: {
            mes: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
            tipo: {
              $cond: [{ $eq: ["$action", "download"] }, "descarga", "apertura"],
            },
          },
          total: { $sum: 1 },
          personas: { $addToSet: "$user" },
        },
      },
      {
        $project: {
          _id: 0,
          mes: "$_id.mes",
          tipo: "$_id.tipo",
          total: 1,
          personas: { $size: "$personas" },
        },
      },
    ]),
  subidasPorMes: (desde) =>
    File.aggregate([
      { $match: { createdAt: { $gte: desde } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          total: { $sum: 1 },
          personas: { $addToSet: "$uploadedBy" },
        },
      },
      { $project: { _id: 0, mes: "$_id", total: 1, personas: { $size: "$personas" } } },
    ]),
  contarPorOrdenar: () =>
    File.countDocuments({
      status: { $ne: "rejected" },
      $or: [{ estante: null }, { tipoMaterial: null }],
    }),
};

const crearApiIntegracion = ({
  repo = repoMongo,
  ahora = () => new Date(),
  log = console,
} = {}) => {
  // Resuelve `usuario` y devuelve el req equivalente para las reglas de
  // permiso. 400 si falta o es inválido; 404 si no existe.
  const resolverUsuario = async (valor) => {
    if (typeof valor !== "string" || !valor.trim()) {
      throw errorHttp(400, 'Falta el parámetro "usuario".');
    }
    if (!mongoose.Types.ObjectId.isValid(valor.trim())) {
      throw errorHttp(400, 'El parámetro "usuario" no es un id válido.');
    }
    const usuario = await repo.buscarUsuario(valor.trim());
    if (!usuario) throw errorHttp(404, "Usuario no encontrado.");
    return reqDe(usuario);
  };

  // Consulta con el filtro de permisos y, por si acaso, la regla individual.
  const visibles = async (req, criterio, { limite, orden } = {}) => {
    const filtro = filtroVisible(req, criterio);
    if (!filtro) return [];
    const filas = await repo.listarArchivos({ filtro, orden, limite });
    return (filas || []).filter((f) => disponible(f) && userCanAccessFile(req, f));
  };

  const manejar = (fn) => async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      if (error?.status && error.status < 500) {
        return res.status(error.status).json({ message: error.message });
      }
      log.error("Error en la API de integración:", error);
      return res.status(500).json({ message: "Error interno de la integración." });
    }
  };

  const novedades = manejar(async (req, res) => {
    const reqUsuario = await resolverUsuario(req.query.usuario);
    const n = leerEntero(req.query.n, "n", { ...TOPES.n, porDefecto: 3 });
    const dias = leerEntero(req.query.dias, "dias", TOPES.dias);
    const desde = new Date(ahora().getTime() - dias * 24 * 60 * 60 * 1000);
    const filas = await visibles(reqUsuario, { createdAt: { $gte: desde } }, {
      limite: n + 10,
    });
    const archivos = filas
      .filter((f) => new Date(f.createdAt) >= desde)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, n)
      .map(aArchivoPublico);
    res.status(200).json({ archivos });
  });

  const buscar = manejar(async (req, res) => {
    const reqUsuario = await resolverUsuario(req.query.usuario);
    const q = leerTexto(req.query.q, "q", TOPES.q);
    const n = leerEntero(req.query.n, "n", { ...TOPES.n, porDefecto: 5 });
    const rx = regexSinTildes(q);
    const tagIds = (await repo.idsDeEtiquetas(rx)) || [];
    const criterio = {
      $or: [
        { filename: rx },
        { tema: rx },
        { description: rx },
        ...(tagIds.length ? [{ tags: { $in: tagIds } }] : []),
      ],
    };
    const conTag = new Set(tagIds.map(String));
    const filas = await visibles(reqUsuario, criterio, { limite: 50 });
    // Orden: título, tema, etiqueta, descripción; a igualdad, lo más nuevo.
    const puntaje = (f) => {
      if (rx.test(f.filename || "")) return 0;
      if (rx.test(f.tema || "")) return 1;
      if ((f.tags || []).some((t) => conTag.has(String(t?._id || t)))) return 2;
      if (rx.test(f.description || "")) return 3;
      return 9;
    };
    const archivos = filas
      .map((f) => ({ f, p: puntaje(f) }))
      .filter(({ p }) => p < 9)
      .sort((a, b) => a.p - b.p || new Date(b.f.createdAt) - new Date(a.f.createdAt))
      .slice(0, n)
      .map(({ f }) => aArchivoPublico(f));
    res.status(200).json({ archivos });
  });

  const material = manejar(async (req, res) => {
    const reqUsuario = await resolverUsuario(req.query.usuario);
    const tema = leerTexto(req.query.tema, "tema", TOPES.tema);
    const n = leerEntero(req.query.n, "n", { ...TOPES.n, porDefecto: 5 });
    let estante = null;
    if (req.query.estante !== undefined && req.query.estante !== "") {
      if (typeof req.query.estante !== "string" || !CLAVES_ESTANTE.includes(req.query.estante)) {
        throw errorHttp(400, `estante inválido. Valores aceptados: ${CLAVES_ESTANTE.join(", ")}.`);
      }
      estante = req.query.estante;
    }
    const rx = regexSinTildes(tema);
    const tagIds = (await repo.idsDeEtiquetas(rx)) || [];
    const conTag = new Set(tagIds.map(String));
    const porEstante = estante ? [{ estante }] : [];

    // Fase 1: coinciden por tema o etiqueta. Fase 2: por título.
    const primero = await visibles(
      reqUsuario,
      {
        $and: [
          ...porEstante,
          { $or: [{ tema: rx }, ...(tagIds.length ? [{ tags: { $in: tagIds } }] : [])] },
        ],
      },
      { limite: n + 10 }
    );
    const segundo = await visibles(
      reqUsuario,
      { $and: [...porEstante, { filename: rx }] },
      { limite: n + 10 }
    );

    const vistos = new Set();
    const archivos = [];
    const porTemaOEtiqueta = (f) =>
      rx.test(f.tema || "") ||
      (f.tags || []).some((t) => conTag.has(String(t?._id || t)));
    const enEstante = (f) => !estante || f.estante === estante;
    for (const f of [
      ...primero.filter((f) => enEstante(f) && porTemaOEtiqueta(f)),
      ...segundo.filter((f) => enEstante(f) && rx.test(f.filename || "")),
    ]) {
      const id = String(f._id);
      if (vistos.has(id)) continue;
      vistos.add(id);
      archivos.push(aArchivoPublico(f));
      if (archivos.length >= n) break;
    }
    res.status(200).json({ archivos });
  });

  const cobertura = manejar(async (req, res) => {
    const { temas } = req.body || {};
    if (!Array.isArray(temas)) {
      throw errorHttp(400, 'Se espera { temas: [ ... ] }.');
    }
    if (temas.length > TOPES.temas.max) {
      throw errorHttp(400, `Se aceptan hasta ${TOPES.temas.max} temas por consulta.`);
    }
    const limpios = temas.map((t) => {
      if (typeof t !== "string") throw errorHttp(400, "Cada tema debe ser texto.");
      const limpio = t.replace(/\s+/g, " ").trim();
      if (limpio.length > TEMA_MAX) {
        throw errorHttp(400, `Cada tema admite hasta ${TEMA_MAX} caracteres.`);
      }
      return limpio;
    });

    // Lo visible para un residente sin grupos: lo público y disponible.
    const reqResidente = reqDe({
      _id: new mongoose.Types.ObjectId(),
      role: "residente",
      groups: [],
    });
    const filtro = filtroVisible(reqResidente);
    const filas = ((await repo.listarParaCobertura({ filtro })) || []).filter(
      (f) => disponible(f) && userCanAccessFile(reqResidente, f)
    );

    const resultado = limpios.map((tema) => {
      if (!tema) return { tema, archivos: 0 };
      const rx = regexSinTildes(tema);
      const archivos = filas.filter(
        (f) =>
          rx.test(f.tema || "") ||
          rx.test(f.filename || "") ||
          (f.tags || []).some((t) => rx.test(t?.name || ""))
      ).length;
      return { tema, archivos };
    });
    res.status(200).json({ temas: resultado });
  });

  const uso = manejar(async (req, res) => {
    const meses = leerEntero(req.query.meses, "meses", TOPES.meses);
    const hoy = ahora();
    const claves = [];
    for (let i = meses - 1; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - i, 1));
      claves.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
    }
    const desde = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - (meses - 1), 1));

    const [accesos, subidas, porOrdenar] = await Promise.all([
      repo.accesosPorMes(desde),
      repo.subidasPorMes(desde),
      repo.contarPorOrdenar(),
    ]);

    const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    // Solo se copian conteos: aunque el repo trajera más campos, no salen.
    const porMes = claves.map((mes) => {
      const apertura = (accesos || []).find((a) => a.mes === mes && a.tipo === "apertura");
      const descarga = (accesos || []).find((a) => a.mes === mes && a.tipo === "descarga");
      const subida = (subidas || []).find((s) => s.mes === mes);
      return {
        mes,
        aperturas: numero(apertura?.total),
        descargas: numero(descarga?.total),
        subidas: numero(subida?.total),
        personasQueAbren: numero(apertura?.personas),
        personasQueSuben: numero(subida?.personas),
      };
    });
    res.status(200).json({ porMes, porOrdenar: numero(porOrdenar) });
  });

  return { novedades, buscar, material, cobertura, uso };
};

const api = crearApiIntegracion();
const {
  novedades: integracionNovedades,
  buscar: integracionBuscar,
  material: integracionMaterial,
  cobertura: integracionCobertura,
  uso: integracionUso,
} = api;

export {
  crearApiIntegracion,
  aArchivoPublico,
  integracionNovedades,
  integracionBuscar,
  integracionMaterial,
  integracionCobertura,
  integracionUso,
  APERTURAS,
  TOPES,
};
