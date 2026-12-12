// Panel «Orden» y migración en seco (contrato de adopción, secciones 1 y 4).
//
// Fija: el sugeridor (casos claros, ambiguos y su motivo), que una propuesta
// nunca pisa un estante/tipo ya puesto (lo manual manda), que sin
// { confirmar: true } nada se escribe, el alcance del docente, duplicados,
// carpetas por simplificar (archivar solo vacías, subir contenido con vista
// previa y sin borrar) y que la migración es en seco por defecto.
//
// Sin Mongo: controlador y migración se arman con repos de dobles.

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { sugerirClasificacion } from '../utils/sugeridorClasificacion.js';
import {
  construirMapaCarpetas,
  detectarDuplicados,
  carpetasPorSimplificar,
  planClasificar,
  ejecutarPlan,
  sinDescripcionNiTema,
} from '../utils/orden.js';
import { crearOrden } from '../controllers/ordenController.js';
import { correrMigracion, leerArgumentos } from '../scripts/proponer-clasificacion.js';

const oid = () => new mongoose.Types.ObjectId();

// --- Sugeridor ---

test('sugeridor: casos claros, cada uno con su motivo', () => {
  const s1 = sugerirClasificacion({ filename: 'Clase ACV.pdf', fileType: 'pdf', carpetas: ['Neurorradiología'] });
  assert.equal(s1.estante.valor, 'neuro');
  assert.equal(s1.estante.fuente, 'carpeta');
  assert.match(s1.estante.motivo, /carpeta «Neurorradiología» sugiere Neuro/);
  assert.equal(s1.tipoMaterial.valor, 'clase');
  assert.match(s1.tipoMaterial.motivo, /nombre del archivo sugiere Clase/);

  const s2 = sugerirClasificacion({ filename: 'grabación.mp4', fileType: 'video', carpetas: ['Tórax'] });
  assert.equal(s2.tipoMaterial.valor, 'video');
  assert.equal(s2.tipoMaterial.motivo, 'La extensión .mp4 sugiere Video.');
  assert.equal(s2.estante.valor, 'torax');

  const s3 = sugerirClasificacion({ filename: 'Protocolo RM rodilla.pdf', fileType: 'pdf', carpetas: [] });
  assert.equal(s3.estante.valor, 'msk');
  assert.equal(s3.estante.fuente, 'nombre');
  assert.equal(s3.tipoMaterial.valor, 'protocolo');

  const s4 = sugerirClasificacion({ filename: 'Charla.pptx', fileType: 'pptx', carpetas: ['Mamografía'] });
  assert.equal(s4.estante.valor, 'mama');
  assert.equal(s4.tipoMaterial.valor, 'clase');

  const s5 = sugerirClasificacion({ filename: 'Resumen.pptx', fileType: 'pptx', carpetas: [] });
  assert.equal(s5.tipoMaterial.valor, 'clase');
  assert.match(s5.tipoMaterial.motivo, /extensión \.pptx \(presentación\)/);

  const s6 = sugerirClasificacion({ filename: 'Ecografía', fileType: 'video_link', carpetas: [] });
  assert.equal(s6.tipoMaterial.valor, 'video');
  assert.equal(s6.tipoMaterial.motivo, 'Es un enlace de video.');

  // La carpeta más cercana manda sobre la madre.
  const s7 = sugerirClasificacion({ filename: 'x.pdf', fileType: 'pdf', carpetas: ['Neurorradiología', 'Cabeza y cuello'] });
  assert.equal(s7.estante.valor, 'cuello');
});

test('sugeridor: sin pista clara no sugiere; una fuente ambigua no decide', () => {
  const nada = sugerirClasificacion({ filename: 'documento final.pdf', fileType: 'pdf', carpetas: ['Varios'] });
  assert.equal(nada.estante, null);
  assert.equal(nada.tipoMaterial, null);

  // «AngioTC cerebral» apunta a vascular y a neuro: no decide por el nombre…
  const ambigua = sugerirClasificacion({ filename: 'AngioTC cerebral.pdf', fileType: 'pdf', carpetas: [] });
  assert.equal(ambigua.estante, null);
  // …pero si la carpeta es clara, decide la carpeta.
  const conCarpeta = sugerirClasificacion({ filename: 'AngioTC cerebral.pdf', fileType: 'pdf', carpetas: ['Neuro'] });
  assert.equal(conCarpeta.estante.valor, 'neuro');

  // Palabra completa: «piel» no es «pie», «tepido» no es «TEP».
  assert.equal(sugerirClasificacion({ filename: 'tepido.pdf', carpetas: [] }).estante, null);
});

