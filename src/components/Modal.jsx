import React, { useEffect, useId } from "react";
import Icono from "./Icono";

function Modal({ isOpen, onClose, title, children }) {
  const tituloId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [isOpen]);

  // Esc cierra, como la búsqueda y los menús de la biblioteca.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex h-full w-full items-start justify-center overflow-y-auto bg-velo px-3 py-4 backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
      onClick={handleBackdropClick}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        className="relative mx-auto my-auto w-full max-w-xl rounded-card border border-line bg-card p-4 shadow-flotante sm:p-6"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3 sm:pb-4">
          <h2 id={tituloId} className="truncate text-lg font-bold text-ink sm:text-[22px]">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="icon-btn icon-btn-plain">
            <Icono nombre="cerrar" tamano={20} />
          </button>
        </div>
        <div className="mt-4 sm:mt-5">{children}</div>
      </div>
    </div>
  );
}

export default Modal;
