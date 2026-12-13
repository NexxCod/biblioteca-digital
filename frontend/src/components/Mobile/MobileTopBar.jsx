import React from "react";
import NotificationsBell from "../NotificationsBell";
import Icono from "../Icono";

/**
 * La barra del teléfono (bajo 768 px; en escritorio manda LibraryHeader):
 * volver o menú, el nombre de lo que se mira y buscar. Cada control mide
 * 44 px. Vidrio con el espectro debajo, como en escritorio.
 */
function MobileTopBar({
  user,
  currentFolderName,
  rotulo,
  canGoBack,
  onBack,
  onOpenDrawer,
  onOpenSearch,
}) {
  return (
    <header className="topbar -mx-[14px] mb-3 flex items-center gap-1 px-2 py-1.5 md:hidden">
      {canGoBack ? (
        <button
          type="button"
          onClick={onBack}
          className="icon-btn icon-btn-plain text-ink"
          aria-label="Volver"
        >
          <Icono nombre="atras" tamano={22} />
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenDrawer}
          className="icon-btn icon-btn-plain text-ink"
          aria-label="Abrir el menú"
        >
          <Icono nombre="menu" tamano={22} />
        </button>
      )}

      <div className="min-w-0 flex-1 px-1">
        <p className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          {rotulo || (currentFolderName ? "Carpeta" : "Biblioteca")}
        </p>
        <h1 className="truncate font-display text-[17px] font-bold leading-tight text-ink">
          {currentFolderName || "Inicio"}
        </h1>
      </div>

      <button
        type="button"
        onClick={onOpenSearch}
        className="icon-btn icon-btn-plain text-ink"
        aria-label="Buscar en la biblioteca"
      >
        <Icono nombre="buscar" tamano={21} />
      </button>

      <NotificationsBell plano />

      {/* Con «Volver» a la izquierda, el menú pasa a la inicial de la cuenta. */}
      {canGoBack && (
        <button
          type="button"
          onClick={onOpenDrawer}
          className="icon-btn icon-btn-plain"
          aria-label="Abrir el menú"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft font-display text-sm font-bold text-accent-ink"
            aria-hidden="true"
          >
            {(user?.username || "?").slice(0, 1).toUpperCase()}
          </span>
        </button>
      )}
    </header>
  );
}

export default MobileTopBar;
