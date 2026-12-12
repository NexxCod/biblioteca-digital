// backend/controllers/fileDetailController.js
//
// Enlace directo a un archivo (contrato de adopción, sección 3):
//   GET /api/files/:id             un archivo, para la vista /file/<id>
//   GET /api/files/clasificacion   estantes y tipos con sus rótulos (para
//                                  /subir?estante=<clave>&tema=<texto>)
//
// GET /api/files/:id aplica `userCanAccessFile`, la MISMA regla que la
// descarga individual: 400 id inválido, 404 si no existe, 403 si existe pero
// esta cuenta no lo puede ver (el frontend puede decir «pide acceso» en vez de
// «no existe»). Devuelve los mismos campos que el listado de una carpeta, más
// la ruta de carpetas (folderPath) para las migas de pan. De quien subió solo
// sale el nombre de usuario, como en «Novedades».

import mongoose from "mongoose";
import File from "../models/File.js";
import { userCanAccessFile } from "./fileAccessController.js";
import { getFolderPath } from "../utils/folderPath.js";
import { catalogoClasificacion } from "../utils/clasificacion.js";

const CAMPOS =
  "filename description fileType driveFileId secureUrl size folder tags uploadedBy assignedGroup status rejectionReason viewCount downloadCount lastAccessedAt mimeType currentVersion estante tipoMaterial tema createdAt updatedAt";

const buscarArchivoMongo = (id) =>
  File.findById(id)
    .select(CAMPOS)
    .populate("folder", "name")
    .populate("uploadedBy", "username")
    .populate("tags", "name")
    .populate("assignedGroup", "name")
    .lean();

const crearVerArchivo = ({
  buscarArchivo = buscarArchivoMongo,
  rutaDeCarpeta = getFolderPath,
  log = console,
} = {}) =>
  async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "ID de archivo inválido." });
    }
    try {
      const file = await buscarArchivo(id);
      if (!file) {
        return res.status(404).json({ message: "Archivo no encontrado." });
      }
      if (!userCanAccessFile(req, file)) {
        return res.status(403).json({
          message: "No tienes acceso a este archivo.",
          code: "FILE_FORBIDDEN",
        });
      }
      const folderId = file.folder?._id || file.folder;
      const folderPath = folderId ? await rutaDeCarpeta(folderId) : [];
      return res.status(200).json({ ...file, folderPath });
    } catch (error) {
      log.error("Error obteniendo el archivo:", error);
      return res.status(500).json({ message: "Error obteniendo el archivo." });
    }
  };

const getFileById = crearVerArchivo();

const getClasificacion = (_req, res) => {
  res.status(200).json(catalogoClasificacion());
};

export { getFileById, crearVerArchivo, getClasificacion };