// --- Plan: lo manual manda ---

test('planClasificar nunca pisa un estante o tipo ya puesto; ejecutarPlan re-verifica en la base', async () => {
  const puesto = { _id: oid(), filename: 'a.pdf', estante: 'neuro', tipoMaterial: undefined };
  const vacio = { _id: oid(), filename: 'b.pdf' };
  const completo = { _id: oid(), filename: 'c.pdf', estante: 'mama', tipoMaterial: 'paper' };
  const porId = new Map([puesto, vacio, completo].map((f) => [String(f._id), f]));
  const plan = planClasificar([
    { id: String(puesto._id), estante: 'torax', tipoMaterial: 'clase' },
    { id: String(vacio._id), estante: 'abdomen' },
    { id: String(completo._id), estante: 'torax', tipoMaterial: 'clase' },
    { id: String(oid()), estante: 'torax' },
  ], porId);

  assert.deepEqual(plan.aplicar.map((a) => [a.id, a.set]), [
    [String(puesto._id), { tipoMaterial: 'clase' }],
    [String(vacio._id), { estante: 'abdomen' }],
  ]);
  assert.deepEqual(plan.aplicar[0].noSeTocan, ['estante']);
  assert.deepEqual(plan.omitidos.map((o) => o.motivo), ['ya_clasificado', 'no_existe']);

  // Entre la vista previa y la confirmación alguien puso el estante a mano:
  // fijarSiVacio (condición en la base) no lo pisa.
  const base = new Map([[String(vacio._id), { estante: 'mama' }], [String(puesto._id), { estante: 'neuro' }]]);
  const escritos = [];
  const hecho = await ejecutarPlan(plan, {
    fijarSiVacio: async (id, campo, valor) => {
      if (base.get(id)?.[campo]) return false;
      escritos.push([id, campo, valor]);
      return true;
    },
  });
  assert.deepEqual(escritos, [[String(puesto._id), 'tipoMaterial', 'clase']]);
  assert.equal(hecho.archivos, 1);
});

test('duplicados: mismo nombre normalizado y tamaño, o mismo enlace', () => {
  const mapa = construirMapaCarpetas([{ _id: 'f1', name: 'Neuro', parentFolder: null }]);
  const a = { _id: oid(), filename: 'Clase TÓRAX.pdf', size: 100, folder: 'f1', fileType: 'pdf' };
  const b = { _id: oid(), filename: 'clase torax.pdf', size: 100, folder: 'f1', fileType: 'pdf' };
  const c = { _id: oid(), filename: 'clase torax.pdf', size: 999, folder: 'f1', fileType: 'pdf' };
  const l1 = { _id: oid(), filename: 'Video 1', fileType: 'video_link', secureUrl: 'https://youtu.be/abc/' };
  const l2 = { _id: oid(), filename: 'Otro nombre', fileType: 'video_link', secureUrl: 'https://youtu.be/abc' };
  const grupos = detectarDuplicados([a, b, c, l1, l2], mapa);
  assert.equal(grupos.length, 2);
  assert.deepEqual(grupos[0].archivos.map((f) => f.id).sort(), [a, b].map((f) => String(f._id)).sort());
  assert.equal(grupos[0].motivo, 'Mismo nombre y mismo tamaño.');
  assert.equal(grupos[1].motivo, 'Mismo enlace.');
  assert.ok(!JSON.stringify(grupos).includes('uploadedBy'));
});

