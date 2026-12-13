// Inicio por estantes en el servidor (controllers/estantesController.js):
// GET /api/files/estantes (conteos), GET /api/files?estante=&tipoMaterial=&sinTipo=
// (listado paginado) y POST /api/files/sugerencia.
//
// Fija:
// - la MISMA regla de permisos que la descarga individual: un archivo de otro
//   grupo no se cuenta ni aparece; solo material disponible (ni los pendientes
//   propios); el filtro Mongo coincide, archivo por archivo, con
//   userCanAccessFile;
// - «por ordenar» solo para admin y docente, con el alcance del panel Orden;
// - paginación sin repetir ni perder archivos;
// - la sugerencia sale del sugeridor del backend, con su motivo, y la carpeta
//   elegida solo cuenta si quien pide puede escribir en ella.
//
// Sin Mongo: el repo de dobles aplica el filtro con un evaluador mínimo de
// consultas Mongo ($and, $or, $in, $nin, $ne, igualdad y expresiones).

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { crearApiEstantes, filtroVisible, tieneFiltroDeEstante } from '../controllers/estantesController.js';
import { userCanAccessFile } from '../controllers/fileAccessController.js';
import { construirMapaCarpetas } from '../utils/orden.js';
import { alcanceDeOrden } from '../utils/alcanceOrden.js';

const oid = () => new mongoose.Types.ObjectId();

// --- Evaluador mínimo de filtros Mongo (lo que usan los controladores) ---
const esId = (v) => v instanceof mongoose.Types.ObjectId;
const igual = (a, b) => {
  if (b === null) return a === null || a === undefined;
  if (b instanceof RegExp) return typeof a === 'string' && b.test(a);
  if (Array.isArray(a)) return a.some((x) => igual(x, b));
  if (a === null || a === undefined) return false;
  return String(a) === String(b);
};
const esOperador = (c) =>
  c && typeof c === 'object' && !(c instanceof RegExp) && !esId(c) && !Array.isArray(c) &&
  Object.keys(c).length > 0 && Object.keys(c).every((k) => k.startsWith('$'));
const cumpleCampo = (valor, cond) => {
  if (!esOperador(cond)) return igual(valor, cond);
  return Object.entries(cond).every(([op, arg]) => {
    if (op === '$in') return arg.some((b) => igual(valor, b));
    if (op === '$nin') return !arg.some((b) => igual(valor, b));
    if (op === '$ne') return !igual(valor, arg);
    throw new Error(`operador no soportado en el doble: ${op}`);
  });
};
const cumple = (doc, filtro) =>
  Object.entries(filtro || {}).every(([k, cond]) => {
    if (k === '$and') return cond.every((f) => cumple(doc, f));
    if (k === '$or') return cond.some((f) => cumple(doc, f));
    return cumpleCampo(doc[k], cond);
  });

// --- Datos ---
const GRUPO_A = oid();
const GRUPO_B = oid();
const AUTOR = oid();

const ADMIN = { _id: oid(), role: 'admin', groups: [] };
const RESIDENTE_A = { _id: oid(), role: 'residente', groups: [GRUPO_A] };
const RESIDENTE_SIN = { _id: oid(), role: 'residente', groups: [] };
const DOCENTE_A = { _id: oid(), role: 'docente', groups: [GRUPO_A] };
const SIN_ACTIVAR = { _id: oid(), role: 'usuario', groups: [] };
const USUARIOS = [ADMIN, RESIDENTE_A, RESIDENTE_SIN, DOCENTE_A, SIN_ACTIVAR];

const CARPETA_PUBLICA = { _id: oid(), name: 'Neurorradiología', parentFolder: null, createdBy: AUTOR, assignedGroup: null };
const CARPETA_MAMA_A = { _id: oid(), name: 'Mama', parentFolder: null, createdBy: AUTOR, assignedGroup: GRUPO_A };
const CARPETA_B = { _id: oid(), name: 'Tórax grupo B', parentFolder: null, createdBy: AUTOR, assignedGroup: GRUPO_B };
const CARPETAS = [CARPETA_PUBLICA, CARPETA_MAMA_A, CARPETA_B];

