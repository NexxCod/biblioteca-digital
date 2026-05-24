import React from "react";
import NotificationsBell from "../NotificationsBell";

const MenuIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

const SearchIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);

const BackIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

function MobileTopBar({
  user,
  currentFolderName,
  canGoBack,
  onBack,
  onOpenDrawer,
  onOpenSearch,
}) {
  return (
    <header className="sticky top-0 z-40 -mx-3 -mt-3 mb-1 flex items-center gap-2 border-b border-[var(--line-soft)] bg-[var(--panel-strong)] px-3 py-2.5 backdrop-blur-md sm:hidden">
      {canGoBack ? (
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-main)] active:bg-white/40"
          aria-label="Volver"
        >
          <BackIcon />
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenDrawer}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-main)] active:bg-white/40"
          aria-label="Abrir menú"
        >
          <MenuIcon />
        </button>
      )}

      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--text-soft)]">
          {currentFolderName ? "Carpeta" : "Biblioteca"}
        </p>
        <h1 className="truncate text-base font-semibold text-[var(--text-main)]">
          {currentFolderName || "Inicio"}
        </h1>
      </div>

      <button
        type="button"
        onClick={onOpenSearch}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-main)] active:bg-white/40"
        aria-label="Buscar"
      >
        <SearchIcon />
      </button>

      <NotificationsBell />

      {/* Avatar al final solo cuando hay back; en home el menu ya está al inicio */}
      {canGoBack && (
        <button
          type="button"
          onClick={onOpenDrawer}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)] active:bg-white/40"
          aria-label="Abrir menú"
        >
          <span className="text-sm font-bold">
            {(user?.username || "?").slice(0, 1).toUpperCase()}
          </span>
        </button>
      )}
    </header>
  );
}

export default MobileTopBar;
