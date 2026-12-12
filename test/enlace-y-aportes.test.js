// Enlace directo, clasificación en la subida y reconocimiento (contrato de
// adopción, secciones 1, 3 y 5).
//
// Fija: GET /api/files/:id con la MISMA regla que la descarga individual
// (otro grupo → 403, nunca el archivo); la validación de estante/tipo/tema;
// que la subida de la integración rechaza un estante inválido ANTES de tocar
// Drive y sin cambiar su respuesta; el aviso mensual (solo si N > 0, sin
// correo, sin repetirse, respetando «avisos en la app» apagados) y «Mis
// aportes» (solo números de la propia cuenta).

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { crearVerArchivo } from '../controllers/fileDetailController.js';
import { userCanAccessFile } from '../controllers/fileAccessController.js';
import {
  validarClasificacion,
  aplicarClasificacionManual,
  camposDeCreacion,
  catalogoClasificacion,
  regexSinTildes,
} from '../utils/clasificacion.js';
import {
  ejecutarReconocimientoMensual,
  misAportes,
  periodoMensual,
} from '../utils/reconocimiento.js';
import { crearMisAportes } from '../controllers/aportesController.js';

const oid = () => new mongoose.Types.ObjectId();
const GRUPO_A = oid();
const GRUPO_B = oid();
const RESIDENTE = { _id: oid(), role: 'residente', groups: [GRUPO_A] };

// --- Enlace directo ---

