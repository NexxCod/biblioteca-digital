// Descarga de varios archivos en un .zip (POST /api/files/zip).
//
// Fija las decisiones de controllers/zipDownloadController.js: permiso por
// archivo con la misma regla que la descarga individual (uno sin permiso →
// se rechaza todo), topes de cantidad y tamaño, nombres saneados y sin
// colisiones, enlaces y omitidos en LEEME.txt, acceso anotado como "download"
// y nada de ids de Drive en lo que recibe el cliente.
//
// No usa Mongo ni Drive: el controlador se arma con dobles (buscarArchivos,
// abrirContenido, registrarAcceso) y se monta en un express efímero.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import express from 'express';
import mongoose from 'mongoose';
import {
  crearDescargaZip,
  sanearNombre,
  nombreUnico,
} from '../controllers/zipDownloadController.js';

const oid = () => new mongoose.Types.ObjectId().toString();

const GRUPO_A = oid();
const GRUPO_B = oid();
const RESIDENTE = { _id: oid(), role: 'residente', groups: [GRUPO_A] };
const OTRO = oid();

const archivo = (extra = {}) => ({
  _id: oid(),
  filename: 'documento.pdf',
  fileType: 'pdf',
  driveFileId: `DRIVE-SECRETO-${oid()}`,
  size: 10,
  uploadedBy: OTRO,
  assignedGroup: null,
  status: 'approved',
  ...extra,
});

// Lector mínimo de zip (método store, que es el que usa el controlador).
const leerZip = (buf) => {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, 'no es un zip válido (sin fin de directorio central)');
  const total = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entradas = new Map();
  for (let n = 0; n < total; n += 1) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const metodo = buf.readUInt16LE(p + 10);
    const tamano = buf.readUInt32LE(p + 20);
    const largoNombre = buf.readUInt16LE(p + 28);
    const largoExtra = buf.readUInt16LE(p + 30);
    const largoComentario = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nombre = buf.subarray(p + 46, p + 46 + largoNombre).toString('utf8');
    assert.equal(metodo, 0, 'se esperaba método store');
    const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    entradas.set(nombre, buf.subarray(ini, ini + tamano));
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return entradas;
};

