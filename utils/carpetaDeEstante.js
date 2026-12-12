// backend/utils/carpetaDeEstante.js
//
// Subida sin carpeta (contrato de adopción, sección 1: «la carpeta se vuelve
// opcional»; sección 3: /subir?estante=<clave>). El modelo File sigue
// exigiendo una carpeta —muchas pantallas y correos enlazan /folder/<id>—, así
// que una subida que trae estante pero no folderId cae en la carpeta de
// sistema «Estantes/<rótulo>», pública (sin grupo) y creada si falta. La
// visibilidad del archivo la decide su propio assignedGroup, no la carpeta.
//
// El match de nombres es insensible a mayúsculas y tildes, igual que las
// carpetas por convención de la integración (controllers/integrationController.js).

import Folder from "../models/Folder.js";
import { normalizarTexto, rotuloEstante } from "./clasificacion.js";

const RAIZ_ESTANTES = "Estantes";
const ROLES_QUE_SUBEN = ["admin", "docente", "residente"];

const hijaPorNombre = async (parentFolder, nombre, userId) => {
  const objetivo = normalizarTexto(nombre);
  const buscar = async () =>
    (await Folder.find({ parentFolder }).select("name parentFolder assignedGroup createdBy archivedAt").lean())
      .find((f) => normalizarTexto(f.name) === objetivo) || null;

  const existente = await buscar();
  if (existente) {
    // Si alguien la archivó, la subida la reactiva: es la carpeta del estante.
    if (existente.archivedAt) {
      await Folder.updateOne({ _id: existente._id }, { $set: { archivedAt: null, archivedBy: null } });
    }
    return existente;
  }
  try {
    const creada = await Folder.create({
      name: nombre,
      parentFolder,
      createdBy: userId,
      assignedGroup: null,
    });
    return creada.toObject();
  } catch (error) {
    if (error?.code === 11000) {
      const carrera = await buscar();
      if (carrera) return carrera;
    }
    throw error;
  }
};

// Devuelve la carpeta «Estantes/<rótulo>» del estante (la crea si falta).
const carpetaDeEstante = async (estante, userId) => {
  const rotulo = rotuloEstante(estante);
  if (!rotulo) {
    const error = new Error("estante inválido.");
    error.statusCode = 400;
    throw error;
  }
  const raiz = await hijaPorNombre(null, RAIZ_ESTANTES, userId);
  return hijaPorNombre(raiz._id, rotulo, userId);
};

const puedeSubirSinCarpeta = (user) => ROLES_QUE_SUBEN.includes(user?.role);

export { carpetaDeEstante, puedeSubirSinCarpeta, RAIZ_ESTANTES };