test('carpetas por simplificar: vacías, con un solo archivo y a más de 3 niveles', () => {
  const carpetas = [
    { _id: 'r', name: 'Raíz', parentFolder: null },
    { _id: 'v', name: 'Vacía', parentFolder: 'r' },
    { _id: 'u', name: 'Uno', parentFolder: 'r' },
    { _id: 'n2', name: 'N2', parentFolder: 'r' },
    { _id: 'n3', name: 'N3', parentFolder: 'n2' },
    { _id: 'n4', name: 'N4', parentFolder: 'n3' },
    { _id: 'arch', name: 'Archivada', parentFolder: 'r', archivedAt: new Date() },
    { _id: 'sola', name: 'Raíz con uno', parentFolder: null },
  ];
  const conteo = new Map([['r', 5], ['u', 1], ['n2', 2], ['n3', 2], ['n4', 3], ['sola', 1]]);
  const props = carpetasPorSimplificar(construirMapaCarpetas(carpetas), conteo);
  const por = Object.fromEntries(props.map((p) => [p.carpeta.nombre, p]));
  assert.equal(por['Vacía'].accion, 'archivar');
  assert.deepEqual(por['Vacía'].vistaPrevia, { archivos: 0, subcarpetas: 0 });
  assert.equal(por['Uno'].accion, 'subir_contenido');
  assert.equal(por['N4'].accion, 'subir_contenido');
  assert.equal(por['N4'].profundidad, 4);
  assert.equal(por['N4'].carpeta.ruta, 'Raíz / N2 / N3 / N4');
  assert.equal(por['Raíz con uno'].accion, null, 'en la raíz no hay a dónde subir');
  assert.equal(por['Archivada'], undefined);
  assert.equal(por['N3'], undefined);
  assert.equal(por['Raíz'], undefined);
});

test('sin descripción ni tema', () => {
  const lista = sinDescripcionNiTema([
    { _id: oid(), filename: 'a', description: '  ' },
    { _id: oid(), filename: 'b', description: 'algo' },
    { _id: oid(), filename: 'c', tema: 'Absceso' },
  ]);
  assert.deepEqual(lista.map((f) => f.titulo), ['a']);
});

// --- Controlador ---

const ADMIN = { _id: oid(), role: 'admin', groups: [] };
const GRUPO = oid();
const DOCENTE = { _id: oid(), role: 'docente', groups: [GRUPO] };

const montarOrden = async ({ usuario = ADMIN, carpetas = [], archivos = [], conteo = new Map(), fallaMoverCarpeta = null } = {}) => {
  const escrituras = [];
  const auditoria = [];
  const repo = {
    listarCarpetas: async () => carpetas,
    listarArchivos: async () => archivos,
    archivosPorIds: async (ids) => archivos.filter((f) => ids.includes(String(f._id))),
    conteoPorCarpeta: async () => conteo,
    contarArchivosEn: async (id) => conteo.get(String(id)) || 0,
    fijarSiVacio: async (id, campo, valor) => {
      const f = archivos.find((x) => String(x._id) === id);
      if (f[campo]) return false;
      f[campo] = valor;
      escrituras.push(['clasificar', id, campo, valor]);
      return true;
    },
    marcarOrigen: async (id) => escrituras.push(['origen', id]),
    archivarCarpeta: async (id) => { escrituras.push(['archivar', id]); return true; },
    desarchivarCarpeta: async (id) => { escrituras.push(['desarchivar', id]); return true; },
    idsDeArchivosEn: async (id) => archivos.filter((f) => String(f.folder) === String(id)).map((f) => f._id),
    moverArchivos: async (ids, desde, hacia) => { escrituras.push(['moverArchivos', desde, hacia, ids.length]); return ids.length; },
    moverCarpeta: async (id, padre) => {
      if (fallaMoverCarpeta === id) throw new Error('se cayó la base');
      escrituras.push(['moverCarpeta', id, padre]);
    },
    auditar: async (e) => auditoria.push({ ...e, req: undefined }),
  };
  const orden = crearOrden({ repo, log: { error() {} } });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = usuario;
    req.userGroupIds = usuario.groups.map(String);
    next();
  });
  app.get('/sugerencias', orden.sugerencias);
  app.get('/duplicados', orden.duplicados);
  app.get('/carpetas', orden.carpetas);
  app.post('/clasificar', orden.clasificar);
  app.post('/carpetas/:id/archivar', orden.archivar);
  app.post('/carpetas/:id/subir-contenido', orden.subirContenido);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const pedir = async (method, ruta, body) => {
    const r = await fetch(base + ruta, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, body: await r.json() };
  };
  return { escrituras, auditoria, pedir, cerrar: () => new Promise((r) => server.close(r)) };
};

