import React, { useEffect, useState } from "react";
import Modal from "../Modal";

const SCOPE_OPTIONS = [
  {
    value: false,
    label: "Solo esta carpeta",
    description:
      "Recibirás un aviso únicamente cuando se suba un archivo directamente dentro de esta carpeta.",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        className="h-5 w-5"
      >
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
      </svg>
    ),
  },
  {
    value: true,
    label: "Esta carpeta y todas sus subcarpetas",
    description:
      "Recibirás un aviso cuando se suba un archivo aquí o en cualquier carpeta anidada dentro de ésta.",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        className="h-5 w-5"
      >
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
        <path d="M7 11h10M7 15h6" />
      </svg>
    ),
  },
];

function BellIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className="h-7 w-7"
    >
      <path d="M12 3a6 6 0 0 0-6 6v4.4L4.3 16a1 1 0 0 0 .85 1.5h13.7A1 1 0 0 0 19.7 16L18 13.4V9a6 6 0 0 0-6-6Z" />
      <path d="M10 19a2 2 0 0 0 4 0" strokeLinecap="round" />
    </svg>
  );
}

function SubscribeFolderModal({
  folder,
  currentSubscription, // null si no está suscrito, sino { includeSubfolders }
  onSubscribe,
  onUnsubscribe,
  onClose,
}) {
  const isCurrentlySubscribed = Boolean(currentSubscription);
  const [includeSubfolders, setIncludeSubfolders] = useState(
    isCurrentlySubscribed
      ? Boolean(currentSubscription?.includeSubfolders)
      : false
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  // Sincroniza si cambia el target del modal (cambia folder)
  useEffect(() => {
    setIncludeSubfolders(
      isCurrentlySubscribed
        ? Boolean(currentSubscription?.includeSubfolders)
        : false
    );
    setError("");
  }, [folder, isCurrentlySubscribed, currentSubscription]);

  if (!folder) return null;

  const handleConfirm = async () => {
    setError("");
    setIsSaving(true);
    try {
      await onSubscribe(folder._id, includeSubfolders);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Error.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnsubscribe = async () => {
    setError("");
    setIsSaving(true);
    try {
      await onUnsubscribe(folder._id);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Error.");
    } finally {
      setIsSaving(false);
    }
  };

  const hasScopeChanged =
    isCurrentlySubscribed &&
    Boolean(currentSubscription?.includeSubfolders) !== includeSubfolders;

  return (
    <Modal
      isOpen
      onClose={isSaving ? () => {} : onClose}
      title={isCurrentlySubscribed ? "Gestionar suscripción" : "Seguir carpeta"}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
            <BellIcon />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              {folder.name}
            </p>
            <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
              {isCurrentlySubscribed
                ? "Ya estás siguiendo esta carpeta. Puedes cambiar el alcance o dejar de seguirla."
                : "Recibirás una notificación dentro de la app cuando se publique contenido nuevo. No se envía correo a menos que el resumen semanal esté activado en tu perfil."}
            </p>
          </div>
        </div>

        <fieldset
          className="space-y-2"
          aria-label="Alcance de la suscripción"
          disabled={isSaving}
        >
          <legend className="sr-only">Alcance</legend>
          {SCOPE_OPTIONS.map((opt) => {
            const selected = includeSubfolders === opt.value;
            return (
              <label
                key={String(opt.value)}
                className={`flex cursor-pointer items-start gap-3 rounded-[16px] border px-3.5 py-3 transition-colors ${
                  selected
                    ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                    : "border-[var(--line-soft)] bg-white hover:bg-white/80"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${
                    selected
                      ? "bg-[var(--brand)] text-white"
                      : "bg-[var(--surface-1)] text-[var(--text-muted)]"
                  }`}
                >
                  {opt.icon}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2">
                    <span
                      className={`text-sm font-semibold ${
                        selected ? "text-[var(--brand-strong)]" : "text-[var(--text-main)]"
                      }`}
                    >
                      {opt.label}
                    </span>
                    {isCurrentlySubscribed &&
                      Boolean(currentSubscription?.includeSubfolders) ===
                        opt.value && (
                        <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-soft)]">
                          actual
                        </span>
                      )}
                  </span>
                  <span className="mt-0.5 text-xs leading-5 text-[var(--text-muted)]">
                    {opt.description}
                  </span>
                </span>
                <input
                  type="radio"
                  name="subscription-scope"
                  className="sr-only"
                  checked={selected}
                  onChange={() => setIncludeSubfolders(opt.value)}
                />
                <span
                  aria-hidden
                  className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    selected
                      ? "border-[var(--brand)] bg-[var(--brand)]"
                      : "border-[var(--line-soft)] bg-white"
                  }`}
                >
                  {selected && (
                    <span className="h-2 w-2 rounded-full bg-white" />
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>

        {error && <p className="status-error">{error}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {isCurrentlySubscribed ? (
            <button
              type="button"
              onClick={handleUnsubscribe}
              disabled={isSaving}
              className="text-sm font-semibold text-red-600 hover:underline disabled:opacity-50"
            >
              Dejar de seguir
            </button>
          ) : (
            <span />
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="app-button-ghost"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={
                isSaving || (isCurrentlySubscribed && !hasScopeChanged)
              }
              className="app-button-primary"
              title={
                isCurrentlySubscribed && !hasScopeChanged
                  ? "Ya estás siguiendo con este alcance."
                  : undefined
              }
            >
              {isSaving
                ? "Guardando..."
                : isCurrentlySubscribed
                ? "Actualizar alcance"
                : "Seguir carpeta"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default SubscribeFolderModal;
