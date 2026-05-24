import React, { useEffect, useState } from "react";

function FabItem({ icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[var(--text-main)] shadow-lg active:scale-95"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
        {icon}
      </span>
      {label}
    </button>
  );
}

function MobileFAB({
  canCreateFolders,
  inFolder,
  onCreateFolder,
  onUpload,
  onAddLink,
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Cuando no hay nada que crear, no mostramos el FAB
  if (!canCreateFolders && !inFolder) return null;

  // Si el usuario no puede crear carpetas y solo está en una carpeta,
  // sigue pudiendo subir/enlazar (es la lógica de upload del controller).
  const showCreateFolder = canCreateFolders;
  const showUpload = inFolder;
  const showLink = inFolder;
  const items = [
    showUpload && {
      key: "upload",
      label: "Subir archivo",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 2a1 1 0 0 1 .7.3l3.5 3.5a1 1 0 1 1-1.4 1.4L11 5.4V13a1 1 0 1 1-2 0V5.4L7.2 7.2A1 1 0 0 1 5.8 5.8l3.5-3.5A1 1 0 0 1 10 2Z" />
          <path d="M3 15a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H4a1 1 0 0 1-1-1Z" />
        </svg>
      ),
      onClick: () => {
        setOpen(false);
        onUpload?.();
      },
    },
    showLink && {
      key: "link",
      label: "Añadir enlace",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
          <path d="M8.6 6.2a3 3 0 0 1 4.2 0 1 1 0 0 1-1.4 1.4 1 1 0 1 0-1.4 1.4 1 1 0 0 1-1.4 1.4 3 3 0 0 1 0-4.2Z" />
          <path d="M6.2 8.6a3 3 0 0 0 0 4.2 1 1 0 1 1-1.4 1.4 5 5 0 0 1 7.07-7.07 1 1 0 0 1-1.42 1.41A3 3 0 0 0 6.2 8.6Z" />
          <path d="M12.38 6.38a1 1 0 0 1 1.42 0 5 5 0 0 1-7.08 7.08 1 1 0 0 1 1.42-1.42 3 3 0 0 0 4.24-4.24 1 1 0 0 1 0-1.42Z" />
        </svg>
      ),
      onClick: () => {
        setOpen(false);
        onAddLink?.();
      },
    },
    showCreateFolder && {
      key: "folder",
      label: "Nueva carpeta",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
          <path d="M2 6a2 2 0 0 1 2-2h4l1.6 1.6A2 2 0 0 0 11.01 6H16a2 2 0 0 1 2 2v1.2a4.6 4.6 0 0 0-1-.11H4.2A3.2 3.2 0 0 0 1 12.29V6Z" />
          <path d="M2.6 11.1A1.6 1.6 0 0 0 1 12.7v2.7A2.6 2.6 0 0 0 3.6 18H17a2 2 0 0 0 2-2v-3.3a1.6 1.6 0 0 0-1.6-1.6H11v-1a1 1 0 1 0-2 0v1H8a1 1 0 1 0 0 2h1v1a1 1 0 1 0 2 0v-1h1a1 1 0 1 0 0-2h-1v-1h6.4a.6.6 0 0 1 .6.6V16a.6.6 0 0 1-.6.6H3.6A1.6 1.6 0 0 1 2 15.4v-2.7a.6.6 0 0 1 .6-.6H6a1 1 0 1 0 0-2H2.6Z" />
        </svg>
      ),
      onClick: () => {
        setOpen(false);
        onCreateFolder?.();
      },
    },
  ].filter(Boolean);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 md:hidden">
      {/* Backdrop cuando está abierto */}
      <div
        className={`absolute inset-0 bg-black/35 transition-opacity duration-200 ${
          open ? "pointer-events-auto opacity-100" : "opacity-0"
        }`}
        onClick={() => setOpen(false)}
      />

      <div className="pointer-events-none absolute bottom-5 right-4 flex flex-col items-end gap-3">
        <div
          className={`pointer-events-auto flex flex-col items-end gap-2 transition-all duration-200 ${
            open
              ? "translate-y-0 opacity-100"
              : "pointer-events-none translate-y-3 opacity-0"
          }`}
        >
          {items.map((it) => (
            <FabItem
              key={it.key}
              icon={it.icon}
              label={it.label}
              onClick={it.onClick}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition-transform active:scale-95"
          style={{
            background:
              "linear-gradient(135deg, var(--brand-bg, var(--brand)) 0%, #0d4f44 100%)",
          }}
          aria-expanded={open}
          aria-label={open ? "Cerrar menú de acciones" : "Crear nuevo"}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className={`h-6 w-6 transition-transform duration-200 ${
              open ? "rotate-45" : ""
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export default MobileFAB;