const TAG_SIGNOS = { _id: oid(), name: 'signos radiológicos' };

let segundo = 0;
const archivo = (extra) => ({
  _id: oid(),
  filename: 'documento.pdf',
  description: '',
  tags: [],
  folder: CARPETA_PUBLICA._id,
  uploadedBy: AUTOR,
  assignedGroup: null,
  status: 'approved',
  createdAt: new Date(Date.UTC(2026, 10, 1, 0, 0, segundo++)),
  ...extra,
});

const NEURO_CLASE = archivo({ filename: 'Clase de neuro.pdf', estante: 'neuro', tipoMaterial: 'clase' });
const NEURO_PAPER = archivo({ filename: 'Paper ictus.pdf', estante: 'neuro', tipoMaterial: 'paper', tema: 'Absceso cerebral' });
const NEURO_SIN_TIPO = archivo({ filename: 'Apunte neuro.pdf', estante: 'neuro' });
const NEURO_GRUPO_A = archivo({ filename: 'Neuro grupo A.pdf', estante: 'neuro', tipoMaterial: 'clase', assignedGroup: GRUPO_A, folder: CARPETA_MAMA_A._id });
const NEURO_GRUPO_B = archivo({ filename: 'Neuro grupo B.pdf', estante: 'neuro', tipoMaterial: 'clase', assignedGroup: GRUPO_B, folder: CARPETA_B._id });
const NEURO_PENDIENTE_PROPIO = archivo({ filename: 'Neuro pendiente.pdf', estante: 'neuro', tipoMaterial: 'clase', status: 'pending', uploadedBy: RESIDENTE_A._id });
const NEURO_RECHAZADO = archivo({ filename: 'Neuro rechazado.pdf', estante: 'neuro', tipoMaterial: 'clase', status: 'rejected' });
const TORAX_ANTIGUO = archivo({ filename: 'Tórax antiguo.pdf', estante: 'torax', tipoMaterial: 'guia', status: undefined, tema: 'Neumotórax' });
const SIN_ESTANTE = archivo({ filename: 'Sin ordenar.pdf' });
const CON_ETIQUETA = archivo({ filename: 'Varios.pdf', estante: 'torax', tipoMaterial: 'caso', tags: [TAG_SIGNOS._id] });
const PROPIO_DOCENTE_SIN_TIPO = archivo({ filename: 'Mío.pdf', estante: 'mama', uploadedBy: DOCENTE_A._id, folder: CARPETA_B._id });
const TODOS = [
  NEURO_CLASE, NEURO_PAPER, NEURO_SIN_TIPO, NEURO_GRUPO_A, NEURO_GRUPO_B, NEURO_PENDIENTE_PROPIO,
  NEURO_RECHAZADO, TORAX_ANTIGUO, SIN_ESTANTE, CON_ETIQUETA, PROPIO_DOCENTE_SIN_TIPO,
];

const reqDe = (u) => ({ user: u, userGroupIds: u.groups.map(String) });
const disponible = (f) => !f.status || f.status === 'approved';

