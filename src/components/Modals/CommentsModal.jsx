import React, { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import toast from "react-hot-toast";
import Modal from "../Modal";
import commentService from "../../services/commentService";
import { useAuth } from "../../contexts/AuthContext";

function CommentsModal({ file, onClose }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [content, setContent] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!file?._id) return;
    setIsLoading(true);
    setError("");
    try {
      const data = await commentService.listByFile(file._id);
      setItems(data || []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Error obteniendo comentarios."
      );
    } finally {
      setIsLoading(false);
    }
  }, [file]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;
    setIsSending(true);
    setError("");
    try {
      const created = await commentService.create(file._id, content);
      setItems((prev) => [...prev, created]);
      setContent("");
    } catch (err) {
      setError(err?.response?.data?.message || "Error al enviar.");
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Eliminar este comentario?")) return;
    try {
      await commentService.remove(id);
      setItems((prev) => prev.filter((c) => c._id !== id));
      toast.success("Comentario eliminado.");
    } catch (err) {
      toast.error(err?.response?.data?.message || "No se pudo eliminar.");
    }
  };

  if (!file) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Comentarios · ${file.filename}`}
    >
      <div className="space-y-4">
        <div className="max-h-[50vh] space-y-3 overflow-y-auto">
          {isLoading && (
            <p className="text-sm text-[var(--text-muted)]">Cargando...</p>
          )}
          {!isLoading && items.length === 0 && (
            <p className="text-sm text-[var(--text-muted)]">
              Aún no hay comentarios. Sé el primero.
            </p>
          )}
          {items.map((c) => {
            const canDelete =
              user?.role === "admin" ||
              String(c.author?._id) === String(user?._id);
            return (
              <div
                key={c._id}
                className="rounded-[14px] bg-white/80 px-3 py-2.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-main)]">
                      {c.author?.username || "—"}
                      <span className="ml-2 text-[10px] uppercase tracking-wide text-[var(--text-soft)]">
                        {c.author?.role}
                      </span>
                    </p>
                    <p className="text-[11px] text-[var(--text-soft)]">
                      {format(new Date(c.createdAt), "dd/MM/yyyy HH:mm")}
                    </p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(c._id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Eliminar
                    </button>
                  )}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-[var(--text-main)]">
                  {c.content}
                </p>
              </div>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-2">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={3}
            className="app-textarea"
            placeholder="Escribe un comentario..."
            maxLength={2000}
          />
          {error && <p className="status-error">{error}</p>}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSending || !content.trim()}
              className="app-button-primary"
            >
              {isSending ? "Enviando..." : "Comentar"}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export default CommentsModal;