test('clasificar: sin confirmar es vista previa (no escribe); al confirmar solo llena lo vacío y audita', async () => {
  const neuro = { _id: oid(), name: 'Neurorradiología', parentFolder: null, createdBy: ADMIN._id };
  const sinNada = { _id: oid(), filename: 'Clase ictus.pdf', fileType: 'pdf', folder: neuro._id };
  const manual = { _id: oid(), filename: 'Clase hígado.pdf', fileType: 'pdf', folder: neuro._id, estante: 'abdomen', clasificacionOrigen: 'persona' };
  const ctx = await montarOrden({ carpetas: [neuro], archivos: [sinNada, manual] });
  try {
    const s = await ctx.pedir('GET', '/sugerencias');
    assert.equal(s.status, 200);
    const sug = Object.fromEntries(s.body.archivos.map((a) => [a.titulo, a]));
    assert.equal(sug['Clase ictus.pdf'].sugerencia.estante.valor, 'neuro');
    assert.deepEqual(sug['Clase hígado.pdf'].falta, ['tipoMaterial'], 'solo se sugiere lo que falta');
    assert.equal(sug['Clase hígado.pdf'].sugerencia.estante, undefined);

    const cambios = [
      { id: String(sinNada._id), estante: 'neuro', tipoMaterial: 'clase' },
      { id: String(manual._id), estante: 'neuro', tipoMaterial: 'clase' },
    ];
    const previa = await ctx.pedir('POST', '/clasificar', { cambios });
    assert.equal(previa.body.vistaPrevia, true);
    assert.equal(previa.body.cambiarian, 2);
    assert.deepEqual(previa.body.porCampo, { estante: 1, tipoMaterial: 2 });
    assert.deepEqual(ctx.escrituras, [], 'la vista previa no escribe');

    const hecho = await ctx.pedir('POST', '/clasificar', { cambios, confirmar: true });
    assert.equal(hecho.body.vistaPrevia, false);
    assert.deepEqual(hecho.body.aplicados, { archivos: 2, campos: 3 });
    assert.equal(manual.estante, 'abdomen', 'lo manual manda');
    assert.equal(manual.tipoMaterial, 'clase');
    assert.equal(sinNada.estante, 'neuro');
    assert.equal(ctx.auditoria.length, 1);
    assert.equal(ctx.auditoria[0].action, 'classify_files');

    assert.equal((await ctx.pedir('POST', '/clasificar', { cambios: [{ id: 'x', estante: 'pulmon' }] })).status, 400);
    assert.equal((await ctx.pedir('POST', '/clasificar', { cambios: Array(201).fill({ id: 'x' }) })).status, 400);
  } finally {
    await ctx.cerrar();
  }
});

test('alcance del docente: solo lo suyo o de carpetas donde escribe; carpetas ajenas → 403', async () => {
  const suya = { _id: oid(), name: 'Mis clases', parentFolder: null, createdBy: DOCENTE._id };
  const ajena = { _id: oid(), name: 'Neuro de otro', parentFolder: null, createdBy: oid() };
  const enSuya = { _id: oid(), filename: 'Clase neuro.pdf', folder: suya._id, uploadedBy: oid(), assignedGroup: GRUPO };
  const enAjena = { _id: oid(), filename: 'Clase neuro 2.pdf', folder: ajena._id, uploadedBy: oid() };
  const ctx = await montarOrden({ usuario: DOCENTE, carpetas: [suya, ajena], archivos: [enSuya, enAjena] });
  try {
    const s = await ctx.pedir('GET', '/sugerencias');
    assert.deepEqual(s.body.archivos.map((a) => a.id), [String(enSuya._id)]);

    const c = await ctx.pedir('POST', '/clasificar', {
      cambios: [{ id: String(enAjena._id), estante: 'neuro' }],
      confirmar: true,
    });
    assert.deepEqual(c.body.omitidos, [{ id: String(enAjena._id), motivo: 'sin_permiso' }]);
    assert.deepEqual(ctx.escrituras, []);

    assert.equal((await ctx.pedir('POST', `/carpetas/${ajena._id}/archivar`, { confirmar: true })).status, 403);
  } finally {
    await ctx.cerrar();
  }
});