// Repo de dobles. `ignorarFiltro` devuelve todo en el listado, para comprobar
// que la regla individual (userCanAccessFile) igual impide que algo ajeno salga.
const crearRepo = ({ archivos = TODOS, ignorarFiltro = false } = {}) => {
  const llamadas = { listarPagina: [], contar: [], conteo: [] };
  const ordenar = (lista, orden) => {
    const [[campo, sentido]] = Object.entries(orden);
    return [...lista].sort((a, b) => {
      const va = a[campo] instanceof Date ? a[campo].getTime() : String(a[campo]);
      const vb = b[campo] instanceof Date ? b[campo].getTime() : String(b[campo]);
      if (va < vb) return -sentido;
      if (va > vb) return sentido;
      return String(a._id) < String(b._id) ? -sentido : sentido;
    });
  };
  return {
    llamadas,
    conteoPorEstanteYTipo: async (filtro) => {
      llamadas.conteo.push(filtro);
      const m = new Map();
      for (const f of archivos.filter((f) => cumple(f, filtro))) {
        const k = `${f.estante ?? ''}|${f.tipoMaterial ?? ''}`;
        m.set(k, (m.get(k) || 0) + 1);
      }
      return [...m].map(([k, n]) => {
        const [estante, tipoMaterial] = k.split('|');
        return { estante: estante || null, tipoMaterial: tipoMaterial || null, n };
      });
    },
    listarCarpetas: async () => CARPETAS,
    contar: async (filtro) => {
      llamadas.contar.push(filtro);
      return archivos.filter((f) => cumple(f, filtro)).length;
    },
    listarPagina: async ({ filtro, orden, salto, limite }) => {
      llamadas.listarPagina.push({ filtro, orden, salto, limite });
      const base = ignorarFiltro ? archivos : archivos.filter((f) => cumple(f, filtro));
      return ordenar(base, orden).slice(salto, salto + limite);
    },
    idsDeEtiquetas: async (rx) => [TAG_SIGNOS].filter((t) => rx.test(t.name)).map((t) => t._id),
    buscarCarpeta: async (id) => CARPETAS.find((c) => String(c._id) === String(id)) || null,
    rutaDeCarpeta: async (id) => {
      const c = CARPETAS.find((x) => String(x._id) === String(id));
      return c ? [c.name] : [];
    },
  };
};

