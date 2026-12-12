import React, { useMemo, useState } from "react";
import { format } from "date-fns";
import { Tooltip } from "react-tooltip";
import fileService from "../services/fileService";
import FilePreviewModal from "./Modals/FilePreviewModal";
import GlifoTipo from "./GlifoTipo";
import Icono from "./Icono";
import CompartirArchivo from "./CompartirArchivo";
import { rotuloEstante, rotuloTipoMaterial } from "../utils/clasificacion";
import { isPreviewable } from "../utils/filePreview";
import { esEnlace, formatearTamano, nombreDeTipo } from "../utils/tipoDeArchivo";

const escapar = (texto) =>
  String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const StatusBadge = ({ status, rejectionReason }) => {
  if (!status || status === "approved") return null;
  if (status === "pending") {
    return <span className="badge badge-warn">Esperando aprobación</span>;
  }
  if (status === "rejected") {
    return (
      <span className="badge badge-danger" title={rejectionReason || ""}>
        Rechazado
      </span>
    );
  }
  return null;
};

/**
 * Un archivo o enlace. El nombre es LA acción y cubre la tarjeta: abre la
 * vista previa si el tipo la tiene (PDF, imagen, video) y, si no, abre el
 * archivo o el enlace en otra pestaña. Un clic, sin buscar el botón.
 * Debajo quedan «Vista previa» y «Abrir» explícitos, y las acciones de
 * quien puede modificarlo.
 */
