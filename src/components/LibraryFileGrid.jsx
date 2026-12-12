import React from "react";
import LibraryFileCard from "./LibraryFileCard";

function LibraryFileGrid({
  files,
  isLoading,
  showEmptyMessage,
  emptyMessage = "Esta carpeta aún no tiene archivos ni enlaces.",
  emptyAction = null,
  onDeleteClick,
  onEditClick,
  user,
  selectable = false,
  selectedIds,
  onToggleSelected,
  onPreviewClick,
  onCommentsClick,
  onVersionsClick,
  onFavoriteToggle,
  favoriteIds,
}) {
  if (isLoading && (!files || files.length === 0)) {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="esqueleto h-[196px]" />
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

  if (!files?.length) {
    return null;
  }

  return (
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {files.map((file) => (
        <li key={file._id} className="h-full">
          <LibraryFileCard
            file={file}
            onDeleteClick={onDeleteClick}
            onEditClick={onEditClick}
            user={user}
            selectable={selectable}
            isSelected={selectedIds?.has?.(file._id) || false}
            onToggleSelected={onToggleSelected}
            onPreviewClick={onPreviewClick}
            onCommentsClick={onCommentsClick}
            onVersionsClick={onVersionsClick}
            onFavoriteToggle={onFavoriteToggle}
            isFavorite={favoriteIds?.has?.(file._id) || false}
          />
        </li>
      ))}
    </ul>
  );
}

export default LibraryFileGrid;
