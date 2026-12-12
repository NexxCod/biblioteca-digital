import api from "./api";

const listFiles = async (folderId, params = {}) => {
  try {
    const queryParams = new URLSearchParams();

    if (folderId) {
      queryParams.set("folderId", folderId);
    }

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        queryParams.set(key, value);
      }
    });

    const response = await api.get(`/files?${queryParams.toString()}`);
    return response.data;
  } catch (error) {
    console.error(
      folderId
        ? `Error listando archivos para carpeta ${folderId}:`
        : "Error listando archivos globales:",
      error
    );
    throw error;
  }
};

const uploadFile = async (formData, onProgress) => {
  try {
    const response = await api.post("/files/upload", formData, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
      onUploadProgress: (progressEvent) => {
        if (!progressEvent.total || !onProgress) {
          return;
        }

        const percentCompleted = Math.round(
          (progressEvent.loaded * 100) / progressEvent.total
        );
        onProgress(percentCompleted);
      },
    });

    return response.data;
  } catch (error) {
    console.error("Error subiendo archivo:", error);
    throw error;
  }
};

const addLink = async (payload) => {
  try {
    const response = await api.post("/files/add-link", payload);
    return response.data;
  } catch (error) {
    console.error("Error añadiendo enlace:", error);
    throw error;
  }
};

const deleteFile = async (fileId) => {
  if (!fileId) {
    throw new Error("Se requiere fileId para eliminar archivo.");
  }

  try {
    await api.delete(`/files/${fileId}`);
  } catch (error) {
    console.error(`Error eliminando archivo ${fileId}:`, error);
    throw error;
  }
};

const updateFile = async (fileId, updateData) => {
  if (!fileId) {
    throw new Error("Se requiere fileId para actualizar archivo/enlace.");
  }

  if (!updateData || Object.keys(updateData).length === 0) {
    console.warn("updateFile llamado sin datos para actualizar.");
    return null;
  }

  try {
    const response = await api.put(`/files/${fileId}`, updateData);
    return response.data;
  } catch (error) {
    console.error(`Error actualizando archivo/enlace ${fileId}:`, error);
    throw error;
  }
};

const listPendingFiles = async () => {
  const response = await api.get("/files/pending");
  return response.data;
};

const listMyPendingFiles = async () => {
  const response = await api.get("/files/my-pending");
  return response.data;
};

const approveFile = async (fileId) => {
  const response = await api.patch(`/files/${fileId}/approve`);
  return response.data;
};

const rejectFile = async (fileId, rejectionReason) => {
  const response = await api.patch(`/files/${fileId}/reject`, {
    rejectionReason,
  });
  return response.data;
};

const moveFile = async (fileId, targetFolderId) => {
  const response = await api.patch(`/files/${fileId}/move`, {
    targetFolderId,
  });
  return response.data;
};

const moveFilesBatch = async (fileIds, targetFolderId) => {
  const response = await api.post(`/files/move-batch`, {
    fileIds,
    targetFolderId,
  });
  return response.data;
};

const listRecent = async () => {
  const r = await api.get("/files/recent");
  return r.data;
};

// Últimos archivos subidos a la biblioteca visibles para el usuario (según rol/grupos)
const listRecentUploads = async (limit = 12) => {
  const r = await api.get(`/files/recent-uploads?limit=${limit}`);
  return r.data;
};

const checkName = async (folderId, filename) => {
  const r = await api.get(
    `/files/check-name?folderId=${folderId}&filename=${encodeURIComponent(filename)}`
  );
  return r.data;
};

const listVersions = async (fileId) => {
  const r = await api.get(`/files/${fileId}/versions`);
  return r.data;
};

const uploadNewVersion = async (fileId, file, note = "", onProgress) => {
  const formData = new FormData();
  formData.append("file", file);
  if (note) formData.append("note", note);
  const r = await api.post(`/files/${fileId}/versions`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => {
      if (!e.total || !onProgress) return;
      onProgress(Math.round((e.loaded * 100) / e.total));
    },
  });
  return r.data;
};

const trackAccess = async (fileId, action) => {
  if (!fileId) return;
  try {
    await api.post(`/files/${fileId}/access`, { action });
  } catch (error) {
    // No bloqueamos la UX si falla el tracking.
    console.warn("No se pudo registrar acceso:", error?.message);
  }
};

// Descarga varios archivos juntos en un .zip (POST /files/zip).
// El backend revisa el permiso de cada archivo; si uno no corresponde,
// rechaza todo el pedido con un mensaje en castellano. Devuelve un Blob.
const downloadZip = async (fileIds) => {
  try {
    const response = await api.post(
      "/files/zip",
      { ids: fileIds },
      { responseType: "blob", timeout: 0 }
    );
    return response.data;
  } catch (error) {
    // Con responseType "blob" el JSON de error también llega como Blob.
    if (typeof Blob !== "undefined" && error instanceof Blob) {
      let parsed = null;
      try {
        parsed = JSON.parse(await error.text());
      } catch {
        parsed = null;
      }
      throw parsed || { message: "No se pudo descargar el .zip." };
    }
    throw error;
  }
};

// Un archivo, para el enlace directo /file/<id> (GET /files/:id). Responde
// 403 con code FILE_FORBIDDEN si existe pero esta cuenta no lo ve.
const getFile = async (fileId) => {
  const r = await api.get(`/files/${fileId}`);
  return r.data;
};

// Conteos por estante y tipo, en el servidor (GET /files/estantes):
// { total, sinEstante, estantes: [{ clave, rotulo, archivos, porTipo }],
//   porOrdenar? } — porOrdenar solo llega para admin y docente.
const conteosPorEstante = async () => (await api.get("/files/estantes")).data;

// El material de un estante, filtrado y paginado en el servidor
// (GET /files?estante=&tipoMaterial=|sinTipo=1&search=&page=&limit=).
// Devuelve { items, pagination }.
const listarEstante = async ({ estante, tipoMaterial, sinTipo, search, page = 1, limit = 48 } = {}) => {
  const data = await listFiles(null, {
    estante,
    tipoMaterial: sinTipo ? undefined : tipoMaterial,
    sinTipo: sinTipo ? "1" : undefined,
    search,
    page,
    limit,
  });
  return { items: data?.items || [], pagination: data?.pagination || null };
};

// Estante y tipo propuestos para un archivo que todavía no se sube
// (POST /files/sugerencia, con el sugeridor del backend). Devuelve
// { estante, tipoMaterial, motivo: { estante, tipoMaterial } }.
const sugerirClasificacion = async ({ nombre, mime, carpetaId } = {}) =>
  (
    await api.post("/files/sugerencia", {
      nombre,
      mime: mime || undefined,
      carpetaId: carpetaId || undefined,
    })
  ).data;

const fileService = {
  getFile,
  conteosPorEstante,
  listarEstante,
  sugerirClasificacion,
  downloadZip,
  listFiles,
  uploadFile,
  addLink,
  deleteFile,
  updateFile,
  listPendingFiles,
  listMyPendingFiles,
  approveFile,
  rejectFile,
  moveFile,
  moveFilesBatch,
  trackAccess,
  listRecent,
  listRecentUploads,
  checkName,
  listVersions,
  uploadNewVersion,
};

export default fileService;
