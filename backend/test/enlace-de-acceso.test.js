// Enlace de acceso por correo (magic link) con vuelta al archivo compartido.
//
// Quien abre /file/<id> sin sesión y pide el enlace por correo debe volver a
// ESE archivo. Fija:
// - rutaInternaSegura: solo rutas internas (empiezan con «/», sin «//», sin
//   «\», sin esquema, tampoco una vez decodificadas): sin redirección abierta;
// - POST /api/users/magic-link con un `redirect` inválido → 400 antes de
//   buscar la cuenta (no revela si el correo existe);
// - con uno válido, el correo lleva /magic-link/<token>?redirect=<ruta>;
// - sin redirect, el enlace de siempre.
//
// Sin Mongo ni correo real: User.findOne y fetch (Resend) son dobles.

import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { rutaInternaSegura } from '../utils/rutaInterna.js';
import { enlaceDeAcceso } from '../utils/emailService.js';
import User from '../models/User.js';
import { requestLoginLink } from '../controllers/userController.js';

const VALIDAS = [
  '/file/6650a1b2c3d4e5f6a7b8c9d0',
  '/subir?estante=neuro&tema=Absceso%20cerebral',
  '/subir?estante=torax&tema=Neumot%C3%B3rax',
  '/estante/neuro?tipo=paper',
  '/',
];

const INVALIDAS = [
  'https://otro.cl/file/1',
  '//otro.cl/file/1',
  '/\\otro.cl',
  '\\\\otro.cl',
  '/%2F%2Fotro.cl',
  '/%2f%2fotro.cl',
  '/%5Cotro.cl',
  'javascript:alert(1)',
  '/javascript:alert(1)',
  'file/1',
  '',
  ' /file/1',
  '/file/1 ',
  '/file/\n1',
  '/file/%0a1',
  '/%E0%A4%A',
  `/${'a'.repeat(600)}`,
  null,
  undefined,
  42,
  ['/file/1'],
  { a: '/file/1' },
];

test('rutaInternaSegura acepta rutas internas y rechaza toda salida a otro sitio', () => {
  for (const r of VALIDAS) assert.equal(rutaInternaSegura(r), r, `debería aceptar ${r}`);
  for (const r of INVALIDAS) assert.equal(rutaInternaSegura(r), null, `debería rechazar ${JSON.stringify(r)}`);
});

test('enlaceDeAcceso: con ruta válida la lleva codificada; inválida o ausente, el enlace de siempre', () => {
  const previo = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'https://biblioteca.ejemplo.cl';
  try {
    assert.equal(
      enlaceDeAcceso('tok', '/file/abc'),
      'https://biblioteca.ejemplo.cl/magic-link/tok?redirect=%2Ffile%2Fabc'
    );
    assert.equal(enlaceDeAcceso('tok'), 'https://biblioteca.ejemplo.cl/magic-link/tok');
    assert.equal(enlaceDeAcceso('tok', '//otro.cl'), 'https://biblioteca.ejemplo.cl/magic-link/tok');
    assert.equal(enlaceDeAcceso('tok', 'https://otro.cl'), 'https://biblioteca.ejemplo.cl/magic-link/tok');
  } finally {
    if (previo === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = previo;
  }
});

const respuesta = () => {
  const res = { statusCode: null, body: null };
  res.status = (c) => {
    res.statusCode = c;
    return res;
  };
  res.json = (b) => {
    res.body = b;
    return res;
  };
  return res;
};

const conEntorno = async (fn) => {
  const claves = ['FRONTEND_URL', 'RESEND_API_KEY', 'EMAIL_FROM', 'RESEND_API_URL'];
  const previo = Object.fromEntries(claves.map((k) => [k, process.env[k]]));
  Object.assign(process.env, {
    FRONTEND_URL: 'https://biblioteca.ejemplo.cl',
    RESEND_API_KEY: 'clave-de-prueba',
    EMAIL_FROM: 'biblioteca@ejemplo.cl',
    RESEND_API_URL: 'http://correo.invalido/emails',
  });
  const correos = [];
  const fetchMock = mock.method(globalThis, 'fetch', async (_url, opciones) => {
    correos.push(JSON.parse(opciones.body));
    return new Response(JSON.stringify({ id: 'x' }), { status: 200 });
  });
  const cuenta = {
    email: 'residente@ejemplo.cl',
    generateLoginLinkToken: () => 'TOKEN123',
    save: async () => {},
  };
  const buscar = mock.method(User, 'findOne', async () => cuenta);
  const silencio = [mock.method(console, 'log', () => {}), mock.method(console, 'error', () => {})];
  try {
    await fn({ correos, buscar });
  } finally {
    fetchMock.mock.restore();
    buscar.mock.restore();
    silencio.forEach((m) => m.mock.restore());
    for (const [k, v] of Object.entries(previo)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
};

test('magic-link: redirect válido → el correo vuelve a ese archivo', async () => {
  await conEntorno(async ({ correos }) => {
    const res = respuesta();
    await requestLoginLink({ body: { email: 'residente@ejemplo.cl', redirect: '/file/abc123' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(correos.length, 1);
    assert.ok(
      correos[0].html.includes('https://biblioteca.ejemplo.cl/magic-link/TOKEN123?redirect=%2Ffile%2Fabc123'),
      'el enlace del correo debe llevar la vuelta'
    );
  });
});

test('magic-link: sin redirect, el enlace de siempre', async () => {
  await conEntorno(async ({ correos }) => {
    const res = respuesta();
    await requestLoginLink({ body: { email: 'residente@ejemplo.cl' } }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(correos[0].html.includes('https://biblioteca.ejemplo.cl/magic-link/TOKEN123"'));
    assert.ok(!correos[0].html.includes('redirect='));
  });
});

test('magic-link: redirect inválido → 400 sin buscar la cuenta ni enviar correo', async () => {
  await conEntorno(async ({ correos, buscar }) => {
    for (const redirect of ['https://otro.cl', '//otro.cl', '/\\otro.cl', '/%2F%2Fotro.cl', 'javascript:alert(1)', 42]) {
      const res = respuesta();
      await requestLoginLink({ body: { email: 'residente@ejemplo.cl', redirect } }, res);
      assert.equal(res.statusCode, 400, `redirect ${JSON.stringify(redirect)}`);
      assert.equal(res.body.code, 'REDIRECT_INVALIDO');
    }
    assert.equal(buscar.mock.callCount(), 0);
    assert.equal(correos.length, 0);
  });
});
