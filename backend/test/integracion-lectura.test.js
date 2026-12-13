// API de integración de lectura (contrato de adopción, sección 2):
// GET /novedades, /buscar, /material, /uso y POST /cobertura.
//
// Fija las decisiones de controllers/integracionBibliotecaController.js:
// - la visibilidad es la de la cuenta `usuario` con la MISMA regla que la
//   descarga individual (un archivo de otro grupo nunca aparece, aunque la
//   consulta a la base lo devolviera por error);
// - sin `usuario` o con uno inválido → 400; inexistente → 404; sin listar nada;
// - topes de parámetros;
// - la forma pública de cada archivo, sin ids de Drive ni datos de quien subió;
// - /uso y /cobertura devuelven solo conteos, sin nombres ni correos;
// - las rutas nuevas quedan detrás de la misma llave (fail-closed).
//
// Sin Mongo: el controlador se arma con un repo de dobles.

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { crearApiIntegracion } from '../controllers/integracionBibliotecaController.js';
import { buildFilePermissionFilter } from '../controllers/fileController.js';

const oid = () => new mongoose.Types.ObjectId();

const GRUPO_A = oid();
const GRUPO_B = oid();
const AUTOR = oid();

const RESIDENTE_A = { _id: oid(), role: 'residente', groups: [GRUPO_A], email: 'res@x.cl', username: 'Residente A' };
const DOCENTE_A = { _id: oid(), role: 'docente', groups: [GRUPO_A] };
const SIN_ACTIVAR = { _id: oid(), role: 'usuario', groups: [] };
const USUARIOS = [RESIDENTE_A, DOCENTE_A, SIN_ACTIVAR];

const TAG_RX = { _id: oid(), name: 'radiografía' };

const hace = (dias) => new Date(Date.UTC(2026, 11, 12) - dias * 86400000);

const archivo = (extra) => ({
  _id: oid(),
  filename: 'documento.pdf',
  description: '',
  tags: [],
  driveFileId: `DRIVE-SECRETO-${oid()}`,
  secureUrl: 'https://drive.google.com/uc?id=SECRETO',
  uploadedBy: AUTOR,
  assignedGroup: null,
  status: 'approved',
  createdAt: hace(1),
  ...extra,
});

const PUBLICO = archivo({ filename: 'Clase de Tórax.pdf', estante: 'torax', tipoMaterial: 'clase', tema: 'Neumotórax', createdAt: hace(1) });
const DE_GRUPO_A = archivo({ filename: 'Protocolo neuro grupo A.pdf', assignedGroup: GRUPO_A, tema: 'Absceso cerebral', createdAt: hace(2) });
const DE_GRUPO_B = archivo({ filename: 'Clase de tórax grupo B.pdf', assignedGroup: GRUPO_B, tema: 'Absceso cerebral', createdAt: hace(0) });
const PENDIENTE_PROPIO = archivo({ filename: 'Tórax pendiente.pdf', status: 'pending', uploadedBy: RESIDENTE_A._id, createdAt: hace(0) });
const RECHAZADO = archivo({ filename: 'Tórax rechazado.pdf', status: 'rejected', createdAt: hace(0) });
const ANTIGUO = archivo({ filename: 'Absceso cerebral antiguo.pdf', status: undefined, createdAt: hace(90) });
const CON_TAG = archivo({ filename: 'Material variado.pdf', tags: [TAG_RX._id], createdAt: hace(3) });
const SOLO_DESCRIPCION = archivo({ filename: 'Apuntes.pdf', description: 'Repaso de tórax', createdAt: hace(4) });
const TODOS = [PUBLICO, DE_GRUPO_A, DE_GRUPO_B, PENDIENTE_PROPIO, RECHAZADO, ANTIGUO, CON_TAG, SOLO_DESCRIPCION];

// Repo de dobles: IGNORA el filtro y devuelve todo, para comprobar que la
// regla individual (userCanAccessFile) igual impide que algo ajeno salga.
const crearRepo = ({ archivos = TODOS, usuarios = USUARIOS, uso = {} } = {}) => {
  const llamadas = { listarArchivos: [], buscarUsuario: [] };
  return {
    llamadas,
    buscarUsuario: async (id) => {
      llamadas.buscarUsuario.push(id);
      return usuarios.find((u) => String(u._id) === String(id)) || null;
    },
    listarArchivos: async (args) => {
      llamadas.listarArchivos.push(args);
      return archivos;
    },
    idsDeEtiquetas: async (rx) => [TAG_RX].filter((t) => rx.test(t.name)).map((t) => t._id),
    listarParaCobertura: async () =>
      archivos.map((f) => ({ ...f, tags: f.tags.map((id) => (String(id) === String(TAG_RX._id) ? TAG_RX : { _id: id, name: '' })) })),
    accesosPorMes: async () => uso.accesos || [],
    subidasPorMes: async () => uso.subidas || [],
    contarPorOrdenar: async () => uso.porOrdenar ?? 0,
  };
};

