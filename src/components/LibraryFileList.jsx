import React, { useMemo, useState } from "react";
import { format } from "date-fns";
import fileService from "../services/fileService";
import GlifoTipo from "./GlifoTipo";
import Icono from "./Icono";
import CompartirArchivo from "./CompartirArchivo";
import { rotuloEstante, rotuloTipoMaterial } from "../utils/clasificacion";
import { isPreviewable } from "../utils/filePreview";
import { esEnlace, formatearTamano, nombreDeTipo } from "../utils/tipoDeArchivo";

const COLUMNS = [
  { key: "filename", label: "Nombre" },
  { key: "fileType", label: "Tipo", className: "hidden sm:table-cell" },
  { key: "size", label: "Tamaño", className: "hidden md:table-cell" },
  { key: "uploadedBy", label: "Subido por", sortable: false, className: "hidden lg:table-cell" },
  { key: "createdAt", label: "Fecha", className: "hidden md:table-cell" },
  { key: "viewCount", label: "Vistas", className: "hidden xl:table-cell text-right" },
];

function getSortValue(file, key) {
  if (key === "filename") return (file.filename || "").toLowerCase();
  if (key === "fileType") return file.fileType || "";
  if (key === "size") return file.size || 0;
  if (key === "createdAt") return new Date(file.createdAt || 0).getTime();
  if (key === "viewCount") return file.viewCount || 0;
  return "";
}

/**
 * La misma carpeta en filas: más archivos por pantalla. El nombre abre
 * (vista previa si el tipo la tiene; si no, el archivo o el enlace).
 */
function LibraryFileList({
  files,
  isLoading,
  showEmptyMessage,
  emptyMessage = "Esta carpeta aún no tiene archivos ni enlaces.",
  emptyAction = null,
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
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="esqueleto h-12" />
        ))}
        <span className="solo-lector" role="status">Cargando archivos…</span>
      </div>
    );
  }

  if (!isLoading && (!files || files.length === 0) && showEmptyMessage) {
    return (
      <div className="empty-state">
        <p className="es-hint">{emptyMessage}</p>
        {emptyAction && <div className="mt-4 flex justify-center">{emptyAction}</div>}
      </div>
    );
  }

  if (!files?.length) return null;

  const abrir = (file) => {
    if (!file.secureUrl) return;
    fileService.trackAccess(file._id, esEnlace(file) ? "open_link" : "download");
  };

  return (
    <div className="app-table-shell overflow-x-auto !shadow-none">
      <table className="app-table">
        <thead>
          <tr>
            {selectable && (
              <th className="w-10">
                <span className="solo-lector">Seleccionar</span>
              </th>
            )}
            <th className="w-10">
              <span className="solo-lector">Favorito</span>
            </th>
            {COLUMNS.map((col) => {
              const isActive = sortBy === col.key;
              const sortable = col.sortable !== false;
              return (
                <th
                  key={col.key}
                  className={col.className}
                  aria-sort={isActive ? (sortOrder === "asc" ? "ascending" : "descending") : undefined}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex min-h-[28px] items-center gap-1 uppercase tracking-[0.05em] hover:text-ink ${
                        isActive ? "text-ink" : ""
                      }`}
                    >
                      {col.label}
                      {isActive && (
                        <span className="text-accent-ink" aria-hidden="true">
                          {sortOrder === "asc" ? "↑" : "↓"}
                        </span>
                      )}
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              );
            })}
            <th className="text-right">
              <span className="solo-lector">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedFiles.map((file) => {
            const isLink = esEnlace(file);
            const canPreview = isPreviewable(file);
            const isFav = favoriteIds?.has?.(file._id);
            const nombre = (
              <span className="font-semibold text-ink">{file.filename}</span>
            );
            return (
              <tr key={file._id}>
                {selectable && (
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds?.has?.(file._id) || false}
                      onChange={() => onToggleSelected?.(file._id)}
                      className="h-5 w-5 accent-[var(--accent)]"
                      aria-label={`Seleccionar ${file.filename}`}
                    />
                  </td>
                )}
                <td>
                  {onFavoriteToggle && (
                    <button
                      type="button"
                      onClick={() => onFavoriteToggle(file._id)}
                      className={`accion-tarjeta ${isFav ? "!text-star" : ""}`}
                      aria-pressed={Boolean(isFav)}
                      aria-label={isFav ? `Quitar ${file.filename} de favoritos` : `Marcar ${file.filename} como favorito`}
                    >
                      <Icono nombre="estrella" relleno={Boolean(isFav)} />
                    </button>
                  )}
                </td>
                <td>
                  <div className="flex items-center gap-2.5">
                    <GlifoTipo fileType={file.fileType} tamano={32} />
                    <div className="min-w-0">
                      {canPreview && onPreviewClick ? (
                        <button
                          type="button"
                          onClick={() => onPreviewClick(file)}
                          className="text-left hover:underline"
                        >
                          {nombre}
                        </button>
                      ) : file.secureUrl ? (
                        <a
                          href={file.secureUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => abrir(file)}
                          className="no-underline hover:underline"
                        >
                          {nombre}
                        </a>
                      ) : (
                        nombre
                      )}
                      {(file.folder?.name || file.estante || file.tipoMaterial) && (
                        <p className="truncate text-xs text-muted">
                          {[
                            rotuloEstante(file.estante),
                            rotuloTipoMaterial(file.tipoMaterial),
                            file.folder?.name,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="hidden sm:table-cell">
                  <span className="text-xs text-muted">{nombreDeTipo(file.fileType)}</span>
                </td>
                <td className="hidden text-xs text-muted md:table-cell">
                  {isLink ? "—" : formatearTamano(file.size) || "—"}
                </td>
                <td className="hidden text-xs text-muted lg:table-cell">
                  {file.uploadedBy?.username || "—"}
                </td>
                <td className="hidden text-xs text-muted md:table-cell">
                  {file.createdAt ? format(new Date(file.createdAt), "dd/MM/yyyy") : "—"}
                </td>
                <td className="hidden text-right text-xs text-muted xl:table-cell">
                  {file.viewCount || 0}
                </td>
                <td className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    {canPreview && onPreviewClick && (
                      <button
                        type="button"
                        onClick={() => onPreviewClick(file)}
                        className="app-button-ghost btn-sm !px-2.5"
                      >
                        Ver
                      </button>
                    )}
                    <CompartirArchivo file={file} variante="icono" />
                    {onCommentsClick && (
                      <button
                        type="button"
                        onClick={() => onCommentsClick(file)}
                        className="accion-tarjeta"
                        aria-label={`Comentarios de ${file.filename}`}
                        title="Comentarios"
                      >
                        <Icono nombre="comentario" />
                      </button>
                    )}
                    {file.secureUrl && (
                      <a
                        href={file.secureUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => abrir(file)}
                        className="app-button-secondary btn-sm !px-2.5"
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