test('alcance del docente: escribir en la carpeta no destapa archivos que userCanAccessFile le niega', async () => {
  // Revisión independiente (main..f4f48b6): el docente veía en sugerencias,
  // duplicados y sin-descripción títulos, ruta y tema de archivos de otro
  // grupo o pendientes/rechazados ajenos guardados en carpetas donde puede
  // escribir, y /clasificar le dejaba escribirlos.
  const suya = { _id: oid(), name: 'Mis clases', parentFolder: null, createdBy: DOCENTE._id };
  const deSuGrupo = { _id: oid(), filename: 'Clase grupo.pdf', folder: suya._id, uploadedBy: oid(), assignedGroup: GRUPO, status: 'approved' };
  const otroGrupo = { _id: oid(), filename: 'Clase SECRETA otro grupo.pdf', folder: suya._id, uploadedBy: oid(), assignedGroup: oid(), tema: 'Tema secreto' };
  const publicoAjeno = { _id: oid(), filename: 'Pública ajena.pdf', folder: suya._id, uploadedBy: oid(), assignedGroup: null };
  const pendienteAjeno = { _id: oid(), filename: 'Pendiente ajeno.pdf', folder: suya._id, uploadedBy: oid(), assignedGroup: GRUPO, status: 'pending' };
  const rechazadoAjeno = { _id: oid(), filename: 'Rechazado ajeno.pdf', folder: suya._id, uploadedBy: oid(), assignedGroup: GRUPO, status: 'rejected' };
  const propioPendiente = { _id: oid(), filename: 'Mío pendiente.pdf', folder: oid(), uploadedBy: DOCENTE._id, status: 'pending' };
  const archivos = [deSuGrupo, otroGrupo, publicoAjeno, pendienteAjeno, rechazadoAjeno, propioPendiente];
  const ctx = await montarOrden({ usuario: DOCENTE, carpetas: [suya], archivos });
  try {
    const permitidos = [String(deSuGrupo._id), String(propioPendiente._id)].sort();
    const s = await ctx.pedir('GET', '/sugerencias');
    assert.deepEqual(s.body.archivos.map((a) => a.id).sort(), permitidos);
    assert.ok(!JSON.stringify(s.body).includes('SECRETA'));
    assert.ok(!JSON.stringify(s.body).includes('Tema secreto'));

    const c = await ctx.pedir('POST', '/clasificar', {
      cambios: archivos.map((f) => ({ id: String(f._id), estante: 'neuro' })),
      confirmar: true,
    });
    const escritos = [...new Set(ctx.escrituras.filter((e) => e[0] === 'clasificar').map((e) => e[1]))].sort();
    assert.deepEqual(escritos, permitidos);
    assert.equal(c.body.omitidos.filter((o) => o.motivo === 'sin_permiso').length, 4);

    // El filtro Mongo del alcance pide lo mismo que la regla individual.
    const { alcanceDeOrden } = await import('../utils/alcanceOrden.js');
    const alcance = alcanceDeOrden({ user: DOCENTE, userGroupIds: DOCENTE.groups.map(String) }, construirMapaCarpetas([suya]));
    assert.ok(alcance.filtro.$and, 'el filtro del docente exige además la regla de visibilidad');
  } finally {
    await ctx.cerrar();
  }
});

test('archivar: solo carpetas vacías, con vista previa; subir contenido mueve sin borrar y avisa conflictos', async () => {
  const raiz = { _id: oid(), name: 'Cursos', parentFolder: null, createdBy: ADMIN._id };
  const vacia = { _id: oid(), name: 'Vacía', parentFolder: raiz._id, createdBy: ADMIN._id };
  const llena = { _id: oid(), name: 'Curso TC', parentFolder: raiz._id, createdBy: ADMIN._id };
  const sub1 = { _id: oid(), name: 'Módulo 1', parentFolder: llena._id, createdBy: ADMIN._id };
  const sub2 = { _id: oid(), name: 'vacía', parentFolder: llena._id, createdBy: ADMIN._id };
  const conteo = new Map([[String(llena._id), 2]]);
  const enLlena = [{ _id: oid(), filename: 'a.pdf', folder: llena._id }, { _id: oid(), filename: 'b.pdf', folder: llena._id }];
  const ctx = await montarOrden({ carpetas: [raiz, vacia, llena, sub1, sub2], conteo, archivos: enLlena });
  try {
    const noVacia = await ctx.pedir('POST', `/carpetas/${llena._id}/archivar`, { confirmar: true });
    assert.equal(noVacia.status, 409);
    assert.deepEqual(noVacia.body.vistaPrevia, { archivos: 2, subcarpetas: 2 });

    const previa = await ctx.pedir('POST', `/carpetas/${vacia._id}/archivar`, {});
    assert.equal(previa.body.vistaPrevia, true);
    assert.deepEqual(ctx.escrituras, []);
    const hecho = await ctx.pedir('POST', `/carpetas/${vacia._id}/archivar`, { confirmar: true });
    assert.equal(hecho.body.archivada, true);
    assert.deepEqual(ctx.escrituras, [['archivar', String(vacia._id)]]);

    const sp = await ctx.pedir('POST', `/carpetas/${llena._id}/subir-contenido`, {});
    assert.equal(sp.body.vistaPrevia, true);
    assert.deepEqual(sp.body.cambian, { archivos: 2, subcarpetas: 1 });
    assert.deepEqual(sp.body.conflictos.map((c) => c.nombre), ['vacía'], '«vacía» choca con «Vacía» en la madre');
    assert.equal(sp.body.destino.ruta, 'Cursos');

    const sh = await ctx.pedir('POST', `/carpetas/${llena._id}/subir-contenido`, { confirmar: true });
    assert.deepEqual(sh.body.movidos, { archivos: 2, subcarpetas: 1 });
    assert.deepEqual(ctx.escrituras.slice(1), [
      ['moverArchivos', String(llena._id), String(raiz._id), 2],
      ['moverCarpeta', String(sub1._id), String(raiz._id)],
    ]);
    assert.ok(!ctx.escrituras.some((e) => /borrar|eliminar|delete/i.test(e[0])));
    assert.deepEqual(ctx.auditoria.map((a) => a.action), ['archive_folder', 'flatten_folder']);

    assert.equal((await ctx.pedir('POST', `/carpetas/${raiz._id}/subir-contenido`, {})).status, 409, 'raíz');
  } finally {
    await ctx.cerrar();
  }
});

