import React, { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import announcementService from "../../services/announcementService";
import RichTextEditor from "../RichTextEditor";

const VARIANTS = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Aviso" },
  { value: "success", label: "Éxito" },
];

const emptyDraft = {
  title: "",
  body: "",
  variant: "info",
  startsAt: "",
  endsAt: "",
  isActive: true,
};

function AnnouncementsManagement() {
  const [items, setItems] = useState([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await announcementService.listAll();
      setItems(data || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Error obteniendo anuncios.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (item) => {
    setEditingId(item._id);
    setDraft({
      title: item.title,
      body: item.body || "",
      variant: item.variant || "info",
      startsAt: item.startsAt
        ? new Date(item.startsAt).toISOString().slice(0, 16)
        : "",
      endsAt: item.endsAt
        ? new Date(item.endsAt).toISOString().slice(0, 16)
        : "",
      isActive: item.isActive !== false,
    });
  };

  const reset = () => {
    setEditingId(null);
    setDraft(emptyDraft);
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!draft.title.trim()) {
      setError("El título es obligatorio.");
      return;
    }
    setIsSaving(true);
    try {
      const payload = {
        title: draft.title.trim(),
        body: draft.body,
        variant: draft.variant,
        startsAt: draft.startsAt || null,
        endsAt: draft.endsAt || null,
        isActive: draft.isActive,
      };
      if (editingId) {
        await announcementService.update(editingId, payload);
        setSuccess("Anuncio actualizado.");
      } else {
        await announcementService.create(payload);
        setSuccess("Anuncio creado.");
      }
      reset();
      load();
    } catch (err) {
      setError(err?.response?.data?.message || "Error guardando anuncio.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Eliminar este anuncio?")) return;
    try {
      await announcementService.remove(id);
      load();
    } catch {
      /* noop */
    }
  };

  const toggleActive = async (item) => {
    try {
      await announcementService.update(item._id, { isActive: !item.isActive });
      load();
    } catch {
      /* noop */
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-semibold text-[var(--text-main)]">
          Anuncios
        </h3>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Banner visible en la página de inicio. Los usuarios pueden
          descartarlos individualmente.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-[20px] bg-white/80 p-4 shadow-sm"
      >
        <input
          type="text"
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          placeholder="Título"
          className="app-input"
          maxLength={200}
        />
        <RichTextEditor
          value={draft.body}
          onChange={(html) => setDraft({ ...draft, body: html })}
          placeholder="Contenido del anuncio (opcional)"
          minHeight={120}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={draft.variant}
            onChange={(e) => setDraft({ ...draft, variant: e.target.value })}
            className="app-select"
          >
            {VARIANTS.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
          <input
            type="datetime-local"
            value={draft.startsAt}
            onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })}
            className="app-input"
            placeholder="Inicio"
          />
          <input
            type="datetime-local"
            value={draft.endsAt}
            onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })}
            className="app-input"
            placeholder="Fin"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-[var(--text-main)]">
          <input
            type="checkbox"
            checked={draft.isActive}
            onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
          />
          Activo
        </label>
        {error && <p className="status-error">{error}</p>}
        {success && (
          <p className="rounded-[12px] bg-green-50 px-3 py-2 text-sm text-green-700">
            {success}
          </p>
        )}
        <div className="flex justify-end gap-2">
          {editingId && (
            <button type="button" onClick={reset} className="app-button-ghost">
              Cancelar edición
            </button>
          )}
          <button type="submit" disabled={isSaving} className="app-button-primary">
            {isSaving
              ? "Guardando..."
              : editingId
              ? "Actualizar anuncio"
              : "Crear anuncio"}
          </button>
        </div>
      </form>

      <div className="space-y-2">
        <h4 className="text-base font-semibold text-[var(--text-main)]">
          Existentes
        </h4>
        {isLoading && items.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">Cargando...</p>
        )}
        {!isLoading && items.length === 0 && (
          <p className="text-sm text-[var(--text-muted)]">Aún no hay anuncios.</p>
        )}
        {items.map((item) => (
          <div
            key={item._id}
            className="flex flex-wrap items-start justify-between gap-3 rounded-[14px] bg-white/85 px-4 py-3 shadow-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-semibold text-[var(--text-main)]">
                {item.title}
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    item.isActive
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-gray-200 text-gray-700"
                  }`}
                >
                  {item.isActive ? "Activo" : "Inactivo"}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] uppercase text-[var(--text-soft)]">
                  {item.variant}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-soft)]">
                {item.createdBy?.username || "—"} ·{" "}
                {format(new Date(item.createdAt), "dd/MM/yyyy HH:mm")}
                {item.startsAt && ` · desde ${format(new Date(item.startsAt), "dd/MM HH:mm")}`}
                {item.endsAt && ` · hasta ${format(new Date(item.endsAt), "dd/MM HH:mm")}`}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => toggleActive(item)}
                className="app-button-ghost"
              >
                {item.isActive ? "Desactivar" : "Activar"}
              </button>
              <button
                type="button"
                onClick={() => startEdit(item)}
                className="app-button-ghost"
              >
                Editar
              </button>
              <button
                type="button"
                onClick={() => handleDelete(item._id)}
                className="app-button-ghost text-red-600"
              >
                Eliminar
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default AnnouncementsManagement;
