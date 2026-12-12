// backend/utils/alcanceOrden.js
//
// Qué archivos y carpetas puede tocar quien abre el panel «Orden» (contrato
// de adopción, sección 4). Lo usan el panel (controllers/ordenController.js)
// y el conteo «por ordenar» del inicio por estantes
// (controllers/estantesController.js), así el número del inicio es el mismo
// que el total del panel.
//
// - admin: todo.
// - docente: los archivos que subió o que están en carpetas donde puede
//   escribir (utils/folderPermissions.js), y las carpetas que creó.
//
// `mapa` es el de construirMapaCarpetas (utils/orden.js). Devuelve
// { filtro, puedeArchivo, puedeCarpeta }: `filtro` es la versión Mongo de
// `puedeArchivo`, para contar o listar sin traer todo a memoria.

import { userCanWriteFolder } from "./folderPermissions.js";

const idDe = (v) => (v ? String(v?._id || v) : null);

const alcanceDeOrden = (req, mapa) => {
  const yo = String(req.user._id);
  if (req.user.role === "admin") {
    return {
      filtro: {},
      puedeArchivo: () => true,
      puedeCarpeta: () => true,
    };
  }
  const escribibles = new Set(
    [...mapa.values()]
      .filter((c) => userCanWriteFolder(req, c.original))
      .map((c) => c.id)
  );
  return {
    filtro: {
      $or: [
        { uploadedBy: req.user._id },
        { folder: { $in: [...escribibles] } },
      ],
    },
    puedeArchivo: (f) =>
      idDe(f.uploadedBy) === yo || escribibles.has(idDe(f.folder)),
    puedeCarpeta: (c) => c.createdBy === yo,
  };
};

export { alcanceDeOrden };
