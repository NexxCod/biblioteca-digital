import React, { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import statsService from "../../services/statsService";

const ACTION_LABELS = {
  view: "Apertura",
  preview: "Vista previa",
  download: "Descarga",
  open_link: "Enlace",
};

const ACTION_COLORS = {
  view: "bg-blue-100 text-blue-800",
  preview: "bg-emerald-100 text-emerald-800",
  download: "bg-amber-100 text-amber-800",
  open_link: "bg-purple-100 text-purple-800",
};

function FileAccessLogView() {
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
    dateFrom: "",
    dateTo: "",
    page: 1,
  });

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data = await statsService.listAccessLog({ ...filters, limit: 30 });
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
          Accesos a archivos
        </h3>
        <p className="text-sm text-[var(--text-muted)]">
          Quién abrió qué archivo y cuándo. Los accesos repetidos del mismo
          usuario al mismo archivo dentro de una hora se cuentan una sola vez.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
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
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilter({ dateFrom: e.target.value })}
            className="app-input"
          />
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilter({ dateTo: e.target.value })}
            className="app-input"
          />
        </div>
      </div>

      {error && <p className="status-error">{error}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-soft)]">
            <tr>
              <th className="px-2 py-2">Fecha</th>
              <th className="px-2 py-2">Usuario</th>
              <th className="px-2 py-2">Acción</th>
              <th className="px-2 py-2">Archivo</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-2 py-3 text-center text-[var(--text-muted)]">
                  Cargando...
                </td>
              </tr>
            )}
            {!isLoading && items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-2 py-3 text-center text-[var(--text-muted)]">
                  Sin registros para los filtros aplicados.
                </td>
              </tr>
            )}
            {items.map((it) => (
              <tr key={it._id} className="border-t border-[var(--line-soft)]">
                <td className="px-2 py-2 text-xs text-[var(--text-muted)]">
                  {format(new Date(it.createdAt), "dd/MM/yyyy HH:mm")}
                </td>
                <td className="px-2 py-2">
                  <p className="font-medium text-[var(--text-main)]">
                    {it.user?.username || "—"}
                  </p>
                  <p className="text-xs text-[var(--text-soft)]">{it.user?.email}</p>
                </td>
                <td className="px-2 py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      ACTION_COLORS[it.action] || "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {ACTION_LABELS[it.action] || it.action}
                  </span>
                </td>
                <td className="px-2 py-2">
                  <p className="font-medium text-[var(--text-main)]">
                    {it.file?.filename || "—"}
                  </p>
                  <p className="text-xs text-[var(--text-soft)]">
                    {it.file?.fileType}
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--text-muted)]">
          {pagination.totalItems} registros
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

export default FileAccessLogView;