const montar = async (repo = crearRepo()) => {
  const api = crearApiIntegracion({
    repo,
    ahora: () => new Date('2026-12-12T12:00:00Z'),
    log: { error() {} },
  });
  const app = express();
  app.use(express.json());
  app.get('/novedades', api.novedades);
  app.get('/buscar', api.buscar);
  app.get('/material', api.material);
  app.post('/cobertura', api.cobertura);
  app.get('/uso', api.uso);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    repo,
    get: async (ruta, query = {}) => {
      const r = await fetch(`${base}${ruta}?${new URLSearchParams(query)}`);
      return { status: r.status, body: await r.json() };
    },
    post: async (ruta, body) => {
      const r = await fetch(`${base}${ruta}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: r.status, body: await r.json() };
    },
    cerrar: () => new Promise((r) => server.close(r)),
  };
};

const ids = (body) => body.archivos.map((a) => a.id);
const reqDe = (u) => ({ user: u, userGroupIds: u.groups.map(String) });

test('usuario ausente o inválido → 400; inexistente → 404; nunca se lista nada', async () => {
  const ctx = await montar();
  try {
    for (const ruta of ['/novedades', '/buscar', '/material']) {
      const extra = ruta === '/buscar' ? { q: 'torax' } : ruta === '/material' ? { tema: 'torax' } : {};
      assert.equal((await ctx.get(ruta, extra)).status, 400, `${ruta} sin usuario`);
      assert.equal((await ctx.get(ruta, { ...extra, usuario: 'no-es-un-id' })).status, 400);
      const r = await ctx.get(ruta, { ...extra, usuario: String(oid()) });
      assert.equal(r.status, 404, `${ruta} usuario inexistente`);
      assert.equal(r.body.archivos, undefined);
    }
    assert.equal(ctx.repo.llamadas.listarArchivos.length, 0, 'no debe consultar archivos');
  } finally {
    await ctx.cerrar();
  }
});

test('novedades: misma regla que la descarga individual (un archivo de otro grupo nunca aparece)', async () => {
  const ctx = await montar();
  try {
    const r = await ctx.get('/novedades', { usuario: String(RESIDENTE_A._id), n: '10' });
    assert.equal(r.status, 200);
    const vistos = ids(r.body);
    assert.ok(!vistos.includes(String(DE_GRUPO_B._id)), 'archivo del grupo B');
    assert.ok(!vistos.includes(String(RECHAZADO._id)), 'rechazado');
    assert.ok(!vistos.includes(String(PENDIENTE_PROPIO._id)), 'pendiente (ni el propio)');
    assert.ok(!vistos.includes(String(ANTIGUO._id)), 'fuera de los 30 días');
    assert.ok(vistos.includes(String(PUBLICO._id)));
    assert.ok(vistos.includes(String(DE_GRUPO_A._id)));
    // Orden: lo más nuevo primero.
    assert.deepEqual(vistos, [PUBLICO, DE_GRUPO_A, CON_TAG, SOLO_DESCRIPCION].map((f) => String(f._id)));

    // La consulta lleva el filtro de permisos de ESA cuenta.
    const { filtro } = ctx.repo.llamadas.listarArchivos.at(-1);
    assert.deepEqual(filtro.$and[1], buildFilePermissionFilter(reqDe(RESIDENTE_A)));
    assert.deepEqual(filtro.$and[0], { status: { $nin: ['pending', 'rejected'] } });

    // Docente del grupo A: solo lo de su grupo (lo público no es suyo).
    const d = await ctx.get('/novedades', { usuario: String(DOCENTE_A._id), n: '10' });
    assert.deepEqual(ids(d.body), [String(DE_GRUPO_A._id)]);

    // Cuenta sin activar: nada.
    const u = await ctx.get('/novedades', { usuario: String(SIN_ACTIVAR._id) });
    assert.equal(u.status, 200);
    assert.deepEqual(u.body.archivos, []);
  } finally {
    await ctx.cerrar();
  }
});

test('forma pública: solo id, titulo, tipoMaterial, estante, tema, creadoAt y url; sin Drive ni autor', async () => {
  const previo = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'https://biblioteca.ejemplo.cl/';
  const ctx = await montar();
  try {
    const r = await ctx.get('/novedades', { usuario: String(RESIDENTE_A._id), n: '1' });
    assert.deepEqual(r.body.archivos, [{
      id: String(PUBLICO._id),
      titulo: 'Clase de Tórax.pdf',
      tipoMaterial: 'clase',
      estante: 'torax',
      tema: 'Neumotórax',
      creadoAt: PUBLICO.createdAt.toISOString(),
      url: `https://biblioteca.ejemplo.cl/file/${PUBLICO._id}`,
    }]);
    const todo = JSON.stringify((await ctx.get('/buscar', { usuario: String(RESIDENTE_A._id), q: 'pdf', n: '10' })).body);
    assert.ok(!todo.includes('DRIVE-SECRETO'), 'un id de Drive salió');
    assert.ok(!todo.includes('drive.google.com'), 'una URL de Drive salió');
    assert.ok(!todo.includes(String(AUTOR)), 'el id de quien subió salió');
    assert.ok(!/uploadedBy|email|username/.test(todo));
  } finally {
    await ctx.cerrar();
    if (previo === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previo;
  }
});

