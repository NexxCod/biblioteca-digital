import React, { useEffect } from "react";
import fileService from "../../services/fileService";

const youtubeEmbedUrl = (url) => {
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

const drivePreviewUrl = (driveFileId) =>
  driveFileId ? `https://drive.google.com/file/d/${driveFileId}/preview` : null;

function FilePreviewModal({ file, onClose }) {
  useEffect(() => {
    if (!file) return;
    fileService.trackAccess(file._id, "preview");
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [file, onClose]);

  if (!file) return null;

  const driveUrl = drivePreviewUrl(file.driveFileId);

  const renderBody = () => {
    if (file.fileType === "image") {
      const src = file.secureUrl;
      return (
        <img
          src={src}
          alt={file.filename}
          className="mx-auto max-h-[78vh] max-w-full rounded-[12px] object-contain"
        />
      );
    }

    if (file.fileType === "pdf" && driveUrl) {
      return (
        <iframe
          title={file.filename}
          src={driveUrl}
          className="h-[78vh] w-full rounded-[12px] border-0"
          allow="autoplay"
          allowFullScreen
        />
      );
    }

    if (file.fileType === "video" && driveUrl) {
      return (
        <iframe
          title={file.filename}
          src={driveUrl}
          className="h-[78vh] w-full rounded-[12px] border-0"
          allow="autoplay; encrypted-media"
          allowFullScreen
        />
      );
    }

    if (file.fileType === "video_link") {
      const embed = youtubeEmbedUrl(file.secureUrl);
      if (embed) {
        return (
          <iframe
            title={file.filename}
            src={embed}
            className="aspect-video w-full rounded-[12px] border-0"
            allow="autoplay; encrypted-media"
            allowFullScreen
          />
        );
      }
    }

    return (
      <div className="rounded-[12px] bg-white px-5 py-10 text-center text-sm text-[var(--text-muted)]">
        Este tipo de archivo no admite vista previa. Usa "Abrir" para verlo.
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-5xl rounded-[20px] p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-[var(--text-main)]">
              {file.filename}
            </h3>
            {file.description && (
              <p className="line-clamp-1 text-xs text-[var(--text-muted)]">
                {file.description}
              </p>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            {file.secureUrl && (
              <a
                href={file.secureUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => fileService.trackAccess(file._id, "download")}
                className="app-button-ghost"
              >
                Abrir en nueva pestaña
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white p-2 text-[var(--text-muted)] shadow-sm"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>
        </div>
        {renderBody()}
      </div>
    </div>
  );
}

export default FilePreviewModal;