const montar = async ({ usuario = RESIDENTE, archivos = [], contenidos = {}, falla = new Set(), ...opciones } = {}) => {
  const accesos = [];
  const abiertos = [];
  const handler = crearDescargaZip({
    buscarArchivos: async (ids) => archivos.filter((f) => ids.includes(String(f._id))),
    abrirContenido: async (f) => {
      abiertos.push(String(f._id));
      if (falla.has(String(f._id))) throw new Error('no está en Drive');
      return Readable.from([Buffer.from(contenidos[f._id] ?? `contenido de ${f.filename}`)]);
    },
    registrarAcceso: async (a) => { accesos.push(a); },
    ahora: () => new Date('2026-12-12T10:00:00Z'),
    log: { error() {}, warn() {} },
    ...opciones,
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (usuario) {
      req.user = usuario;
      req.userGroupIds = (usuario.groups || []).map(String);
    }
    next();
  });
  app.post('/api/files/zip', handler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}/api/files/zip`;
  return {
    accesos,
    abiertos,
    pedir: (body) => fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    cerrar: () => new Promise((r) => server.close(r)),
  };
};

test('la ruta POST /zip existe en fileRoutes, protegida por protect', async () => {
  const { default: router } = await import('../routes/fileRoutes.js');
  const { protect } = await import('../middleware/authMiddleware.js');
  const capa = router.stack.find((c) => c.route?.path === '/zip');
  assert.ok(capa, 'falta la ruta /zip');
  assert.ok(capa.route.methods.post, '/zip debe ser POST');
  assert.equal(capa.route.stack[0].handle, protect, 'protect debe ir primero');
});

test('sanearNombre: sin rutas, caracteres inválidos ni nombres reservados', () => {
  assert.equal(sanearNombre('../../etc/passwd'), '_.._etc_passwd');
  assert.equal(sanearNombre('a/b\\c:d*e?.pdf'), 'a_b_c_d_e_.pdf');
  assert.equal(sanearNombre('  .oculto.pdf  '), 'oculto.pdf');
  assert.equal(sanearNombre('CON.txt'), '_CON.txt');
  assert.equal(sanearNombre('nul'), '_nul');
  assert.equal(sanearNombre('con\u0000trol\u001f.pdf'), 'control.pdf');
  assert.equal(sanearNombre('final. . '), 'final');
  assert.equal(sanearNombre(''), 'archivo');
  assert.equal(sanearNombre(undefined), 'archivo');
  assert.equal(sanearNombre('Tórax ñandú.pdf'), 'Tórax ñandú.pdf');
  const largo = sanearNombre(`${'x'.repeat(400)}.pdf`);
  assert.equal(largo.length, 150);
  assert.ok(largo.endsWith('.pdf'));
  for (const raro of ['..', '/', '\\\\servidor\\c$', '...pdf']) {
    const n = sanearNombre(raro);
    assert.ok(!n.includes('/') && !n.includes('\\') && !n.startsWith('.'), `${raro} → ${n}`);
  }
});

test('nombreUnico: sin colisiones, sin distinguir mayúsculas', () => {
  const usados = new Set(['leeme.txt']);
  assert.equal(nombreUnico('informe.pdf', usados), 'informe.pdf');
  assert.equal(nombreUnico('Informe.PDF', usados), 'Informe (2).PDF');
  assert.equal(nombreUnico('informe.pdf', usados), 'informe (3).pdf');
  assert.equal(nombreUnico('LEEME.txt', usados), 'LEEME (2).txt');
  assert.equal(nombreUnico('sin-extension', usados), 'sin-extension');
  assert.equal(nombreUnico('sin-extension', usados), 'sin-extension (2)');
});

test('pedido vacío, ids inválidos o sin usuario → 400/401 sin leer nada', async () => {
  const ctx = await montar();
  try {
    assert.equal((await ctx.pedir({})).status, 400);
    assert.equal((await ctx.pedir({ ids: [] })).status, 400);
    assert.equal((await ctx.pedir({ ids: 'abc' })).status, 400);
    const r = await ctx.pedir({ ids: ['no-es-un-id'] });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).code, 'ZIP_INVALID_IDS');
    assert.deepEqual(ctx.abiertos, []);
  } finally {
    await ctx.cerrar();
  }
  const anon = await montar({ usuario: null });
  try {
    assert.equal((await anon.pedir({ ids: [oid()] })).status, 401);
  } finally {
    await anon.cerrar();
  }
});

test('tope de cantidad: más de maxArchivos → 413, ids repetidos cuentan una vez', async () => {
  const archivos = [archivo(), archivo(), archivo()];
  const ctx = await montar({ archivos, maxArchivos: 2 });
  try {
    const r = await ctx.pedir({ ids: archivos.map((f) => f._id) });
    assert.equal(r.status, 413);
    const cuerpo = await r.json();
    assert.equal(cuerpo.code, 'ZIP_TOO_MANY_FILES');
    assert.equal(cuerpo.maxFiles, 2);

    const repetidos = await ctx.pedir({ ids: [archivos[0]._id, archivos[0]._id, archivos[1]._id] });
    assert.equal(repetidos.status, 200);
    assert.equal(leerZip(Buffer.from(await repetidos.arrayBuffer())).size, 2);
  } finally {
    await ctx.cerrar();
  }
});

test('tope de tamaño: la suma de size guardado supera el tope → 413 sin leer Drive', async () => {
  const mb = 1024 * 1024;
  const archivos = [archivo({ size: 2 * mb }), archivo({ size: 2 * mb })];
  const ctx = await montar({ archivos, maxTotalMb: 3 });
  try {
    const r = await ctx.pedir({ ids: archivos.map((f) => f._id) });
    assert.equal(r.status, 413);
    const cuerpo = await r.json();
    assert.equal(cuerpo.code, 'ZIP_TOO_LARGE');
    assert.equal(cuerpo.maxTotalMb, 3);
    assert.deepEqual(ctx.abiertos, []);
  } finally {
    await ctx.cerrar();
  }
});

test('tope real al transmitir: si el size guardado miente, la descarga se corta y no se anota', async () => {
  const f = archivo({ size: 10 });
  const ctx = await montar({
    archivos: [f],
    maxTotalMb: 1,
    contenidos: { [f._id]: Buffer.alloc(2 * 1024 * 1024, 1) },
  });
  try {
    const r = await ctx.pedir({ ids: [f._id] });
    await assert.rejects(r.arrayBuffer());
    await new Promise((res) => setTimeout(res, 50));
    assert.deepEqual(ctx.accesos, []);
  } finally {
    await ctx.cerrar();
  }
});

test('permisos: un archivo sin permiso rechaza TODO el pedido (403) y no se anota nada', async () => {
  const visible = archivo();
  const deOtroGrupo = archivo({ assignedGroup: GRUPO_B });
  const ctx = await montar({ archivos: [visible, deOtroGrupo] });
  try {
    const r = await ctx.pedir({ ids: [visible._id, deOtroGrupo._id] });
    assert.equal(r.status, 403);
    const cuerpo = await r.json();
    assert.equal(cuerpo.code, 'ZIP_FORBIDDEN');
    assert.deepEqual(cuerpo.ids, [deOtroGrupo._id]);
    assert.deepEqual(ctx.abiertos, [], 'no debe leer ningún archivo');
    assert.deepEqual(ctx.accesos, []);
  } finally {
    await ctx.cerrar();
  }
});

test('permisos: misma regla que la descarga individual (pendiente ajeno, grupo, docente, admin)', async () => {
  const { userCanAccessFile } = await import('../controllers/fileAccessController.js');
  const pendienteAjeno = archivo({ status: 'pending' });
  const pendientePropio = archivo({ status: 'pending', uploadedBy: RESIDENTE._id });
  const deMiGrupo = archivo({ assignedGroup: GRUPO_A });
  const publico = archivo();
  const todos = [pendienteAjeno, pendientePropio, deMiGrupo, publico];

  const casos = [
    { usuario: RESIDENTE },
    { usuario: { _id: oid(), role: 'docente', groups: [GRUPO_A] } },
    { usuario: { _id: oid(), role: 'admin', groups: [] } },
    { usuario: { _id: oid(), role: 'usuario', groups: [] } },
  ];
  for (const { usuario } of casos) {
    const req = { user: usuario, userGroupIds: usuario.groups.map(String) };
    const ctx = await montar({ usuario, archivos: todos });
    try {
      for (const f of todos) {
        const r = await ctx.pedir({ ids: [f._id] });
        const esperado = userCanAccessFile(req, f) ? 200 : 403;
        assert.equal(r.status, esperado, `${usuario.role} / ${f.status} / grupo=${f.assignedGroup}`);
        await r.arrayBuffer();
      }
    } finally {
      await ctx.cerrar();
    }
  }
});

test('archivo inexistente → 404 con su id', async () => {
  const f = archivo();
  const fantasma = oid();
  const ctx = await montar({ archivos: [f] });
  try {
    const r = await ctx.pedir({ ids: [f._id, fantasma] });
    assert.equal(r.status, 404);
    const cuerpo = await r.json();
    assert.equal(cuerpo.code, 'ZIP_NOT_FOUND');
    assert.deepEqual(cuerpo.ids, [fantasma]);
  } finally {
    await ctx.cerrar();
  }
});

test('zip correcto: nombres saneados y únicos, enlaces y omitidos en LEEME.txt, acceso anotado', async () => {
  const a = archivo({ filename: 'informe.pdf' });
  const b = archivo({ filename: 'INFORME.pdf', assignedGroup: GRUPO_A });
  const c = archivo({ filename: '../raro:nombre.pdf' });
  const roto = archivo({ filename: 'borrado en drive.pdf' });
  const enlace = archivo({
    filename: 'Video de anatomía',
    fileType: 'video_link',
    driveFileId: undefined,
    size: undefined,
    secureUrl: 'https://www.youtube.com/watch?v=abc',
  });
  const ctx = await montar({
    archivos: [a, b, c, roto, enlace],
    contenidos: { [a._id]: 'AAA', [b._id]: 'BBB', [c._id]: 'CCC' },
    falla: new Set([roto._id]),
  });
  try {
    const r = await ctx.pedir({ ids: [a._id, b._id, c._id, roto._id, enlace._id] });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'application/zip');
    assert.match(r.headers.get('content-disposition'), /^attachment; filename="biblioteca-2026-12-12\.zip"$/);
    assert.equal(r.headers.get('cache-control'), 'no-store');

    const bytes = Buffer.from(await r.arrayBuffer());
    const zip = leerZip(bytes);
    assert.deepEqual([...zip.keys()], ['informe.pdf', 'INFORME (2).pdf', '_raro_nombre.pdf', 'LEEME.txt']);
    assert.equal(zip.get('informe.pdf').toString(), 'AAA');
    assert.equal(zip.get('INFORME (2).pdf').toString(), 'BBB');

    const leeme = zip.get('LEEME.txt').toString('utf8');
    assert.match(leeme, /Video de anatomía: https:\/\/www\.youtube\.com\/watch\?v=abc/);
    assert.match(leeme, /No incluidos[^\n]*\r\n- borrado en drive\.pdf/);

    for (const f of [a, b, c, roto]) {
      assert.ok(!bytes.includes(Buffer.from(f.driveFileId)), 'un id de Drive llegó al cliente');
    }

    assert.deepEqual(
      ctx.accesos.map((x) => [String(x.fileId), x.action, x.userId]),
      [a, b, c].map((f) => [f._id, 'download', RESIDENTE._id]),
      'se anotan solo los archivos incluidos, como "download"'
    );
  } finally {
    await ctx.cerrar();
  }
});

test('sin enlaces ni omitidos no hay LEEME.txt', async () => {
  const f = archivo({ filename: 'guía.pdf' });
  const ctx = await montar({ archivos: [f] });
  try {
    const r = await ctx.pedir({ ids: [f._id] });
    assert.deepEqual([...leerZip(Buffer.from(await r.arrayBuffer())).keys()], ['guía.pdf']);
  } finally {
    await ctx.cerrar();
  }
});

test('si el cliente corta a mitad, la descarga termina (no queda colgada esperando la entrada)', async () => {
  // Revisión independiente (main..f4f48b6), hallazgo 6: al cortar, destroy()
  // cerraba la fuente sin error; la promesa que esperaba 'entry' o 'error'
  // no se cumplía nunca y la petición quedaba colgada en memoria.
  const { PassThrough } = await import('node:stream');
  const f1 = archivo({ filename: 'grande.pdf' });
  const f2 = archivo({ filename: 'otro.pdf' });
  const fuentes = [];
  const accesos = [];
  const handler = crearDescargaZip({
    buscarArchivos: async () => [f1, f2],
    abrirContenido: async () => {
      // Manda un trozo y nunca termina (como Drive con el cliente ya ido).
      const p = new PassThrough();
      p.write(Buffer.alloc(64 * 1024, 1));
      fuentes.push(p);
      return p;
    },
    registrarAcceso: async (a) => { accesos.push(a); },
    log: { error() {}, warn() {} },
  });
  let terminar;
  const terminado = new Promise((r) => { terminar = r; });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = RESIDENTE; req.userGroupIds = RESIDENTE.groups.map(String); next(); });
  app.post('/zip', async (req, res) => {
    await handler(req, res);
    terminar('listo');
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  try {
    const control = new AbortController();
    const r = await fetch(`http://127.0.0.1:${server.address().port}/zip`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ids: [String(f1._id), String(f2._id)] }),
      signal: control.signal,
    });
    const lector = r.body.getReader();
    await lector.read(); // llegó algo del .zip
    control.abort();
    const resultado = await Promise.race([
      terminado,
      new Promise((r2) => setTimeout(() => r2('colgada'), 3000)),
    ]);
    assert.equal(resultado, 'listo', 'el manejador debe terminar tras el corte');
    assert.equal(fuentes.length, 1, 'no se abre el siguiente archivo tras el corte');
    assert.ok(fuentes[0].destroyed, 'la fuente se cierra');
    assert.deepEqual(accesos, [], 'una descarga cortada no se anota');
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
});
