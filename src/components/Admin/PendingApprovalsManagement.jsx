import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import fileService from "../../services/fileService";
import { format } from "date-fns";

function PendingApprovalsManagement() {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [actionState, setActionState] = useState({});
  const [rejectionDialog, setRejectionDialog] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data = await fileService.listPendingFiles();
      setItems(data.items || []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Error obteniendo pendientes."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async (id) => {
    setActionState((prev) => ({ ...prev, [id]: "approving" }));
    try {
      await fileService.approveFile(id);
      setItems((prev) => prev.filter((it) => it._id !== id));
    } catch (err) {
      toast.error(err?.response?.data?.message || "No se pudo aprobar.");
    } finally {
      setActionState((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const openRejection = (item) => {
    setRejectionDialog(item);
    setRejectionReason("");
  };

  const confirmReject = async () => {
    if (!rejectionDialog) return;
    const id = rejectionDialog._id;
    setActionState((prev) => ({ ...prev, [id]: "rejecting" }));
    try {
      await fileService.rejectFile(id, rejectionReason);
      setItems((prev) => prev.filter((it) => it._id !== id));
      setRejectionDialog(null);
      setRejectionReason("");
    } catch (err) {
      toast.error(err?.response?.data?.message || "No se pudo rechazar.");
    } finally {
      setActionState((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-[var(--text-main)]">
          Archivos pendientes de aprobación
        </h3>
        <button
          type="button"
          onClick={load}
          disabled={isLoading}
          className="app-button-ghost"
        >
          {isLoading ? "Actualizando..." : "Actualizar"}
        </button>
      </div>

      {error && <p className="status-error">{error}</p>}

      {!isLoading && items.length === 0 && (
        <p className="rounded-[20px] bg-white/70 px-5 py-6 text-center text-sm text-[var(--text-muted)]">
          No hay archivos pendientes.
        </p>
      )}

      <div className="space-y-3">
        {items.map((item) => (
          <div
            key={item._id}
            className="rounded-[20px] bg-white/85 px-4 py-4 shadow-sm"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--text-main)]">
                  {item.filename}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Subido por{" "}
                  <strong>
                    {item.uploadedBy?.username || "Desconocido"}
                  </strong>{" "}
                  · Carpeta:{" "}
                  <strong>{item.folder?.name || "—"}</strong> ·{" "}
                  {item.createdAt
                    ? format(new Date(item.createdAt), "dd/MM/yyyy HH:mm")
                    : ""}
                </p>
                {item.description && (
                  <p className="mt-1 text-xs text-[var(--text-soft)]">
                    {item.description}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {item.secureUrl && (
                  <a
                    href={item.secureUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="app-button-ghost"
                  >
                    Ver
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => openRejection(item)}
                  disabled={Boolean(actionState[item._id])}
                  className="app-button-ghost text-red-600"
                >
                  Rechazar
                </button>
                <button
                  type="button"
                  onClick={() => approve(item._id)}
                  disabled={Boolean(actionState[item._id])}
                  className="app-button-primary"
                >
                  {actionState[item._id] === "approving"
                    ? "Aprobando..."
                    : "Aprobar"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {rejectionDialog && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4"
          onClick={() => !actionState[rejectionDialog._id] && setRejectionDialog(null)}
        >
          <div
            className="glass-panel w-full max-w-md rounded-[24px] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-lg font-semibold text-[var(--text-main)]">
              Rechazar archivo
            </h4>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Indica el motivo del rechazo. El archivo se eliminará de Google
              Drive.
            </p>
            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              rows={3}
              className="app-textarea mt-3"
              placeholder="Motivo del rechazo (opcional)"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectionDialog(null)}
                disabled={Boolean(actionState[rejectionDialog._id])}
                className="app-button-ghost"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmReject}
                disabled={Boolean(actionState[rejectionDialog._id])}
                className="app-button-primary bg-red-600 hover:bg-red-700"
              >
                {actionState[rejectionDialog._id] === "rejecting"
                  ? "Rechazando..."
                  : "Confirmar rechazo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PendingApprovalsManagement;