test('topes: n se ajusta a 1–10; números ilegibles, q, tema, estante y temas fuera de rango → 400', async () => {
  const muchos = Array.from({ length: 15 }, (_, i) => archivo({ filename: `Tórax ${i}.pdf`, createdAt: hace(1) }));
  const ctx = await montar(crearRepo({ archivos: muchos }));
  const u = String(RESIDENTE_A._id);
  try {
    assert.equal((await ctx.get('/novedades', { usuario: u, n: '50' })).body.archivos.length, 10);
    assert.equal((await ctx.get('/novedades', { usuario: u, n: '0' })).body.archivos.length, 1);
    assert.equal((await ctx.get('/novedades', { usuario: u })).body.archivos.length, 3, 'n por defecto 3');
    assert.equal((await ctx.get('/buscar', { usuario: u, q: 'torax' })).body.archivos.length, 5, 'n por defecto 5');
    assert.equal((await ctx.get('/buscar', { usuario: u, q: 'torax', n: '99' })).body.archivos.length, 10);
    assert.equal((await ctx.get('/novedades', { usuario: u, n: 'abc' })).status, 400);
    assert.equal((await ctx.get('/novedades', { usuario: u, dias: '1.5' })).status, 400);
    assert.equal((await ctx.get('/buscar', { usuario: u, q: 'a' })).status, 400);
    assert.equal((await ctx.get('/buscar', { usuario: u, q: 'x'.repeat(81) })).status, 400);
    assert.equal((await ctx.get('/buscar', { usuario: u, q: 'x'.repeat(80) })).status, 200);
    assert.equal((await ctx.get('/material', { usuario: u, tema: 'x'.repeat(121) })).status, 400);
    assert.equal((await ctx.get('/material', { usuario: u, tema: 'torax', estante: 'pulmon' })).status, 400);
    assert.equal((await ctx.post('/cobertura', { temas: Array(201).fill('torax') })).status, 400);
    assert.equal((await ctx.post('/cobertura', { temas: 'torax' })).status, 400);
    assert.equal((await ctx.post('/cobertura', { temas: [42] })).status, 400);
    assert.equal((await ctx.post('/cobertura', { temas: ['x'.repeat(121)] })).status, 400);
    assert.equal((await ctx.post('/cobertura', { temas: Array(200).fill('torax') })).status, 200);
    assert.equal((await ctx.get('/uso', { meses: '50' })).body.porMes.length, 12);
    assert.equal((await ctx.get('/uso', { meses: 'x' })).status, 400);
  } finally {
    await ctx.cerrar();
  }
});

test('buscar: sin tildes ni mayúsculas; título, tema, etiqueta y descripción, en ese orden', async () => {
  const ctx = await montar();
  try {
    const r = await ctx.get('/buscar', { usuario: String(RESIDENTE_A._id), q: 'TORAX', n: '10' });
    assert.equal(r.status, 200);
    assert.deepEqual(ids(r.body), [PUBLICO, SOLO_DESCRIPCION].map((f) => String(f._id)));

    const t = await ctx.get('/buscar', { usuario: String(RESIDENTE_A._id), q: 'radiografia' });
    assert.deepEqual(ids(t.body), [String(CON_TAG._id)], 'por etiqueta, sin tilde');

    const g = await ctx.get('/buscar', { usuario: String(RESIDENTE_A._id), q: 'grupo' });
    assert.deepEqual(ids(g.body), [String(DE_GRUPO_A._id)], 'el del grupo B nunca');
  } finally {
    await ctx.cerrar();
  }
});

