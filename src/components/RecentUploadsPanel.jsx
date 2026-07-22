import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import fileService from "../services/fileService";
import { isPreviewable } from "../utils/filePreview";

const typeLabels = {
  pdf: "PDF",
  word: "Documento",
  excel: "Planilla",
  pptx: "Presentación",
  image: "Imagen",
  video_link: "Link video",
  generic_link: "Enlace",
  video: "Video",
  audio: "Audio",
  archive: "Comprimido",
  other: "Archivo",
};

const toneMap = {
  pdf: "text-[#b84532] bg-[#f6ddd6]",
  image: "text-[#236158] bg-[#dbece7]",
  word: "text-[#1f4a87] bg-[#dbe7f7]",
  video_link: "text-[#8b4f2e] bg-[#f4e1d5]",
  generic_link: "text-[#5b6f68] bg-[#edf1ee]",
  video: "text-[#8b4f2e] bg-[#f4e1d5]",
  audio: "text-[#355f63] bg-[#dfeff1]",
  archive: "text-[#7a4a17] bg-[#f3e5cc]",
  other: "text-[var(--text-muted)] bg-[#edf1ee]",
};

const FileGlyph = ({ fileType }) => {
  const tone = toneMap[fileType] || toneMap.other;
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="h-5 w-5"
        viewBox="0 0 20 20"
        fill="currentColor"
      >
        <path d="M6 2a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.4a2 2 0 0 0-.6-1.4l-3.4-3.4A2 2 0 0 0 10.6 2H6Z" />
      </svg>
    </span>
  );
};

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
    <section className="glass-panel rounded-[20px] px-4 py-4 sm:rounded-[26px] sm:px-5 sm:py-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[var(--text-main)] sm:text-lg">
            ✨ Novedades en la biblioteca
          </h3>
          <p className="text-xs text-[var(--text-muted)] sm:text-sm">
            Lo último que subió el equipo y que puedes revisar.
          </p>
        </div>
        <span className="hidden rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] shadow-sm sm:inline-block">
          {files.length} nuevo{files.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
        {files.map((file) => (
          <button
            key={file._id}
            type="button"
            onClick={() => handleFileClick(file)}
            className="flex w-[230px] min-w-[230px] items-center gap-3 rounded-2xl border border-[var(--line-soft)] bg-white/80 px-3 py-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:w-[250px] sm:min-w-[250px]"
            title={file.description || file.filename}
          >
            <FileGlyph fileType={file.fileType} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-[var(--text-main)]">
                {file.filename}
              </span>
              <span className="block truncate text-xs text-[var(--text-muted)]">
                {typeLabels[file.fileType] || "Archivo"}
                {file.folder?.name ? ` · ${file.folder.name}` : ""}
              </span>
              <span className="block truncate text-[11px] text-[var(--text-soft)]">
                {file.uploadedBy?.username ? `${file.uploadedBy.username} · ` : ""}
                {relativeDate(file.createdAt)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default RecentUploadsPanel;
