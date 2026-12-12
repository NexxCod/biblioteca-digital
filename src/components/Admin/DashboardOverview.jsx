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
import { useTheme } from "../../hooks/useTheme";

// La paleta de los gráficos de Preinforme Analytics (public/app.js): el verde
// de la marca primero, validada para daltonismo y contraste con la tarjeta
// de cada tema. El orden es fijo: el color sigue a la serie.
const PALETTE_LIGHT = ["#0E9A80", "#C77C00", "#D4568C", "#008300", "#6250D6", "#E34948", "#2A78D6", "#EB6834"];
const PALETTE_DARK = ["#199E70", "#C98500", "#D55181", "#0CA30C", "#9085E9", "#E66767", "#3987E5", "#D95926"];

const Kpi = ({ label, value }) => (
  <div className="card !p-4">
    <p className="rotulo">
      {label}
    </p>
    <p className="mt-2 font-display text-[32px] font-bold leading-none tracking-tight text-ink tabular-nums">
      {value}
    </p>
  </div>
);

function DashboardOverview() {
  const { resolved } = useTheme();
  const PIE_COLORS = resolved === "dark" ? PALETTE_DARK : PALETTE_LIGHT;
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
      <p className="text-sm text-muted">Cargando dashboard...</p>
    );
  }
  if (error && !data) {
    return <p className="status-error">{error}</p>;
  }
  if (!data) return null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-ink">Resumen</h3>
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
        <section className="rounded-card bg-card p-4 shadow-sm">
          <h4 className="mb-3 text-sm font-semibold text-ink">
            Subidas por mes (últimos 12)
          </h4>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.uploadsByMonth || []}>
                <XAxis dataKey="label" fontSize={10} stroke="var(--muted)" />
                <YAxis allowDecimals={false} fontSize={11} stroke="var(--muted)" />
                <Tooltip />
                <Bar dataKey="count" fill={PIE_COLORS[0]} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-card bg-card p-4 shadow-sm">
          <h4 className="mb-3 text-sm font-semibold text-ink">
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
        <section className="rounded-card bg-card p-4 shadow-sm">
          <h4 className="mb-3 text-sm font-semibold text-ink">
            Top uploaders
          </h4>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="py-1">Usuario</th>
                <th className="py-1 text-right">Archivos</th>
              </tr>
            </thead>
            <tbody>
              {(data.topUploaders || []).map((u) => (
                <tr key={String(u.userId)} className="border-t border-line">
                  <td className="py-1.5">
                    <p className="font-medium text-ink">
                      {u.username || "—"}
                    </p>
                    <p className="text-xs text-muted">{u.email}</p>
                  </td>
                  <td className="py-1.5 text-right font-semibold">{u.count}</td>
                </tr>
              ))}
              {!data.topUploaders?.length && (
                <tr>
                  <td colSpan={2} className="py-3 text-center text-muted">
                    Sin datos.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="rounded-card bg-card p-4 shadow-sm">
          <h4 className="mb-3 text-sm font-semibold text-ink">
            Archivos más vistos
          </h4>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="py-1">Archivo</th>
                <th className="py-1 text-right">Vistas</th>
                <th className="py-1 text-right">Desc.</th>
              </tr>
            </thead>
            <tbody>
              {(data.topFiles || []).map((f) => (
                <tr key={String(f._id)} className="border-t border-line">
                  <td className="py-1.5">
                    <p className="line-clamp-1 font-medium text-ink">
                      {f.filename}
                    </p>
                    <p className="text-xs text-muted">{f.fileType}</p>
                  </td>
                  <td className="py-1.5 text-right">{f.viewCount || 0}</td>
                  <td className="py-1.5 text-right">{f.downloadCount || 0}</td>
                </tr>
              ))}
              {!data.topFiles?.length && (
                <tr>
                  <td colSpan={3} className="py-3 text-center text-muted">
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
