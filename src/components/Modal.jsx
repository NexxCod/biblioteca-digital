import React, { useEffect } from "react";

function Modal({ isOpen, onClose, title, children }) {
  useEffect(() => {
    if (!isOpen) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex h-full w-full items-start justify-center overflow-y-auto bg-[rgba(24,49,45,0.32)] px-3 py-4 backdrop-blur-sm sm:items-center sm:px-4 sm:py-6"
      onClick={handleBackdropClick}
    >
      <div className="glass-panel relative mx-auto my-auto w-full max-w-xl rounded-[20px] border border-white/60 p-4 shadow-2xl sm:rounded-[28px] sm:p-6">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--line-soft)] pb-3 sm:pb-4">
          <h3 className="truncate text-lg text-[var(--text-main)] sm:text-2xl">
            {title}
          </h3>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="shrink-0 rounded-full bg-white/70 p-2 text-[var(--text-muted)] hover:bg-white hover:text-[var(--text-main)]"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
        <div className="mt-4 sm:mt-5">{children}</div>
      </div>
    </div>
  );
}

export default Modal;
