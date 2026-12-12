import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import fileService from "../services/fileService";
import { isPreviewable } from "../utils/filePreview";
import { nombreDeTipo } from "../utils/tipoDeArchivo";
import GlifoTipo from "./GlifoTipo";


const relativeDate = (value) => {
  if (!value) return "";
  try {
    return formatDistanceToNow(new Date(value), { addSuffix: true, locale: es });
  } catch {
    return "";
  }
};

/**
 * Panel "Novedades": últimos archivos subidos a la biblioteca que el usuario
 * puede ver según su rol y grupos. El backend aplica el filtro de permisos;
 * aquí solo se oculta el panel para roles sin acceso a archivos.
 */
function RecentUploadsPanel({ user, onPreviewClick }) {
  const navigate = useNavigate();
  const [files, setFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const hasFileAccess = user && user.role !== "usuario";

  useEffect(() => {
    if (!hasFileAccess) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const load = async () => {
      try {
        const data = await fileService.listRecentUploads(12);
        if (!cancelled) setFiles(Array.isArray(data) ? data : []);
      } catch (error) {
        // Panel secundario: ante cualquier error (p. ej. 403) simplemente no se muestra.
        console.warn("No se pudieron cargar las subidas recientes:", error?.message);
        if (!cancelled) setFiles([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [hasFileAccess]);

  if (!hasFileAccess || isLoading || files.length === 0) {
    return null;
  }

  const handleFileClick = (file) => {
    if (isPreviewable(file) && typeof onPreviewClick === "function") {
      onPreviewClick(file);
      return;
    }
    const folderId = file.folder?._id || file.folder;
    if (folderId) {
      navigate(`/folder/${folderId}`);
    }
  };

  return (
    <section className="card mb-4 !p-4 sm:!p-5" aria-labelledby="novedades-titulo">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="novedades-titulo" className="card-title">
          Lo último que se subió
        </h2>
        <span className="text-xs text-muted">
          {files.length} {files.length === 1 ? "archivo" : "archivos"}
        </span>
      </div>

      <ul className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1">
        {files.map((file) => (
          <li key={file._id} className="snap-start">
            <button
              type="button"
              onClick={() => handleFileClick(file)}
              className="flex min-h-[64px] w-[240px] items-center gap-3 rounded-ctl border border-line bg-surface-2 px-3 py-2.5 text-left transition-colors hover:border-accent/60 hover:bg-surface-3 sm:w-[260px]"
              title={file.description || file.filename}
            >
              <GlifoTipo fileType={file.fileType} tamano={36} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{file.filename}</span>
                <span className="block truncate text-xs text-muted">
                  {nombreDeTipo(file.fileType)}
                  {file.folder?.name ? ` · ${file.folder.name}` : ""}
                </span>
                <span className="block truncate text-xs text-muted">
                  {file.uploadedBy?.username ? `${file.uploadedBy.username} · ` : ""}
                  {relativeDate(file.createdAt)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default RecentUploadsPanel;
