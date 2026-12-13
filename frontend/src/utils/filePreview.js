const PREVIEWABLE_TYPES = new Set([
  "pdf",
  "image",
  "video",
  "video_link",
]);

export const isPreviewable = (file) => {
  if (!file) return false;
  return PREVIEWABLE_TYPES.has(file.fileType);
};

// Para incrustar un video de YouTube (enlace de video).
export const youtubeEmbedUrl = (url) => {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      return `https://www.youtube.com/embed/${u.pathname.replace("/", "")}`;
    }
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return `https://www.youtube.com/embed/${v}`;
    }
    return null;
  } catch {
    return null;
  }
};

export const drivePreviewUrl = (driveFileId) =>
  driveFileId ? `https://drive.google.com/file/d/${driveFileId}/preview` : null;

/** ¿Hay algo que mostrar en la vista previa de este archivo? */
export const tieneVistaPrevia = (file) => {
  if (!file) return false;
  if (file.fileType === "image") return Boolean(file.secureUrl);
  if (file.fileType === "pdf" || file.fileType === "video") return Boolean(file.driveFileId);
  if (file.fileType === "video_link") return Boolean(youtubeEmbedUrl(file.secureUrl));
  return false;
};

// El enlace directo a un archivo: `${origen}/file/<id>`. Quien lo abre sin
// sesión entra (o usa el acceso desde Preinforme) y vuelve a este archivo.
export const enlaceDeArchivo = (id) =>
  `${typeof window !== "undefined" ? window.location.origin : ""}/file/${id}`;

// WhatsApp con el título y el enlace ya escritos (la persona elige a quién).
export const enlaceWhatsApp = (titulo, enlace) =>
  `https://wa.me/?text=${encodeURIComponent(`${titulo} ${enlace}`)}`;