const montarVer = async (usuario, archivos) => {
  const handler = crearVerArchivo({
    buscarArchivo: async (id) => archivos.find((f) => String(f._id) === id) || null,
    rutaDeCarpeta: async () => [{ _id: 'c1', name: 'Neuro' }],
    log: { error() {} },
  });
  const app = express();
  app.use((req, _res, next) => {
    req.user = usuario;
    req.userGroupIds = usuario.groups.map(String);
    next();
  });
  app.get('/api/files/:id', handler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/files/`;
  return {
    ver: async (id) => {
      const r = await fetch(base + id);
      return { status: r.status, body: await r.json() };
    },
    cerrar: () => new Promise((r) => server.close(r)),
  };
};

test('GET /api/files/:id: 400 id inválido, 404 inexistente, 403 de otro grupo, 200 con la ruta de carpetas', async () => {
  const publico = { _id: oid(), filename: 'a.pdf', uploadedBy: oid(), assignedGroup: null, status: 'approved', folder: { _id: 'c1', name: 'Neuro' }, estante: 'neuro' };
  const otroGrupo = { _id: oid(), filename: 'b.pdf', uploadedBy: oid(), assignedGroup: { _id: GRUPO_B, name: 'B' }, status: 'approved', folder: 'c1' };
  const pendiente = { _id: oid(), filename: 'c.pdf', uploadedBy: oid(), assignedGroup: null, status: 'pending', folder: 'c1' };
  const ctx = await montarVer(RESIDENTE, [publico, otroGrupo, pendiente]);
  try {
    assert.equal((await ctx.ver('no-es-id')).status, 400);
    assert.equal((await ctx.ver(String(oid()))).status, 404);
    const prohibido = await ctx.ver(String(otroGrupo._id));
    assert.equal(prohibido.status, 403);
    assert.equal(prohibido.body.filename, undefined, 'no debe filtrar el archivo');
    assert.equal((await ctx.ver(String(pendiente._id))).status, 403);
    const ok = await ctx.ver(String(publico._id));
    assert.equal(ok.status, 200);
    assert.equal(ok.body.estante, 'neuro');
    assert.deepEqual(ok.body.folderPath, [{ _id: 'c1', name: 'Neuro' }]);
  } finally {
    await ctx.cerrar();
  }
});

test('GET /api/files/:id decide igual que la descarga individual para cada rol', async () => {
  const archivos = [
    { _id: oid(), uploadedBy: oid(), assignedGroup: null, status: 'approved' },
    { _id: oid(), uploadedBy: oid(), assignedGroup: GRUPO_A, status: 'approved' },
    { _id: oid(), uploadedBy: oid(), assignedGroup: GRUPO_B, status: 'approved' },
    { _id: oid(), uploadedBy: oid(), assignedGroup: null, status: 'rejected' },
  ];
  for (const usuario of [
    RESIDENTE,
    { _id: oid(), role: 'docente', groups: [GRUPO_A] },
    { _id: oid(), role: 'admin', groups: [] },
    { _id: oid(), role: 'usuario', groups: [] },
  ]) {
    const ctx = await montarVer(usuario, archivos);
    try {
      for (const f of archivos) {
        const esperado = userCanAccessFile({ user: usuario, userGroupIds: usuario.groups.map(String) }, f) ? 200 : 403;
        assert.equal((await ctx.ver(String(f._id))).status, esperado, `${usuario.role} / ${f.assignedGroup} / ${f.status}`);
      }
    } finally {
      await ctx.cerrar();
    }
  }
});

test('rutas: GET /api/files/:id y /clasificacion con sesión; /api/users/me/aportes con sesión', async () => {
  const { protect } = await import('../middleware/authMiddleware.js');
  const { default: files } = await import('../routes/fileRoutes.js');
  const { default: users } = await import('../routes/userRoutes.js');
  const busca = (router, metodo, ruta) =>
    router.stack.find((c) => c.route?.path === ruta && c.route.methods[metodo]);
  for (const [router, metodo, ruta] of [[files, 'get', '/:id'], [files, 'get', '/clasificacion'], [users, 'get', '/me/aportes']]) {
    const capa = busca(router, metodo, ruta);
    assert.ok(capa, `falta ${metodo} ${ruta}`);
    assert.equal(capa.route.stack[0].handle, protect, `${ruta}: protect primero`);
  }
  // /clasificacion debe quedar ANTES de /:id (si no, "clasificacion" se leería como id).
  const orden = files.stack.filter((c) => c.route?.methods.get).map((c) => c.route.path);
  assert.ok(orden.indexOf('/clasificacion') < orden.indexOf('/:id'));
  assert.ok(orden.indexOf('/recent-uploads') < orden.indexOf('/:id'));
});

// --- Clasificación ---

test('validarClasificacion: valores de la lista, tema ≤ 120, limpiar solo en la edición', () => {
  assert.deepEqual(validarClasificacion({ estante: 'neuro', tipoMaterial: 'guia', tema: '  Absceso   cerebral ' }).cambios,
    { estante: 'neuro', tipoMaterial: 'guia', tema: 'Absceso cerebral' });
  assert.match(validarClasificacion({ estante: 'pulmon' }).error, /estante inválido/);
  assert.match(validarClasificacion({ tipoMaterial: 'libro' }).error, /tipoMaterial inválido/);
  assert.match(validarClasificacion({ tema: 'x'.repeat(121) }).error, /120/);
  assert.deepEqual(validarClasificacion({ estante: '', tema: '' }).cambios, {});
  assert.deepEqual(validarClasificacion({ estante: '', tema: null }, { permitirLimpiar: true }).cambios, { estante: null, tema: null });
  assert.deepEqual(validarClasificacion({}).cambios, {});

  const doc = { estante: 'neuro', clasificacionOrigen: 'propuesta' };
  aplicarClasificacionManual(doc, { estante: 'torax' });
  assert.equal(doc.estante, 'torax');
  assert.equal(doc.clasificacionOrigen, 'persona', 'una edición manual deja constancia');

  assert.equal(camposDeCreacion({ estante: 'mama' }).clasificacionOrigen, 'persona');
  assert.deepEqual(camposDeCreacion({}), {});

  const cat = catalogoClasificacion();
  assert.deepEqual(cat.estantes.map((e) => e.clave), ['neuro', 'torax', 'abdomen', 'msk', 'mama', 'vascular', 'cuello', 'otro']);
  assert.deepEqual(cat.tiposMaterial.map((e) => e.clave), ['clase', 'paper', 'protocolo', 'guia', 'caso', 'video', 'otro']);
  assert.equal(cat.estantes.find((e) => e.clave === 'abdomen').rotulo, 'Abdomen y pelvis');

  assert.ok(regexSinTildes('torax').test('TÓRAX'));
  assert.ok(regexSinTildes('Tórax').test('torax'));
  assert.ok(regexSinTildes('a.b').test('a.b') && !regexSinTildes('a.b').test('axb'), 'escapa los metacaracteres');
});

test('la subida de la integración rechaza un estante inválido antes de tocar Drive (400)', async () => {
  const { uploadIntegrationFile } = await import('../controllers/integrationController.js');
  let estado = null;
  let cuerpo = null;
  const res = {
    status(s) { estado = s; return this; },
    json(b) { cuerpo = b; return this; },
  };
  await uploadIntegrationFile(
    { file: { path: '/no/existe/archivo.tmp', originalname: 'a.pdf' }, body: { folderPath: 'Seminarios/Neuro', email: 'x@y.cl', estante: 'pulmon' } },
    res
  );
  assert.equal(estado, 400);
  assert.match(cuerpo.message, /estante inválido/);
});

// --- Reconocimiento ---

test('periodoMensual: el mes anterior por defecto, o el pedido', () => {
  const p = periodoMensual(undefined, new Date('2026-12-03T10:00:00Z'));
  assert.equal(p.clave, '2026-11');
  assert.equal(p.desde.toISOString(), '2026-11-01T00:00:00.000Z');
  assert.equal(p.hasta.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(periodoMensual(undefined, new Date('2026-01-02T00:00:00Z')).clave, '2025-12');
  assert.equal(periodoMensual('2026-03').nombre, 'marzo de 2026');
  assert.throws(() => periodoMensual('2026-13'));
});

test('aviso mensual: solo si N > 0, dentro de la app, sin repetirse y respetando avisos apagados', async () => {
  const conAperturas = oid();
  const silenciado = oid();
  const sinAperturas = oid();
  const avisos = [];
  const repo = {
    aperturasPorAutor: async () => [
      { autor: conAperturas, n: 12 },
      { autor: silenciado, n: 3 },
      { autor: sinAperturas, n: 0 },
    ],
    preferencias: async () => [
      { _id: conAperturas, notificationPreferences: { inApp: true } },
      { _id: silenciado, notificationPreferences: { inApp: false } },
      { _id: sinAperturas },
    ],
    yaAvisado: async (user, clave) => avisos.some((a) => String(a.user) === String(user) && a.clave === clave),
    crearAviso: async (doc) => avisos.push(doc),
  };
  const ahora = new Date('2026-12-01T10:00:00Z');
  const r1 = await ejecutarReconocimientoMensual({ repo, ahora });
  assert.deepEqual(r1, { mes: '2026-11', autores: 2, avisados: 1, yaAvisados: 0, silenciados: 1, errores: 0 });
  assert.equal(avisos.length, 1);
  assert.equal(String(avisos[0].user), String(conAperturas));
  assert.equal(avisos[0].type, 'monthly_recognition');
  assert.equal(avisos[0].clave, 'reconocimiento:2026-11');
  assert.equal(avisos[0].title, 'Tus archivos se abrieron 12 veces el mes pasado');
  assert.match(avisos[0].body, /noviembre de 2026/);

  // Corre de nuevo (reinicio): no repite.
  const r2 = await ejecutarReconocimientoMensual({ repo, ahora });
  assert.equal(r2.avisados, 0);
  assert.equal(r2.yaAvisados, 1);
  assert.equal(avisos.length, 1);

  // Nadie con aperturas: no se crea nada.
  const vacio = await ejecutarReconocimientoMensual({
    repo: { ...repo, aperturasPorAutor: async () => [] },
    ahora,
  });
  assert.equal(vacio.avisados, 0);

  // El reconocimiento no manda correos: el módulo ni siquiera importa el envío.
  const { readFile } = await import('node:fs/promises');
  const fuente = await readFile(new URL('../utils/reconocimiento.js', import.meta.url), 'utf8');
  assert.ok(!/emailService|sendEmail|resend/i.test(fuente));
});

test('el planificador corre el reconocimiento en los primeros 7 días, una vez por mes (si terminó bien)', async () => {
  // Revisión independiente (main..f4f48b6), hallazgo 4: el mes se marcaba
  // como hecho ANTES de correr; si fallaba, no se reintentaba ese mes.
  const { shouldRunRecognitionNow, runMonthlyRecognitionOnce } = await import('../utils/cronWorker.js');
  const silencio = { log() {}, error() {} };
  const bien = async () => ({ mes: 'x', avisados: 1, yaAvisados: 0, errores: 0 });
  assert.equal(shouldRunRecognitionNow(new Date('2026-12-15T10:00:00Z')), false);

  const enero = new Date('2027-01-01T01:00:00Z');
  assert.equal(shouldRunRecognitionNow(enero), true);
  // Falla (lanza o termina con errores): el mes NO queda marcado.
  await runMonthlyRecognitionOnce({ ahora: enero, ejecutar: async () => { throw new Error('sin base'); }, log: silencio });
  assert.equal(shouldRunRecognitionNow(new Date('2027-01-01T02:00:00Z')), true, 'se reintenta tras un fallo');
  await runMonthlyRecognitionOnce({ ahora: enero, ejecutar: async () => ({ mes: 'x', avisados: 0, yaAvisados: 0, errores: 2 }), log: silencio });
  assert.equal(shouldRunRecognitionNow(new Date('2027-01-01T03:00:00Z')), true, 'con errores también se reintenta');

  // Mientras corre, otra vuelta no empieza.
  let soltar;
  const enCurso = runMonthlyRecognitionOnce({ ahora: enero, ejecutar: () => new Promise((r) => { soltar = r; }), log: silencio });
  assert.equal(shouldRunRecognitionNow(new Date('2027-01-01T04:00:00Z')), false, 'ya está corriendo');
  assert.equal(await runMonthlyRecognitionOnce({ ahora: enero, ejecutar: bien, log: silencio }), null);
  soltar({ mes: 'x', avisados: 1, yaAvisados: 0, errores: 0 });
  await enCurso;

  // Terminó bien: una vez por mes.
  assert.equal(shouldRunRecognitionNow(new Date('2027-01-02T02:00:00Z')), false, 'una vez por mes');
  assert.equal(shouldRunRecognitionNow(new Date('2027-02-03T02:00:00Z')), true);
});

test('aviso mensual: dos instancias a la vez no lo duplican (índice único y E11000 = ya avisado)', async () => {
  // Revisión independiente (main..f4f48b6), hallazgo 4: comprobar-luego-crear
  // sin índice único duplicaba el aviso si dos instancias corrían a la vez.
  const { default: Notification } = await import('../models/Notification.js');
  const indice = Notification.schema.indexes().find(([campos]) => campos.user === 1 && campos.type === 1 && campos.clave === 1);
  assert.ok(indice, 'falta el índice {user, type, clave}');
  assert.equal(indice[1].unique, true);
  assert.deepEqual(indice[1].partialFilterExpression, { clave: { $type: 'string' } });

  const autor = oid();
  const creados = [];
  const repo = {
    aperturasPorAutor: async () => [{ autor, n: 5 }],
    preferencias: async () => [{ _id: autor }],
    yaAvisado: async () => false, // las dos instancias consultan antes de que la otra cree
    crearAviso: async (doc) => {
      if (creados.some((d) => String(d.user) === String(doc.user) && d.clave === doc.clave)) {
        throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
      }
      creados.push(doc);
    },
  };
  const ahora = new Date('2026-12-01T10:00:00Z');
  const [a, b] = await Promise.all([
    ejecutarReconocimientoMensual({ repo, ahora, log: { error() {} } }),
    ejecutarReconocimientoMensual({ repo, ahora, log: { error() {} } }),
  ]);
  assert.equal(creados.length, 1, 'un solo aviso');
  assert.equal(a.avisados + b.avisados, 1);
  assert.equal(a.yaAvisados + b.yaAvisados, 1);
  assert.equal(a.errores + b.errores, 0, 'el choque no es un error');
});

test('Mis aportes: solo números de la cuenta de la sesión', async () => {
  const yo = oid();
  const pedidos = [];
  const repo = {
    contarSubidos: async (id) => { pedidos.push(String(id)); return 4; },
    idsDeArchivosDe: async () => [oid(), oid()],
    accesosAjenos: async ({ desde }) =>
      desde ? [{ _id: 'apertura', n: 2 }] : [{ _id: 'apertura', n: 9 }, { _id: 'descarga', n: 3 }],
  };
  assert.deepEqual(await misAportes({ userId: yo, repo, ahora: new Date('2026-12-12T00:00:00Z') }), {
    archivosSubidos: 4,
    aperturas: 9,
    descargas: 3,
    aperturasEsteMes: 2,
  });
  assert.deepEqual(pedidos, [String(yo)]);

  // El controlador usa req.user, nunca un id de la URL o la query.
  let pedido = null;
  const handler = crearMisAportes({ calcular: async ({ userId }) => { pedido = userId; return { archivosSubidos: 0 }; } });
  const res = { status() { return this; }, json() { return this; } };
  await handler({ user: { _id: yo }, query: { usuario: String(oid()) }, params: { id: String(oid()) } }, res);
  assert.equal(String(pedido), String(yo));
});
