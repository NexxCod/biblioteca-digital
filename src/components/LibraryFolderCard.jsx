import React from "react";
import { format } from "date-fns";
import GlifoTipo from "./GlifoTipo";
import Icono from "./Icono";

/**
 * Una carpeta: toda la tarjeta abre (el nombre es el botón, estirado sobre
 * la tarjeta; también en modo selección, que conserva lo marcado al entrar). Seguir, mover, editar y eliminar quedan a la derecha; en
 * escritorio aparecen al pasar o al enfocar, en el teléfono siempre.
 */
function LibraryFolderCard({
  folder,
  onFolderClick,
  onDeleteClick,
  onEditClick,
  onMoveClick,
  onSubscribeClick,
  isSubscribed = false,
  user,
  selectable = false,
  isSelected = false,
  onToggleSelected,
}) {
  const isAdmin = user?.role === "admin";
  const isOwner = user && folder.createdBy && folder.createdBy._id === user._id;
  const canModify = isAdmin || isOwner;
  const seleccionable = selectable && canModify;

  const accionesOcultas =
    "md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity duration-150";

  return (
    <article
      className={`group relative flex items-center gap-3 rounded-card border bg-card p-3 shadow-card transition-colors hover:border-accent/60 hover:bg-surface-2 ${
        isSelected ? "border-accent ring-2 ring-accent" : "border-line"
      }`}
    >
      {seleccionable && (
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelected?.(folder._id)}
          className="relative z-[2] h-5 w-5 shrink-0 accent-[var(--accent)]"
          aria-label={`Seleccionar la carpeta ${folder.name}`}
        />
      )}
      <GlifoTipo carpeta />

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onFolderClick(folder)}
          className="enlace-tarjeta block w-full text-left"
        >
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">
            {folder.name}
          </span>
        </button>
        <p className="mt-0.5 truncate text-xs text-muted">
          {folder.createdBy?.username || "Autor desconocido"}
          {folder.createdAt ? ` · ${format(new Date(folder.createdAt), "dd/MM/yyyy")}` : ""}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {onSubscribeClick && (
          <button
            type="button"
            onClick={() => onSubscribeClick(folder)}
            className={`accion-tarjeta ${isSubscribed ? "!text-accent-ink" : accionesOcultas}`}
            aria-label={
              isSubscribed
                ? `Sigues la carpeta ${folder.name}: cambiar o dejar de seguir`
                : `Seguir la carpeta ${folder.name}`
            }
            title={isSubscribed ? "Sigues esta carpeta" : "Seguir esta carpeta (te avisamos cuando suban algo)"}
          >
            <Icono nombre="campana" relleno={isSubscribed} />
          </button>
        )}
        {canModify && onMoveClick && (
          <button
            type="button"
            onClick={() => onMoveClick(folder, "folder")}
            className={`accion-tarjeta ${accionesOcultas}`}
            aria-label={`Mover la carpeta ${folder.name}`}
            title="Mover"
          >
            <Icono nombre="mover" />
          </button>
        )}
        {canModify && onEditClick && (
          <button
            type="button"
            onClick={() => onEditClick(folder, "folder")}
            className={`accion-tarjeta ${accionesOcultas}`}
            aria-label={`Editar la carpeta ${folder.name}`}
            title="Editar"
          >
            <Icono nombre="lapiz" />
          </button>
        )}
        {canModify && onDeleteClick && (
          <button
            type="button"
            onClick={() => onDeleteClick(folder, "folder")}
            className={`accion-tarjeta hover:!text-danger ${accionesOcultas}`}
            aria-label={`Eliminar la carpeta ${folder.name}`}
            title="Eliminar"
          >
            <Icono nombre="papelera" />
          </button>
        )}
        <span className="ml-1 text-muted" aria-hidden="true">
          <Icono nombre="chevron-der" />
        </span>
      </div>
    </article>
  );
}

export default LibraryFolderCard;
