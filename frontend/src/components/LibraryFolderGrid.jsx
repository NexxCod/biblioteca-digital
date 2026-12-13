import React from "react";
import LibraryFolderCard from "./LibraryFolderCard";

function LibraryFolderGrid({
  folders,
  isLoading,
  onFolderClick,
  onDeleteClick,
  onEditClick,
  onMoveClick,
  onSubscribeClick,
  subscribedIds,
  user,
  selectable = false,
  selectedIds,
  onToggleSelected,
}) {
  if (isLoading && (!folders || folders.length === 0)) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="esqueleto h-[68px]" />
        ))}
        <span className="solo-lector" role="status">Cargando carpetas…</span>
      </div>
    );
  }

  if (!folders?.length) {
    return null;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {folders.map((folder) => (
        <li key={folder._id}>
          <LibraryFolderCard
            folder={folder}
            onFolderClick={onFolderClick}
            onDeleteClick={onDeleteClick}
            onEditClick={onEditClick}
            onMoveClick={onMoveClick}
            onSubscribeClick={onSubscribeClick}
            isSubscribed={subscribedIds?.has?.(folder._id) || false}
            user={user}
            selectable={selectable}
            isSelected={selectedIds?.has?.(folder._id) || false}
            onToggleSelected={onToggleSelected}
          />
        </li>
      ))}
    </ul>
  );
}

export default LibraryFolderGrid;