function LibraryFileCard({
  file,
  onDeleteClick,
  onEditClick,
  user,
  selectable = false,
  isSelected = false,
  onToggleSelected,
  onPreviewClick,
  onCommentsClick,
  onVersionsClick,
  onFavoriteToggle,
  isFavorite = false,
}) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [viewBump, setViewBump] = useState(0);
  const [downloadBump, setDownloadBump] = useState(0);
  const isAdmin = user?.role === "admin";
  const isOwner = user && file.uploadedBy && file.uploadedBy._id === user._id;
  const canModify = isAdmin || isOwner;
  const isLink = esEnlace(file);
  const canPreview = isPreviewable(file);
  const canSeeCounts = isAdmin || isOwner;
  const tooltipId = `library-file-${file._id}`;

  const detailHtml = useMemo(() => {
    const tags =
      file.tags?.length > 0 ? file.tags.map((tag) => tag.name).join(", ") : "Ninguna";

    return `
      <div style="max-width: 240px;">
        <p><strong>Tipo:</strong> ${escapar(nombreDeTipo(file.fileType))}</p>
        <p><strong>Subido por:</strong> ${escapar(file.uploadedBy?.username || "Desconocido")}</p>
        <p><strong>Fecha:</strong> ${
          file.createdAt ? format(new Date(file.createdAt), "dd/MM/yyyy HH:mm") : "Sin fecha"
        }</p>
        <p><strong>Etiquetas:</strong> ${escapar(tags)}</p>
        <p><strong>Descripción:</strong> ${escapar(file.description || "Sin descripción")}</p>
      </div>
    `;
  }, [file]);

  const handleOpen = async (event) => {
    if (!file.secureUrl || isLink) {
      return;
    }

    event.preventDefault();
    setIsDownloading(true);
    setDownloadError("");

    try {
      fileService.trackAccess(file._id, "download");
      setDownloadBump((b) => b + 1);
      window.open(file.secureUrl, "_blank");
    } catch {
      setDownloadError("No se pudo abrir el archivo. Inténtalo de nuevo.");
    } finally {
      setIsDownloading(false);
    }
  };

  const handleLinkClick = () => {
    fileService.trackAccess(file._id, "open_link");
    setViewBump((b) => b + 1);
  };

  const handlePreviewClick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setViewBump((b) => b + 1);
    if (onPreviewClick) {
      onPreviewClick(file);
    } else {
      setShowPreview(true);
    }
  };

  const tamano = isLink ? "" : formatearTamano(file.size || 0);
  const meta = [nombreDeTipo(file.fileType), tamano].filter(Boolean).join(" · ");
  const views = (file.viewCount || 0) + viewBump;
  const downloads = (file.downloadCount || 0) + downloadBump;
  const nombre = (
    <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">
      {file.filename}
    </span>
  );

  // La acción principal, sobre el nombre (estirada a toda la tarjeta).
  let principal;
  if (canPreview) {
    principal = (
      <button type="button" onClick={handlePreviewClick} className="enlace-tarjeta block w-full text-left">
        {nombre}
        <span className="solo-lector">: ver vista previa</span>
      </button>
    );
  } else if (file.secureUrl) {
    principal = (
      <a
        href={file.secureUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={isLink ? handleLinkClick : handleOpen}
        className="enlace-tarjeta block no-underline"
      >
        {nombre}
        <span className="solo-lector">: abrir en otra pestaña</span>
      </a>
    );
  } else {
    principal = nombre;
  }

  return (
    <article
      className={`group relative flex h-full flex-col rounded-card border bg-card p-4 shadow-card transition-colors hover:border-accent/60 ${
        isSelected ? "border-accent ring-2 ring-accent" : "border-line"
      }`}
    >
      <div className="flex items-start gap-3">
        {selectable && (
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelected?.(file._id)}
            className="relative z-[2] mt-2.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
            aria-label={`Seleccionar ${file.filename}`}
          />
        )}
        <GlifoTipo fileType={file.fileType} tamano={44} />
        <div className="min-w-0 flex-1">
          {principal}
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <span>{meta}</span>
            <StatusBadge status={file.status} rejectionReason={file.rejectionReason} />
          </p>
        </div>
        {onFavoriteToggle && (
          <button
            type="button"
            onClick={() => onFavoriteToggle(file._id)}
            className={`accion-tarjeta -mr-1 -mt-1 ${isFavorite ? "!text-star" : ""}`}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? `Quitar ${file.filename} de favoritos` : `Marcar ${file.filename} como favorito`}
            title={isFavorite ? "Quitar de favoritos" : "Marcar como favorito"}
          >
            <Icono nombre="estrella" tamano={18} relleno={isFavorite} />
          </button>
        )}
      </div>

      {file.description && (
        <p className="mt-2.5 line-clamp-2 text-[13.5px] leading-relaxed text-muted">{file.description}</p>
      )}

      {(file.folder?.name || file.tags?.length > 0 || file.estante || file.tipoMaterial) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {file.estante && (
            <span className={`badge tipo estante-${file.estante}`}>
              {rotuloEstante(file.estante)}
            </span>
          )}
          {file.tipoMaterial && (
            <span className="badge badge-muted">{rotuloTipoMaterial(file.tipoMaterial)}</span>
          )}
          {file.tema && <span className="badge badge-info">{file.tema}</span>}
          {file.folder?.name && (
            <span className="badge badge-muted">
              <Icono nombre="carpeta" tamano={12} />
              {file.folder.name}
            </span>
          )}
          {file.tags?.slice(0, 3).map((tag) => (
            <span key={tag._id || tag.name} className="badge badge-muted">
              {tag.name}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto pt-3">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-xs text-muted">
          <span>
            {file.uploadedBy?.username || "Autor desconocido"}
            {file.createdAt ? ` · ${format(new Date(file.createdAt), "dd/MM/yyyy")}` : ""}
          </span>
          {canSeeCounts && views > 0 && (
            <span className="inline-flex items-center gap-1" title="Vistas">
              <Icono nombre="ojo" tamano={13} />
              {views}
              <span className="solo-lector">vistas</span>
            </span>
          )}
          {canSeeCounts && downloads > 0 && (
            <span className="inline-flex items-center gap-1" title="Descargas o aperturas">
              <Icono nombre="descargar" tamano={13} />
              {downloads}
              <span className="solo-lector">descargas</span>
            </span>
          )}
        </p>

        {downloadError && (
          <p className="mt-2 text-sm text-danger-ink" role="alert">
            {downloadError}
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {canPreview && (
            <button
              type="button"
              onClick={handlePreviewClick}
              className="app-button-secondary btn-sm relative z-[2]"
            >
              <Icono nombre="ojo" />
              Vista previa
            </button>
          )}
          {isLink ? (
            <a
              href={file.secureUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleLinkClick}
              className="app-button-secondary btn-sm relative z-[2]"
            >
              <Icono nombre="abrir" />
              Abrir enlace
            </a>
          ) : (
            <a
              href={file.secureUrl}
              rel="noopener noreferrer"
              onClick={file.secureUrl ? handleOpen : (event) => event.preventDefault()}
              target={file.secureUrl ? "_blank" : undefined}
              aria-disabled={!file.secureUrl || undefined}
              className="app-button-secondary btn-sm relative z-[2]"
            >
              <Icono nombre="abrir" />
              {isDownloading ? "Abriendo…" : "Abrir"}
            </a>
          )}

          <div className="ml-auto flex items-center gap-0.5">
            <CompartirArchivo file={file} variante="icono" />
            <button
              type="button"
              className="accion-tarjeta"
              data-tooltip-id={tooltipId}
              data-tooltip-html={detailHtml}
              data-tooltip-place="top"
              aria-label={`Detalles de ${file.filename}`}
            >
              <Icono nombre="info" />
            </button>
            {onCommentsClick && !isLink && (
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
            {canModify && onVersionsClick && !isLink && (
              <button
                type="button"
                onClick={() => onVersionsClick(file)}
                className="accion-tarjeta"
                aria-label={`Versiones de ${file.filename}`}
                title="Versiones"
              >
                <Icono nombre="versiones" />
              </button>
            )}
            {canModify && onEditClick && (
              <button
                type="button"
                onClick={() => onEditClick(file, "file")}
                className="accion-tarjeta"
                aria-label={`Editar ${file.filename}`}
                title="Editar"
              >
                <Icono nombre="lapiz" />
              </button>
            )}
            {canModify && onDeleteClick && (
              <button
                type="button"
                onClick={() => onDeleteClick(file, "file")}
                className="accion-tarjeta hover:!text-danger"
                aria-label={`Eliminar ${file.filename}`}
                title="Eliminar"
              >
                <Icono nombre="papelera" />
              </button>
            )}
          </div>
        </div>
      </div>

      <Tooltip id={tooltipId} className="tooltip-on-top" />

      {showPreview && <FilePreviewModal file={file} onClose={() => setShowPreview(false)} />}
    </article>
  );
}

export default LibraryFileCard;
