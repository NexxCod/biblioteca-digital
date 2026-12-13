import React, { useEffect } from "react";
import fileService from "../../services/fileService";
import VistaPreviaArchivo from "../VistaPreviaArchivo";
import CompartirArchivo from "../CompartirArchivo";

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

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-5xl rounded-card p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-ink">
              {file.filename}
            </h3>
            {file.description && (
              <p className="line-clamp-1 text-xs text-muted">
                {file.description}
              </p>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <CompartirArchivo file={file} variante="principal" />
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
              className="rounded-full bg-card p-2 text-muted shadow-sm"
              aria-label="Cerrar"
            >
              ✕
            </button>
          </div>
        </div>
        <VistaPreviaArchivo file={file} />
      </div>
    </div>
  );
}

export default FilePreviewModal;
