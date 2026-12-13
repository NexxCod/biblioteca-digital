// Una subida que cae en una carpeta archivada la reactiva y lo deja en
// AuditLog (utils/reactivarCarpeta.js).
//
// Revisión independiente (main..f4f48b6), hallazgo 5: findOrCreateChildFolder
// (integración con Preinforme) no miraba archivedAt, así que la subida caía
// en una carpeta oculta; y carpetaDeEstante la desarchivaba sin registro.
//
// Sin Mongo: Folder.find, Folder.updateOne y AuditLog.create son dobles.

import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Folder from '../models/Folder.js';
import AuditLog from '../models/AuditLog.js';
import { findOrCreateChildFolder } from '../controllers/integrationController.js';
import { carpetaDeEstante } from '../utils/carpetaDeEstante.js';
import { reactivarSiArchivada } from '../utils/reactivarCarpeta.js';

const oid = () => new mongoose.Types.ObjectId();
const ACTOR = { _id: oid(), email: 'docente@ejemplo.cl', username: 'docente', role: 'docente' };

const conDobles = async (carpetasPorPadre, fn) => {
  const desarchivadas = [];
  const auditoria = [];
  const creadas = [];
  const dobles = [
    mock.method(Folder, 'find', (filtro) => ({
      select: () => ({
        lean: async () => carpetasPorPadre.get(String(filtro.parentFolder ?? null)) || [],
      }),
    })),
    mock.method(Folder, 'updateOne', async (filtro, cambio) => {
      desarchivadas.push({ filtro, cambio });
      return { modifiedCount: 1 };
    }),
    mock.method(Folder, 'create', async (doc) => {
      const c = { _id: oid(), ...doc };
      creadas.push(c);
      return { ...c, toObject: () => c };
    }),
    mock.method(AuditLog, 'create', async (doc) => {
      auditoria.push(doc);
      return doc;
    }),
  ];
  try {
    await fn({ desarchivadas, auditoria, creadas });
  } finally {
    dobles.forEach((d) => d.mock.restore());
  }
};

test('integración: una carpeta archivada de la ruta se reactiva y se audita', async () => {
  const archivada = { _id: oid(), name: 'Clases', archivedAt: new Date('2026-12-01') };
  await conDobles(new Map([['null', [archivada]]]), async ({ desarchivadas, auditoria, creadas }) => {
    const r = await findOrCreateChildFolder(null, 'clases', ACTOR);
    assert.equal(String(r._id), String(archivada._id), 'usa la misma carpeta, no crea otra');
    assert.equal(creadas.length, 0);
    assert.equal(desarchivadas.length, 1);
    assert.deepEqual(desarchivadas[0].cambio, { $set: { archivedAt: null, archivedBy: null } });
    assert.equal(auditoria.length, 1);
    assert.equal(auditoria[0].action, 'unarchive_folder');
    assert.equal(String(auditoria[0].actor), String(ACTOR._id));
    assert.equal(auditoria[0].targetId, String(archivada._id));
    assert.equal(auditoria[0].metadata.origen, 'integracion');
    assert.equal(auditoria[0].metadata.automatico, true);
  });
});

test('integración: una carpeta activa no se toca ni se audita', async () => {
  const activa = { _id: oid(), name: 'Clases', archivedAt: null };
  await conDobles(new Map([['null', [activa]]]), async ({ desarchivadas, auditoria }) => {
    const r = await findOrCreateChildFolder(null, 'Clases', ACTOR);
    assert.equal(String(r._id), String(activa._id));
    assert.deepEqual(desarchivadas, []);
    assert.deepEqual(auditoria, []);
  });
});

test('estantes: si «Estantes/<rótulo>» está archivada, la subida la reactiva y queda en AuditLog', async () => {
  const raiz = { _id: oid(), name: 'Estantes', archivedAt: null };
  const neuro = { _id: oid(), name: 'Neuro', parentFolder: raiz._id, archivedAt: new Date('2026-12-01') };
  await conDobles(new Map([['null', [raiz]], [String(raiz._id), [neuro]]]), async ({ desarchivadas, auditoria }) => {
    const r = await carpetaDeEstante('neuro', ACTOR);
    assert.equal(String(r._id), String(neuro._id));
    assert.equal(r.archivedAt, null);
    assert.equal(desarchivadas.length, 1);
    assert.equal(auditoria.length, 1);
    assert.equal(auditoria[0].action, 'unarchive_folder');
    assert.equal(auditoria[0].metadata.origen, 'estante');
    assert.equal(String(auditoria[0].actor), String(ACTOR._id));
  });
});

test('reactivarSiArchivada: si otra petición ya la reactivó, no audita dos veces', async () => {
  const auditoria = [];
  const carpeta = { _id: oid(), name: 'X', archivedAt: new Date() };
  const r = await reactivarSiArchivada(carpeta, {
    actor: ACTOR,
    origen: 'estante',
    desarchivar: async () => false,
    auditar: async (e) => auditoria.push(e),
  });
  assert.equal(r.archivedAt, null);
  assert.deepEqual(auditoria, []);
});
