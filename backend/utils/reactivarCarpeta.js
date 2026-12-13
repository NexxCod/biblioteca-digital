// backend/utils/reactivarCarpeta.js
//
// Una subida que cae en una carpeta archivada por el panel «Orden» (la de un
// estante, «Estantes/<rótulo>», o la de una ruta de la integración con
// Preinforme) la vuelve a listar: si no, el archivo quedaría en una carpeta
// oculta. La reactivación no es silenciosa: queda en AuditLog como
// `unarchive_folder` con `automatico: true` y el motivo, igual que cuando una
// persona la desarchiva desde el panel.

import Folder from "../models/Folder.js";
import { logAudit } from "./auditLog.js";

const desarchivarEnMongo = async (id) =>
  (
    await Folder.updateOne(
      { _id: id, archivedAt: { $ne: null } },
      { $set: { archivedAt: null, archivedBy: null } }
    )
  ).modifiedCount > 0;

// `carpeta`: documento plano con _id, name y archivedAt. `actor`: la cuenta
// que sube (req.user o la del usuario actuante de la integración).
const reactivarSiArchivada = async (
  carpeta,
  { actor, origen, desarchivar = desarchivarEnMongo, auditar = logAudit } = {}
) => {
  if (!carpeta?.archivedAt) return carpeta;
  const ok = await desarchivar(carpeta._id);
  if (ok) {
    await auditar({
      req: { user: actor },
      action: "unarchive_folder",
      targetType: "folder",
      targetId: carpeta._id,
      targetName: carpeta.name,
      metadata: {
        origen,
        automatico: true,
        motivo: "Una subida cayó en esta carpeta archivada y la volvió a listar.",
      },
    });
  }
  return { ...carpeta, archivedAt: null, archivedBy: null };
};

export { reactivarSiArchivada };
