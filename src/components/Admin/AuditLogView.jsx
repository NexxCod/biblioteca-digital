import React, { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import auditLogService from "../../services/auditLogService";

const ACTION_LABELS = {
  upload: "Subida",
  add_link: "Enlace agregado",
  approve: "Aprobación",
  reject: "Rechazo",
  delete_file: "Archivo eliminado",
  delete_folder: "Carpeta eliminada",
  move_file: "Archivo movido",
  move_folder: "Carpeta movida",
  update_file: "Archivo actualizado",
  update_folder: "Carpeta actualizada",
  create_folder: "Carpeta creada",
  update_settings: "Configuración",
};

const ACTION_COLORS = {
  upload: "bg-blue-100 text-blue-800",
  add_link: "bg-blue-100 text-blue-800",
  approve: "bg-green-100 text-green-800",
  reject: "bg-red-100 text-red-800",
  delete_file: "bg-red-100 text-red-800",
  delete_folder: "bg-red-100 text-red-800",
  move_file: "bg-yellow-100 text-yellow-800",
  move_folder: "bg-yellow-100 text-yellow-800",
  update_file: "bg-gray-100 text-gray-800",
  update_folder: "bg-gray-100 text-gray-800",
  create_folder: "bg-emerald-100 text-emerald-800",
  update_settings: "bg-purple-100 text-purple-800",
};

function AuditLogView() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    totalItems: 0,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    action: "",
    targetType: "",
    dateFrom: "",
    dateTo: "",
    page: 1,
  });

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data = await auditLogService.listAuditLogs({
        ...filters,
        limit: 30,
      });
      setItems(data.items || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, totalItems: 0 });
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || "Error obteniendo log."
      );
    } finally {
      setIsLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const setFilter = (patch) => setFilters((p) => ({ ...p, ...patch, page: 1 }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold text-[var(--text-main)]">
          Registro de actividad
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={filters.action}
            onChange={(e) => setFilter({ action: e.target.value })}
            className="app-select"
          >
            <option value="">Todas las acciones</option>
            {Object.entries(ACTION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={filters.targetType}
            onChange={(e) => setFilter({ targetType: e.target.value })}
            className="app-select"
          >
            <option value="">Todos los objetos</option>
            <option value="file">Archivo</option>
            <option value="folder">Carpeta</option>
            <option value="settings">Configuración</option>
          </select>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilter({ dateFrom: e.target.value })}
            className="app-input"
            placeholder="Desde"
          />
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilter({ dateTo: e.target.value })}
            className="app-input"
            placeholder="Hasta"
          />
        </div>
      </div>

      {error && <p className="status-error">{error}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-soft)]">
            <tr>
              <th className="px-3 py-2">Fecha</th>
              <th className="px-3 py-2">Usuario</th>
              <th className="px-3 py-2">Acción</th>
              <th className="px-3 py-2">Objeto</th>
              <th className="px-3 py-2">Detalles</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-center text-[var(--text-muted)]">
                  Cargando...
                </td>
              </tr>
            )}
            {!isLoading && items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-4 text-center text-[var(--text-muted)]">
                  Sin eventos para los filtros seleccionados.
                </td>
              </tr>
            )}
            {items.map((item) => (
              <tr key={item._id} className="border-t border-[var(--line-soft)]">
                <td className="px-3 py-2 align-top text-xs text-[var(--text-muted)]">
                  {format(new Date(item.createdAt), "dd/MM/yyyy HH:mm")}
                </td>
                <td className="px-3 py-2 align-top">
                  <p className="font-medium text-[var(--text-main)]">
                    {item.actor?.username || item.actorUsername || "?"}
                  </p>
                  <p className="text-xs text-[var(--text-soft)]">
                    {item.actor?.email || item.actorEmail || ""}
                  </p>
                </td>
                <td className="px-3 py-2 align-top">
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-semibold ${
                      ACTION_COLORS[item.action] || "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {ACTION_LABELS[item.action] || item.action}
                  </span>
                </td>
                <td className="px-3 py-2 align-top">
                  <p className="text-sm text-[var(--text-main)]">
                    {item.targetName || "—"}
                  </p>
                  <p className="text-xs text-[var(--text-soft)]">{item.targetType}</p>
                </td>
                <td className="px-3 py-2 align-top text-xs text-[var(--text-muted)]">
                  {item.metadata && Object.keys(item.metadata).length > 0
                    ? renderMetadata(item.metadata)
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--text-muted)]">
          {pagination.totalItems} eventos
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              setFilters((p) => ({ ...p, page: Math.max(1, (p.page || 1) - 1) }))
            }
            disabled={isLoading || pagination.page <= 1}
            className="app-button-ghost"
          >
            Anterior
          </button>
          <span className="self-center text-xs text-[var(--text-muted)]">
            {pagination.page} / {pagination.totalPages}
          </span>
          <button
            type="button"
            onClick={() =>
              setFilters((p) => ({
                ...p,
                page: Math.min(pagination.totalPages, (p.page || 1) + 1),
              }))
            }
            disabled={isLoading || !pagination.hasNextPage}
            className="app-button-secondary"
          >
            Siguiente
          </button>
        </div>
      </div>
    </div>
  );
}

function renderMetadata(meta) {
  const parts = [];
  if (meta.fromFolder && meta.toFolder)
    parts.push(`movido de ${shortId(meta.fromFolder)} → ${shortId(meta.toFolder)}`);
  if (meta.fromParent !== undefined && meta.toParent !== undefined)
    parts.push(
      `padre: ${meta.fromParent ? shortId(meta.fromParent) : "raíz"} → ${
        meta.toParent ? shortId(meta.toParent) : "raíz"
      }`
    );
  if (meta.status) parts.push(`estado: ${meta.status}`);
  if (meta.size) parts.push(`${(meta.size / 1024 / 1024).toFixed(1)} MB`);
  if (meta.rejectionReason) parts.push(`motivo: ${meta.rejectionReason}`);
  if (meta.fileType) parts.push(meta.fileType);
  return parts.join(" · ") || JSON.stringify(meta);
}
function shortId(id) {
  return String(id || "").slice(-6);
}

export default AuditLogView;
