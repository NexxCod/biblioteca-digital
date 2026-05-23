import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import statsService from "../../services/statsService";

const PIE_COLORS = [
  "#3b6f63",
  "#b84532",
  "#c98a45",
  "#5b6f8b",
  "#7a4a17",
  "#355f63",
  "#5b6f68",
  "#236158",
  "#1f4a87",
  "#8b4f2e",
];

const Kpi = ({ label, value }) => (
  <div className="rounded-[18px] bg-white px-4 py-4 shadow-sm">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-soft)]">
      {label}
    </p>
    <p className="mt-2 text-2xl font-semibold text-[var(--text-main)]">
      {value}
    </p>
  </div>
);

function DashboardOverview() {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const stats = await statsService.fetchOverview();
      setData(stats);
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || "Error obteniendo estadísticas."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (isLoading && !data) {
    return (
      <p className="text-sm text-[var(--text-muted)]">Cargando dashboard...</p>
    );
  }
  if (error && !data) {
    return <p className="status-error">{error}</p>;
  }
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-[var(--text-main)]">Resumen</h3>
        <button
          type="button"
          onClick={load}
          disabled={isLoading}
          className="app-button-ghost"
        >
          {isLoading ? "Actualizando..." : "Actualizar"}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Archivos" value={data.totals?.files ?? 0} />
        <Kpi label="Carpetas" value={data.totals?.folders ?? 0} />
        <Kpi label="Usuarios verificados" value={data.totals?.usersVerified ?? 0} />
        <Kpi label="Accesos (30d)" value={data.totals?.accessLast30d ?? 0} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[20px] bg-white/85 p-4 shadow-sm">
          <h4 className="mb-3 text-sm font-semibold text-[var(--text-main)]">
            Subidas por mes (últimos 12)
          </h4>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.uploadsByMonth || []}>
                <XAxis dataKey="label" fontSize={10} stroke="#7b8a83" />
                <YAxis allowDecimals={false} fontSize={11} stroke="#7b8a83" />
                <Tooltip />
                <Bar dataKey="count" fill="#3b6f63" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-[20px] bg-white/85 p-4 shadow-sm">
          <h4 className="mb-3 text-sm font-semibold text-[var(--text-main)]">
            Distribución por tipo de archivo
          </h4>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.filesByType || []}
                  dataKey="count"
                  nameKey="type"
                  outerRadius={80}
                  label={(entry) => entry.type}
                >
                  {(data.filesByType || []).map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[20px] bg-white/85 p-4 shadow-sm">
          <h4 className="mb-3 text-sm font-semibold text-[var(--text-main)]">
            Top uploaders
          </h4>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-soft)]">
              <tr>
                <th className="py-1">Usuario</th>
                <th className="py-1 text-right">Archivos</th>
              </tr>
            </thead>
            <tbody>
              {(data.topUploaders || []).map((u) => (
                <tr key={String(u.userId)} className="border-t border-[var(--line-soft)]">
                  <td className="py-1.5">
                    <p className="font-medium text-[var(--text-main)]">
                      {u.username || "—"}
                    </p>
                    <p className="text-xs text-[var(--text-soft)]">{u.email}</p>
                  </td>
                  <td className="py-1.5 text-right font-semibold">{u.count}</td>
                </tr>
              ))}
              {!data.topUploaders?.length && (
                <tr>
                  <td colSpan={2} className="py-3 text-center text-[var(--text-muted)]">
                    Sin datos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="rounded-[20px] bg-white/85 p-4 shadow-sm">
          <h4 className="mb-3 text-sm font-semibold text-[var(--text-main)]">
            Archivos más vistos
          </h4>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-soft)]">
              <tr>
                <th className="py-1">Archivo</th>
                <th className="py-1 text-right">Vistas</th>
                <th className="py-1 text-right">Desc.</th>
              </tr>
            </thead>
            <tbody>
              {(data.topFiles || []).map((f) => (
                <tr key={String(f._id)} className="border-t border-[var(--line-soft)]">
                  <td className="py-1.5">
                    <p className="line-clamp-1 font-medium text-[var(--text-main)]">
                      {f.filename}
                    </p>
                    <p className="text-xs text-[var(--text-soft)]">{f.fileType}</p>
                  </td>
                  <td className="py-1.5 text-right">{f.viewCount || 0}</td>
                  <td className="py-1.5 text-right">{f.downloadCount || 0}</td>
                </tr>
              ))}
              {!data.topFiles?.length && (
                <tr>
                  <td colSpan={3} className="py-3 text-center text-[var(--text-muted)]">
                    Aún no hay datos de uso.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}

export default DashboardOverview;