test('material: primero por tema o etiqueta, después por título; filtra por estante', async () => {
  const porTitulo = archivo({ filename: 'Absceso cerebral: revisión.pdf', createdAt: hace(0) });
  const porTema = archivo({ filename: 'Clase 3.pdf', tema: 'Absceso cerebral', estante: 'neuro', createdAt: hace(5) });
  const ctx = await montar(crearRepo({ archivos: [porTitulo, porTema, DE_GRUPO_B] }));
  try {
    const r = await ctx.get('/material', { usuario: String(RESIDENTE_A._id), tema: 'absceso CEREBRAL' });
    assert.deepEqual(ids(r.body), [String(porTema._id), String(porTitulo._id)]);
    const e = await ctx.get('/material', { usuario: String(RESIDENTE_A._id), tema: 'absceso cerebral', estante: 'neuro' });
    assert.deepEqual(ids(e.body), [String(porTema._id)]);
  } finally {
    await ctx.cerrar();
  }
});

test('cobertura: cuenta lo visible para un residente (lo público y disponible); solo conteos', async () => {
  const ctx = await montar();
  try {
    const r = await ctx.post('/cobertura', { temas: ['Absceso cerebral', 'neumotorax', 'radiografía', 'nada que ver', ''] });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, {
      temas: [
        // ANTIGUO (sin status, público) cuenta; los de grupo A y B no.
        { tema: 'Absceso cerebral', archivos: 1 },
        { tema: 'neumotorax', archivos: 1 },
        { tema: 'radiografía', archivos: 1 },
        { tema: 'nada que ver', archivos: 0 },
        { tema: '', archivos: 0 },
      ],
    });
  } finally {
    await ctx.cerrar();
  }
});

test('uso: solo agregados por mes, sin nombres ni correos aunque el repo los trajera', async () => {
  const ctx = await montar(crearRepo({
    uso: {
      accesos: [
        { mes: '2026-12', tipo: 'apertura', total: 7, personas: 3, nombres: ['Ana Pérez'], email: 'ana@x.cl' },
        { mes: '2026-11', tipo: 'descarga', total: 2, personas: 1, user: 'Juan' },
      ],
      subidas: [{ mes: '2026-12', total: 4, personas: 2, username: 'Ana Pérez' }],
      porOrdenar: 11,
    },
  }));
  try {
    const r = await ctx.get('/uso', { meses: '2' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, {
      porMes: [
        { mes: '2026-11', aperturas: 0, descargas: 2, subidas: 0, personasQueAbren: 0, personasQueSuben: 0 },
        { mes: '2026-12', aperturas: 7, descargas: 0, subidas: 4, personasQueAbren: 3, personasQueSuben: 2 },
      ],
      porOrdenar: 11,
    });
    const texto = JSON.stringify(r.body);
    assert.ok(!texto.includes('@') && !texto.includes('Ana') && !texto.includes('Juan'));
    assert.equal((await ctx.get('/uso')).body.porMes.length, 6, 'meses por defecto 6');
  } finally {
    await ctx.cerrar();
  }
});

test('las rutas nuevas quedan detrás de la misma llave: 503 sin configurar, 401 sin llave o con otra', async () => {
  const { default: router } = await import('../routes/integrationRoutes.js');
  const previo = process.env.INTEGRATION_API_KEY;
  const app = express();
  app.use(express.json());
  app.use('/api/integration', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/integration`;
  const rutas = [
    ['GET', '/novedades?usuario=x'],
    ['GET', '/buscar?usuario=x&q=torax'],
    ['GET', '/material?usuario=x&tema=torax'],
    ['POST', '/cobertura'],
    ['GET', '/uso'],
  ];
  try {
    delete process.env.INTEGRATION_API_KEY;
    for (const [method, ruta] of rutas) {
      assert.equal((await fetch(base + ruta, { method })).status, 503, `${ruta} sin llave configurada`);
    }
    process.env.INTEGRATION_API_KEY = 'llave-de-prueba';
    for (const [method, ruta] of rutas) {
      assert.equal((await fetch(base + ruta, { method })).status, 401, `${ruta} sin llave`);
      const otra = await fetch(base + ruta, { method, headers: { 'x-integration-key': 'otra' } });
      assert.equal(otra.status, 401, `${ruta} con otra llave`);
    }
    // Con la llave correcta llega al controlador: usuario inválido → 400.
    const ok = await fetch(`${base}/novedades?usuario=x`, { headers: { 'x-integration-key': 'llave-de-prueba' } });
    assert.equal(ok.status, 400);
  } finally {
    await new Promise((r) => server.close(r));
    if (previo === undefined) delete process.env.INTEGRATION_API_KEY;
    else process.env.INTEGRATION_API_KEY = previo;
  }
});