const montar = async (repo = crearRepo()) => {
  const api = crearApiEstantes({ repo, log: { error() {} } });
  const app = express();
  app.use(express.json());
  // En lugar de `protect`: la cuenta llega por cabecera.
  app.use((req, _res, next) => {
    const u = USUARIOS.find((x) => String(x._id) === req.get('x-usuario'));
    req.user = u;
    req.userGroupIds = (u?.groups || []).map(String);
    next();
  });
  app.get('/estantes', api.conteos);
  app.get('/files', api.listar);
  app.post('/sugerencia', api.sugerencia);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    repo,
    get: async (u, ruta, query = {}) => {
      const r = await fetch(`${base}${ruta}?${new URLSearchParams(query)}`, {
        headers: { 'x-usuario': String(u._id) },
      });
      return { status: r.status, body: await r.json() };
    },
    post: async (u, ruta, body) => {
      const r = await fetch(`${base}${ruta}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-usuario': String(u._id) },
        body: JSON.stringify(body),
      });
      return { status: r.status, body: await r.json() };
    },
    cerrar: () => new Promise((r) => server.close(r)),
  };
};

const ids = (lista) => lista.map((f) => String(f._id));

test('el filtro de la consulta coincide, archivo por archivo, con la regla de la descarga individual', () => {
  for (const u of USUARIOS) {
    const req = reqDe(u);
    const filtro = filtroVisible(req);
    for (const f of TODOS) {
      const esperado = disponible(f) && userCanAccessFile(req, f);
      const obtenido = filtro ? cumple(f, filtro) : false;
      assert.equal(obtenido, esperado, `${u.role} ${u.groups.length ? 'con grupo' : 'sin grupo'} y «${f.filename}»`);
    }
  }
});

test('conteos: un archivo de otro grupo no se cuenta; ni pendientes (ni los propios) ni rechazados', async () => {
  const ctx = await montar();
  try {
    const r = await ctx.get(RESIDENTE_A, '/estantes');
    assert.equal(r.status, 200);
    const neuro = r.body.estantes.find((e) => e.clave === 'neuro');
    // NEURO_CLASE, NEURO_PAPER, NEURO_SIN_TIPO, NEURO_GRUPO_A (no B, ni pendiente, ni rechazado).
    assert.equal(neuro.archivos, 4);
    assert.deepEqual(neuro.porTipo, { clase: 2, paper: 1, protocolo: 0, guia: 0, caso: 0, video: 0, otro: 0, sinTipo: 1 });
    const torax = r.body.estantes.find((e) => e.clave === 'torax');
    assert.equal(torax.archivos, 2, 'el antiguo sin estado cuenta');
    assert.equal(r.body.sinEstante, 1);
    assert.equal(r.body.total, 4 + 2 + 1 + 1, 'mama: el del docente es público');
    assert.equal(r.body.estantes.length, 8);
    assert.equal(r.body.porOrdenar, undefined, 'un residente no ve «por ordenar»');

    // Sin grupo: lo del grupo A tampoco.
    const s = await ctx.get(RESIDENTE_SIN, '/estantes');
    assert.equal(s.body.estantes.find((e) => e.clave === 'neuro').archivos, 3);

    // Docente del grupo A: lo suyo y lo de su grupo; lo público ajeno no.
    const d = await ctx.get(DOCENTE_A, '/estantes');
    assert.equal(d.body.estantes.find((e) => e.clave === 'neuro').archivos, 1);
    assert.equal(d.body.estantes.find((e) => e.clave === 'mama').archivos, 1);
    assert.equal(d.body.total, 2);

    // Cuenta sin activar: todo en cero, sin consultar la base.
    const llamadas = ctx.repo.llamadas.conteo.length;
    const u = await ctx.get(SIN_ACTIVAR, '/estantes');
    assert.equal(u.status, 200);
    assert.equal(u.body.total, 0);
    assert.equal(ctx.repo.llamadas.conteo.length, llamadas);
  } finally {
    await ctx.cerrar();
  }
});

test('conteos: «por ordenar» solo para admin y docente, igual al alcance del panel Orden', async () => {
  const ctx = await montar();
  try {
    const falta = (f) => !f.estante || !f.tipoMaterial;
    for (const u of [ADMIN, DOCENTE_A]) {
      const r = await ctx.get(u, '/estantes');
      const alcance = alcanceDeOrden(reqDe(u), construirMapaCarpetas(CARPETAS));
      const esperado = TODOS.filter((f) => alcance.puedeArchivo(f) && falta(f)).length;
      assert.equal(r.body.porOrdenar, esperado, u.role);
    }
    assert.equal((await ctx.get(ADMIN, '/estantes')).body.porOrdenar, 3);
  } finally {
    await ctx.cerrar();
  }
});

test('listado por estante: misma regla de permisos; aunque la base devolviera algo ajeno, no sale', async () => {
  for (const ignorarFiltro of [false, true]) {
    const ctx = await montar(crearRepo({ ignorarFiltro }));
    try {
      const r = await ctx.get(RESIDENTE_A, '/files', { estante: 'neuro', limit: '100' });
      assert.equal(r.status, 200);
      const vistos = ids(r.body.items);
      assert.ok(!vistos.includes(String(NEURO_GRUPO_B._id)), 'archivo del grupo B');
      assert.ok(!vistos.includes(String(NEURO_PENDIENTE_PROPIO._id)), 'pendiente propio');
      assert.ok(!vistos.includes(String(NEURO_RECHAZADO._id)), 'rechazado');
      if (!ignorarFiltro) {
        assert.deepEqual(new Set(vistos), new Set(ids([NEURO_CLASE, NEURO_PAPER, NEURO_SIN_TIPO, NEURO_GRUPO_A])));
        assert.equal(r.body.pagination.totalItems, 4);
      }
    } finally {
      await ctx.cerrar();
    }
  }
});

test('listado: tipoMaterial, sinTipo y búsqueda sin tildes en título, tema y etiquetas', async () => {
  const ctx = await montar();
  try {
    const clase = await ctx.get(RESIDENTE_A, '/files', { estante: 'neuro', tipoMaterial: 'clase' });
    assert.deepEqual(new Set(ids(clase.body.items)), new Set(ids([NEURO_CLASE, NEURO_GRUPO_A])));

    const sinTipo = await ctx.get(RESIDENTE_A, '/files', { estante: 'neuro', sinTipo: '1' });
    assert.deepEqual(ids(sinTipo.body.items), ids([NEURO_SIN_TIPO]));

    const tema = await ctx.get(RESIDENTE_A, '/files', { estante: 'torax', search: 'NEUMOTORAX' });
    assert.deepEqual(ids(tema.body.items), ids([TORAX_ANTIGUO]));

    const etiqueta = await ctx.get(RESIDENTE_A, '/files', { estante: 'torax', search: 'radiologicos' });
    assert.deepEqual(ids(etiqueta.body.items), ids([CON_ETIQUETA]));

    const ajeno = await ctx.get(RESIDENTE_A, '/files', { estante: 'neuro', search: 'grupo B' });
    assert.deepEqual(ajeno.body.items, [], 'buscar no destapa lo de otro grupo');

    const soloTipo = await ctx.get(RESIDENTE_A, '/files', { tipoMaterial: 'guia' });
    assert.deepEqual(ids(soloTipo.body.items), ids([TORAX_ANTIGUO]));
  } finally {
    await ctx.cerrar();
  }
});

test('listado: valores desconocidos → 400; rol sin acceso → 403', async () => {
  const ctx = await montar();
  try {
    assert.equal((await ctx.get(RESIDENTE_A, '/files', { estante: 'cardio' })).status, 400);
    assert.equal((await ctx.get(RESIDENTE_A, '/files', { tipoMaterial: 'libro' })).status, 400);
    assert.equal((await ctx.get(RESIDENTE_A, '/files', { tipoMaterial: 'clase', sinTipo: '1' })).status, 400);
    assert.equal((await ctx.get(RESIDENTE_A, '/files', { sinTipo: 'quizas' })).status, 400);
    assert.equal((await ctx.get(RESIDENTE_A, '/files', { estante: 'neuro', folderId: 'x' })).status, 400);
    assert.equal((await ctx.get(SIN_ACTIVAR, '/files', { estante: 'neuro' })).status, 403);
    assert.equal(ctx.repo.llamadas.listarPagina.length, 0, 'no se consulta nada');
  } finally {
    await ctx.cerrar();
  }
});

test('paginación: páginas completas, sin repetir ni perder archivos, con el total', async () => {
  const mismaFecha = new Date(Date.UTC(2026, 10, 20));
  const muchos = Array.from({ length: 30 }, (_, i) =>
    archivo({ filename: `Neuro ${i}.pdf`, estante: 'neuro', tipoMaterial: 'clase', createdAt: i < 10 ? mismaFecha : new Date(Date.UTC(2026, 9, i)) })
  );
  const ajeno = archivo({ filename: 'Ajeno.pdf', estante: 'neuro', assignedGroup: GRUPO_B });
  const ctx = await montar(crearRepo({ archivos: [...muchos, ajeno] }));
  try {
    const vistos = [];
    const tamanos = [];
    for (let page = 1; page <= 3; page++) {
      const r = await ctx.get(RESIDENTE_A, '/files', { estante: 'neuro', page: String(page), limit: '12' });
      assert.equal(r.status, 200);
      assert.equal(r.body.pagination.totalItems, 30);
      assert.equal(r.body.pagination.totalPages, 3);
      assert.equal(r.body.pagination.hasNextPage, page < 3);
      assert.equal(r.body.pagination.hasPrevPage, page > 1);
      tamanos.push(r.body.items.length);
      vistos.push(...ids(r.body.items));
    }
    assert.deepEqual(tamanos, [12, 12, 6]);
    assert.equal(new Set(vistos).size, 30, 'sin repetidos');
    assert.deepEqual(new Set(vistos), new Set(ids(muchos)));

    // Orden estable: la fecha y luego el _id.
    const { orden } = ctx.repo.llamadas.listarPagina[0];
    assert.deepEqual(orden, { createdAt: -1, _id: -1 });

    // Tope del límite y página por defecto.
    const tope = await ctx.get(RESIDENTE_A, '/files', { estante: 'neuro', limit: '500' });
    assert.equal(tope.body.pagination.limit, 100);
    assert.equal(tope.body.pagination.page, 1);
    // Sin page ni limit igual pagina (24).
    const def = await ctx.get(RESIDENTE_A, '/files', { estante: 'neuro' });
    assert.equal(def.body.items.length, 24);
  } finally {
    await ctx.cerrar();
  }
});

test('el listado de siempre sigue igual sin filtros de estante', () => {
  assert.equal(tieneFiltroDeEstante({ folderId: 'x', search: 'algo', page: '2' }), false);
  assert.equal(tieneFiltroDeEstante({ estante: '' }), false);
  assert.equal(tieneFiltroDeEstante({ estante: 'neuro' }), true);
  assert.equal(tieneFiltroDeEstante({ tipoMaterial: 'clase' }), true);
  assert.equal(tieneFiltroDeEstante({ sinTipo: '1' }), true);
});

test('sugerencia: estante y tipo del sugeridor del backend, cada uno con su motivo', async () => {
  const ctx = await montar();
  try {
    const r = await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'Clase de tórax - TEP.pdf' });
    assert.equal(r.status, 200);
    assert.equal(r.body.estante, 'torax');
    assert.equal(r.body.tipoMaterial, 'clase');
    assert.match(r.body.motivo.estante, /nombre del archivo sugiere Tórax/);
    assert.match(r.body.motivo.tipoMaterial, /nombre del archivo sugiere Clase/);
    assert.deepEqual(Object.keys(r.body).sort(), ['estante', 'motivo', 'tipoMaterial']);

    // Extensión o MIME cuando el nombre no la trae.
    const video = await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'grabación sin nombre', mime: 'video/mp4' });
    assert.equal(video.body.tipoMaterial, 'video');
    const ext = await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'Mama', extension: '.pptx' });
    assert.equal(ext.body.estante, 'mama');
    assert.equal(ext.body.tipoMaterial, 'clase');
    assert.match(ext.body.motivo.tipoMaterial, /\.pptx/);

    // Nada claro → null, sin inventar.
    const nada = await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'documento.pdf' });
    assert.deepEqual(nada.body, { estante: null, tipoMaterial: null, motivo: { estante: null, tipoMaterial: null } });

    // Ambiguo (vascular y neuro) → no decide el estante.
    const ambiguo = await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'AngioTC cerebral.pdf' });
    assert.equal(ambiguo.body.estante, null);
  } finally {
    await ctx.cerrar();
  }
});

test('sugerencia: la carpeta elegida cuenta solo si quien pide puede escribir en ella', async () => {
  const ctx = await montar();
  try {
    const conCarpeta = await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'documento.pdf', carpetaId: String(CARPETA_MAMA_A._id) });
    assert.equal(conCarpeta.status, 200);
    assert.equal(conCarpeta.body.estante, 'mama');
    assert.match(conCarpeta.body.motivo.estante, /carpeta «Mama»/);

    // Carpeta de otro grupo: 403, y su nombre no sale.
    const ajena = await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'documento.pdf', carpetaId: String(CARPETA_B._id) });
    assert.equal(ajena.status, 403);
    assert.ok(!JSON.stringify(ajena.body).includes('grupo B'));

    assert.equal((await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'x.pdf', carpetaId: 'no-es-id' })).status, 400);
    assert.equal((await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'x.pdf', carpetaId: String(oid()) })).status, 404);
    assert.equal((await ctx.post(RESIDENTE_A, '/sugerencia', {})).status, 400);
    assert.equal((await ctx.post(RESIDENTE_A, '/sugerencia', { nombre: 'a'.repeat(300) })).status, 400);
  } finally {
    await ctx.cerrar();
  }
});
