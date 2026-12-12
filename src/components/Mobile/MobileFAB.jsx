import React, { useEffect, useState } from "react";
import Icono from "../Icono";

function FabItem({ icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[48px] items-center gap-3 rounded-ctl border border-line bg-card py-2 pl-2 pr-4 text-sm font-semibold text-ink shadow-flotante active:scale-95"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-ctl bg-accent-soft text-accent-ink">
        <Icono nombre={icon} tamano={18} />
      </span>
      {label}
    </button>
  );
}

/**
 * El botón flotante del teléfono: «+» abre lo que se puede crear aquí.
 * «Subir archivos» además está a la vista en la cabecera de la carpeta.
 */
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

  // Cuando no hay nada que crear, no se muestra.
  if (!canCreateFolders && !inFolder) return null;

  // Si el usuario no puede crear carpetas y solo está en una carpeta,
  // sigue pudiendo subir/enlazar (es la lógica de upload del controller).
  const items = [
    inFolder && {
      key: "upload",
      label: "Subir archivos",
      icon: "subir",
      onClick: () => {
        setOpen(false);
        onUpload?.();
      },
    },
    inFolder && {
      key: "link",
      label: "Añadir enlace",
      icon: "enlace",
      onClick: () => {
        setOpen(false);
        onAddLink?.();
      },
    },
    canCreateFolders && {
      key: "folder",
      label: "Nueva carpeta",
      icon: "carpeta-mas",
      onClick: () => {
        setOpen(false);
        onCreateFolder?.();
      },
    },
  ].filter(Boolean);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 md:hidden">
      <div
        className={`absolute inset-0 bg-velo transition-opacity duration-200 ${
          open ? "pointer-events-auto opacity-100" : "opacity-0"
        }`}
        onClick={() => setOpen(false)}
      />

      <div
        className="pointer-events-none absolute right-4 flex flex-col items-end gap-3"
        style={{ bottom: "calc(20px + env(safe-area-inset-bottom, 0px))" }}
      >
        <div
          className={`flex flex-col items-end gap-2 transition-all duration-200 ${
            open
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none translate-y-3 opacity-0"
          }`}
        >
          {items.map((it) => (
            <FabItem key={it.key} icon={it.icon} label={it.label} onClick={it.onClick} />
          ))}
        </div>

        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-flotante transition-transform active:scale-95"
          style={{ backgroundImage: "var(--grad-boton)" }}
          aria-expanded={open}
          aria-label={open ? "Cerrar el menú de acciones" : "Crear o subir"}
        >
          <span className={`transition-transform duration-200 ${open ? "rotate-45" : ""}`}>
            <Icono nombre="mas" tamano={24} />
          </span>
        </button>
      </div>
    </div>
  );
}

export default MobileFAB;
