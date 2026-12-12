import React from "react";
import { drivePreviewUrl, youtubeEmbedUrl } from "../utils/filePreview";

// La vista previa de un archivo, sin marco: la usan la ventana de vista
// previa (FilePreviewModal) y la página del archivo (/file/<id>).
// PDF y video de Drive en su visor, imagen directa, YouTube incrustado.

function VistaPreviaArchivo({ file, alto = "78vh", sinVistaPrevia = null }) {
  if (!file) return null;
  const driveUrl = drivePreviewUrl(file.driveFileId);

  if (file.fileType === "image" && file.secureUrl) {
    return (
      <img
        src={file.secureUrl}
        alt={file.filename}
        className="mx-auto max-w-full rounded-ctl object-contain"
        style={{ maxHeight: alto }}
      />
    );
  }

  if ((file.fileType === "pdf" || file.fileType === "video") && driveUrl) {
    return (
      <iframe
        title={`Vista previa de ${file.filename}`}
        src={driveUrl}
        className="w-full rounded-ctl border-0"
        style={{ height: alto }}
        allow={file.fileType === "video" ? "autoplay; encrypted-media" : "autoplay"}
        allowFullScreen
      />
    );
  }

  if (file.fileType === "video_link") {
    const embed = youtubeEmbedUrl(file.secureUrl);
    if (embed) {
      return (
        <iframe
          title={`Video: ${file.filename}`}
          src={embed}
          className="aspect-video w-full rounded-ctl border-0"
          allow="autoplay; encrypted-media"
          allowFullScreen
        />
      );
    }
  }

  return (
    sinVistaPrevia || (
      <div className="rounded-ctl bg-card px-5 py-10 text-center text-sm text-muted">
        Este tipo de archivo no admite vista previa. Usa «Abrir» para verlo.
      </div>
    )
  );
}

export default VistaPreviaArchivo;
