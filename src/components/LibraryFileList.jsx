import React, { useMemo, useState } from "react";
import { format } from "date-fns";
import fileService from "../services/fileService";
import { isPreviewable } from "../utils/filePreview";

const typeLabels = {
  pdf: "PDF",
  word: "DOC",
  excel: "XLS",
  pptx: "PPT",
  image: "IMG",
  video_link: "LINK",
  generic_link: "LINK",
  video: "VID",
  audio: "AUD",
  archive: "ZIP",
  other: "—",
};

const formatBytes = (b) => {
  if (!+b) return "—";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(b) / Math.log(k)), sizes.length - 1);
  return `${(b / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

const COLUMNS = [
  { key: "filename", label: "Nombre", className: "px-3 py-2" },
  { key: "fileType", label: "Tipo", className: "px-3 py-2" },
  { key: "size", label: "Tamaño", className: "px-3 py-2 hidden md:table-cell" },
  { key: "uploadedBy", label: "Subido por", sortable: false, className: "px-3 py-2 hidden lg:table-cell" },
  { key: "createdAt", label: "Fecha", className: "px-3 py-2 hidden md:table-cell" },
  { key: "viewCount", label: "Vistas", className: "px-3 py-2 hidden xl:table-cell text-right" },
];

function getSortValue(file, key) {
  if (key === "filename") return (file.filename || "").toLowerCase();
  if (key === "fileType") return file.fileType || "";
  if (key === "size") return file.size || 0;
  if (key === "createdAt") return new Date(file.createdAt || 0).getTime();
  if (key === "viewCount") return file.viewCount || 0;
  return "";
}

function LibraryFileList({
  files,
  isLoading,
  showEmptyMessage,
  emptyMessage = "Esta carpeta aún no tiene archivos o enlaces.",
  onPreviewClick,
  onCommentsClick,
  onFavoriteToggle,
  favoriteIds,
  selectable = false,
  selectedIds,
  onToggleSelected,
}) {
  const [sortBy, setSortBy] = useState(null);
  const [sortOrder, setSortOrder] = useState("asc");

  const sortedFiles = useMemo(() => {
    if (!sortBy || !files?.length) return files || [];
    const dir = sortOrder === "asc" ? 1 : -1;
    return [...files].sort((a, b) => {
      const av = getSortValue(a, sortBy);
      const bv = getSortValue(b, sortBy);
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
  }, [files, sortBy, sortOrder]);

  const handleSort = (key) => {
    if (sortBy === key) {
      setSortOrder((p) => (p === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
  };

  if (isLoading && (!files || files.length === 0)) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-12 animate-pulse rounded-[14px] bg-white/55"
          />
        ))}
      </div>
    );
  }

  if (!isLoading && (!files || files.length === 0) && showEmptyMessage) {
    return (
      <div className="rounded-[20px] border border-dashed border-[var(--line-soft)] bg-white/55 px-6 py-10 text-center text-[var(--text-muted)]">
        {emptyMessage}
      </div>
    );
  }

  if (!files?.length) return null;

  const Arrow = ({ direction }) => (
    <span className="inline-block w-3 text-[var(--brand)]">
      {direction === "asc" ? "↑" : "↓"}
    </span>
  );

  return (
    <div className="overflow-x-auto rounded-[16px] bg-white/85 shadow-sm">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-soft)]">
          <tr>
            {selectable && (
              <th className="px-3 py-2">
                <span className="sr-only">Seleccionar</span>
              </th>
            )}
            <th className="px-3 py-2">
              <span className="sr-only">Favorito</span>
            </th>
            {COLUMNS.map((col) => {
              const isActive = sortBy === col.key;
              const sortable = col.sortable !== false;
              return (
                <th key={col.key} className={col.className}>
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-[var(--text-main)] ${
                        isActive ? "text-[var(--text-main)]" : ""
                      }`}
                    >
                      {col.label}
                      {isActive && <Arrow direction={sortOrder} />}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              );
            })}
            <th className="px-3 py-2 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {sortedFiles.map((file) => {
            const isLink =
              file.fileType === "video_link" ||
              file.fileType === "generic_link";
            const canPreview = isPreviewable(file);
            const isFav = favoriteIds?.has?.(file._id);
            return (
              <tr
                key={file._id}
                className="border-t border-[var(--line-soft)] hover:bg-white"
              >
                {selectable && (
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={selectedIds?.has?.(file._id) || false}
                      onChange={() => onToggleSelected?.(file._id)}
                      className="h-4 w-4"
                      aria-label={`Seleccionar ${file.filename}`}
                    />
                  </td>
                )}
                <td className="px-3 py-2">
                  {onFavoriteToggle && (
                    <button
                      type="button"
                      onClick={() => onFavoriteToggle(file._id)}
                      className="text-base"
                      title={isFav ? "Quitar de favoritos" : "Añadir a favoritos"}
                    >
                      {isFav ? "⭐" : "☆"}
                    </button>
                  )}
                </td>
                <td className="px-3 py-2">
                  <p className="font-medium text-[var(--text-main)]">
                    {file.filename}
                  </p>
                  {file.folder?.name && (
                    <p className="text-[10px] uppercase tracking-wide text-[var(--text-soft)]">
                      {file.folder.name}
                    </p>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--text-soft)] shadow-sm">
                    {typeLabels[file.fileType] || "—"}
                  </span>
                </td>
                <td className="px-3 py-2 hidden md:table-cell text-xs text-[var(--text-muted)]">
                  {isLink ? "—" : formatBytes(file.size)}
                </td>
                <td className="px-3 py-2 hidden lg:table-cell text-xs text-[var(--text-muted)]">
                  {file.uploadedBy?.username || "—"}
                </td>
                <td className="px-3 py-2 hidden md:table-cell text-xs text-[var(--text-muted)]">
                  {file.createdAt
                    ? format(new Date(file.createdAt), "dd/MM/yyyy")
                    : "—"}
                </td>
                <td className="px-3 py-2 hidden xl:table-cell text-xs text-right text-[var(--text-muted)]">
                  {file.viewCount || 0}
                </td>
                <td className="px-3 py-2 text-right">
                  <div className="flex justify-end gap-2 text-xs">
                    {canPreview && onPreviewClick && (
                      <button
                        type="button"
                        onClick={() => onPreviewClick(file)}
                        className="font-semibold text-[var(--brand)] hover:underline"
                      >
                        Ver
                      </button>
                    )}
                    {onCommentsClick && (
                      <button
                        type="button"
                        onClick={() => onCommentsClick(file)}
                        className="text-[var(--text-muted)] hover:underline"
                      >
                        💬
                      </button>
                    )}
                    {file.secureUrl && (
                      <a
                        href={file.secureUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => fileService.trackAccess(file._id, isLink ? "open_link" : "download")}
                        className="font-semibold text-[var(--brand)] hover:underline"
                      >
                        Abrir
                      </a>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default LibraryFileList;