test('subir contenido: si la carpeta y su madre tienen distinto grupo, no se mueve nada', async () => {
  // Revisión independiente (main..f4f48b6), hallazgo 2: vaciar una carpeta
  // del grupo G en una madre pública expondría su contenido.
  const GRUPO_G = oid();
  const publica = { _id: oid(), name: 'Cursos', parentFolder: null, createdBy: ADMIN._id, assignedGroup: null };
  const delGrupo = { _id: oid(), name: 'Curso grupo G', parentFolder: publica._id, createdBy: ADMIN._id, assignedGroup: GRUPO_G };
  const sub = { _id: oid(), name: 'Módulo', parentFolder: delGrupo._id, createdBy: ADMIN._id, assignedGroup: GRUPO_G };
  const mismaMadre = { _id: oid(), name: 'Del grupo', parentFolder: null, createdBy: ADMIN._id, assignedGroup: GRUPO_G };
  const mismaHija = { _id: oid(), name: 'Hija', parentFolder: mismaMadre._id, createdBy: ADMIN._id, assignedGroup: GRUPO_G };
  const conteo = new Map([[String(delGrupo._id), 3], [String(mismaHija._id), 1]]);
  const ctx = await montarOrden({ carpetas: [publica, delGrupo, sub, mismaMadre, mismaHija], conteo });
  try {
    const previa = await ctx.pedir('POST', `/carpetas/${delGrupo._id}/subir-contenido`, {});
    assert.equal(previa.status, 200);
    assert.equal(previa.body.puedeConfirmar, false);
    assert.match(previa.body.bloqueo, /distinto grupo/);

    const hecho = await ctx.pedir('POST', `/carpetas/${delGrupo._id}/subir-contenido`, { confirmar: true });
    assert.equal(hecho.status, 409);
    assert.equal(hecho.body.code, 'GRUPOS_DISTINTOS');
    assert.deepEqual(ctx.escrituras, [], 'no se movió nada');
    assert.deepEqual(ctx.auditoria, []);

    // Mismo grupo: se puede.
    const ok = await ctx.pedir('POST', `/carpetas/${mismaHija._id}/subir-contenido`, {});
    assert.equal(ok.body.puedeConfirmar, true);
    assert.equal(ok.body.bloqueo, null);
  } finally {
    await ctx.cerrar();
  }
});

