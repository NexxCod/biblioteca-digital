import React, { useCallback, useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import Modal from "../Modal";
import fileService from "../../services/fileService";

const formatBytes = (b) => {
  if (!+b) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(b) / Math.log(k)), sizes.length - 1);
  return `${(b / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

function FileVersionsModal({ file, onClose, onReplaced }) {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState("");
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    if (!file?._id) return;
    setIsLoading(true);
    setError("");
    try {
      const result = await fileService.listVersions(file._id);
      setData(result);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Error obteniendo versiones."
      );
    } finally {
      setIsLoading(false);
    }
  }, [file]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReplace = async (e) => {
    e.preventDefault();
    const picked = fileInputRef.current?.files?.[0];
    if (!picked) {
      setError("Selecciona un archivo.");
      return;
    }
    setIsUploading(true);
    setError("");
    setProgress(0);
    try {
      const updated = await fileService.uploadNewVersion(
        file._id,
        picked,
        note,
        setProgress
      );
      setNote("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      await load();
      onReplaced?.(updated);
    } catch (err) {
      setError(err?.response?.data?.message || "Error subiendo nueva versión.");
    } finally {
      setIsUploading(false);
    }
  };

  if (!file) return null;

  return (
    <Modal isOpen onClose={onClose} title={`Versiones · ${file.filename}`}>
      <div className="space-y-4">
        <form
          onSubmit={handleReplace}
          className="space-y-2 rounded-[14px] bg-white/80 p-3 shadow-sm"
        >
          <p className="text-sm font-semibold text-[var(--text-main)]">
            Subir nueva versión (reemplaza la actual)
          </p>
          <input
            ref={fileInputRef}
            type="file"
            className="app-file-input"
            disabled={isUploading}
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nota opcional (qué cambió)"
            className="app-input"
            disabled={isUploading}
            maxLength={500}
          />
          {isUploading && progress > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[rgba(24,49,45,0.1)]">
              <div
                className="h-1.5 rounded-full bg-[var(--brand)] transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
          {error && <p className="status-error">{error}</p>}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isUploading}
              className="app-button-primary"
            >
              {isUploading ? `Subiendo ${progress}%` : "Reemplazar"}
            </button>
          </div>
        </form>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-[var(--text-main)]">
            Historial
          </p>
          {isLoading && (
            <p className="text-sm text-[var(--text-muted)]">Cargando...</p>
          )}
          {data && (
            <p className="text-xs text-[var(--text-soft)]">
              Versión actual: <strong>v{data.currentVersion}</strong>
            </p>
          )}
          {data?.items?.length === 0 && (
            <p className="text-sm text-[var(--text-muted)]">
              Aún no hay versiones anteriores.
            </p>
          )}
          {data?.items?.map((v) => (
            <div
              key={v._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-white/80 px-3 py-2 shadow-sm"
            >
              <div>
                <p className="text-sm font-medium text-[var(--text-main)]">
                  v{v.version} · {v.filename}
                </p>
                <p className="text-xs text-[var(--text-soft)]">
                  {v.uploadedBy?.username || "—"} ·{" "}
                  {format(new Date(v.createdAt), "dd/MM/yyyy HH:mm")} ·{" "}
                  {formatBytes(v.size)}
                </p>
                {v.note && (
                  <p className="mt-0.5 text-xs italic text-[var(--text-muted)]">
                    {v.note}
                  </p>
                )}
              </div>
              {v.secureUrl && (
                <a
                  href={v.secureUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[var(--brand)] hover:underline"
                >
                  Descargar v{v.version}
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

export default FileVersionsModal;