test('subir contenido: la auditoría guarda los ids, origen y destino, también si falla a mitad', async () => {
  // Revisión independiente (main..f4f48b6), hallazgo 3: AuditLog guardaba
  // solo la cantidad movida y, si moverCarpeta fallaba a mitad, no quedaba
  // auditoría.
  const raiz = { _id: oid(), name: 'Cursos', parentFolder: null, createdBy: ADMIN._id };
  const llena = { _id: oid(), name: 'Curso TC', parentFolder: raiz._id, createdBy: ADMIN._id };
  const s1 = { _id: oid(), name: 'Módulo 1', parentFolder: llena._id, createdBy: ADMIN._id };
  const s2 = { _id: oid(), name: 'Módulo 2', parentFolder: llena._id, createdBy: ADMIN._id };
  const enLlena = [{ _id: oid(), filename: 'a.pdf', folder: llena._id }, { _id: oid(), filename: 'b.pdf', folder: llena._id }];
  const ctx = await montarOrden({
    carpetas: [raiz, llena, s1, s2],
    archivos: enLlena,
    fallaMoverCarpeta: String(s2._id),
  });
  try {
    const r = await ctx.pedir('POST', `/carpetas/${llena._id}/subir-contenido`, { confirmar: true });
    assert.equal(r.status, 500);
    assert.equal(ctx.auditoria.length, 1, 'la auditoría queda aunque falle');
    const [a] = ctx.auditoria;
    assert.equal(a.action, 'flatten_folder');
    assert.equal(a.metadata.desde, String(llena._id));
    assert.equal(a.metadata.destino, String(raiz._id));
    assert.deepEqual(a.metadata.archivos.sort(), enLlena.map((f) => String(f._id)).sort());
    assert.deepEqual(a.metadata.subcarpetas.sort(), [String(s1._id), String(s2._id)].sort());
    assert.equal(a.metadata.resultado, 'parcial');
    assert.deepEqual(a.metadata.movidos, { archivos: 2, subcarpetas: [String(s1._id)] });
    assert.match(a.metadata.error, /se cayó la base/);
  } finally {
    await ctx.cerrar();
  }
});

test('las rutas de Orden exigen sesión y rol docente o admin', async () => {
  const { default: router } = await import('../routes/ordenRoutes.js');
  const { protect, docenteOrAdmin } = await import('../middleware/authMiddleware.js');
  const capas = router.stack.filter((c) => !c.route).map((c) => c.handle);
  assert.deepEqual(capas.slice(0, 2), [protect, docenteOrAdmin]);
  const rutas = router.stack.filter((c) => c.route).map((c) => `${Object.keys(c.route.methods)[0].toUpperCase()} ${c.route.path}`);
  assert.deepEqual(rutas.sort(), [
    'GET /carpetas',
    'GET /duplicados',
    'GET /sin-descripcion',
    'GET /sugerencias',
    'POST /carpetas/:id/archivar',
    'POST /carpetas/:id/desarchivar',
    'POST /carpetas/:id/subir-contenido',
    'POST /clasificar',
  ]);
});

// --- Migración en seco ---

test('migración: en seco por defecto (no escribe); con --aplicar solo llena lo vacío', async () => {
  const neuro = { _id: oid(), name: 'Neuro', parentFolder: null };
  const sinNada = { _id: oid(), filename: 'Clase glioma.pdf', fileType: 'pdf', folder: neuro._id };
  const conEstante = { _id: oid(), filename: 'Protocolo.pdf', fileType: 'pdf', folder: neuro._id, estante: 'torax' };
  const sinPista = { _id: oid(), filename: 'documento.pdf', fileType: 'pdf', folder: oid() };
  const escritos = [];
  const auditoria = [];
  const repo = {
    listarCarpetas: async () => [neuro],
    listarArchivos: async () => [sinNada, conEstante, sinPista],
    fijarSiVacio: async (id, campo, valor) => { escritos.push([id, campo, valor]); return true; },
    marcarOrigen: async () => {},
    auditar: async (e) => auditoria.push(e),
  };

  const seco = await correrMigracion({ repo });
  assert.equal(seco.aplicado, false);
  assert.deepEqual(escritos, []);
  assert.deepEqual(auditoria, []);
  assert.equal(seco.resumen.sinClasificar, 3);
  assert.equal(seco.resumen.conSugerencia, 2);
  assert.equal(seco.resumen.sinSugerencia, 1);

  const real = await correrMigracion({ repo, aplicar: true, actor: { _id: oid() } });
  assert.equal(real.aplicado, true);
  assert.deepEqual(escritos, [
    [String(sinNada._id), 'estante', 'neuro'],
    [String(sinNada._id), 'tipoMaterial', 'clase'],
    [String(conEstante._id), 'tipoMaterial', 'protocolo'],
  ], 'el estante «torax» puesto a mano no se toca');
  assert.equal(auditoria[0].metadata.origen, 'migracion');

  assert.throws(() => leerArgumentos(['--aplicar']), /--actor/);
  assert.throws(() => leerArgumentos(['--campos', 'tema']), /--campos/);
  assert.deepEqual(leerArgumentos([]).aplicar, false);
});
