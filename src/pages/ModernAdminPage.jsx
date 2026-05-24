import React from "react";
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import UserManagement from "../components/Admin/UserManagement";
import GroupManagement from "../components/Admin/GroupManagement";
import TagManagement from "../components/Admin/TagManagement";
import GoogleDriveIntegration from "../components/Admin/GoogleDriveIntegration";
import PendingApprovalsManagement from "../components/Admin/PendingApprovalsManagement";
import SystemSettings from "../components/Admin/SystemSettings";
import AuditLogView from "../components/Admin/AuditLogView";
import CommunicationsPanel from "../components/Admin/CommunicationsPanel";
import DashboardOverview from "../components/Admin/DashboardOverview";
import FileAccessLogView from "../components/Admin/FileAccessLogView";
import AnnouncementsManagement from "../components/Admin/AnnouncementsManagement";

const tabs = [
  { to: "/admin/overview", label: "Resumen", description: "Métricas y uso de la biblioteca." },
  { to: "/admin/users", label: "Usuarios", description: "Accesos, roles y grupos." },
  { to: "/admin/groups", label: "Grupos", description: "Organización y visibilidad." },
  { to: "/admin/tags", label: "Etiquetas", description: "Clasificación y búsqueda." },
  { to: "/admin/pending", label: "Aprobaciones", description: "Archivos pendientes de revisión." },
  { to: "/admin/announcements", label: "Anuncios", description: "Banner para la página de inicio." },
  { to: "/admin/communications", label: "Comunicaciones", description: "Enviar correos a usuarios." },
  { to: "/admin/access", label: "Accesos", description: "Quién abrió qué archivo." },
  { to: "/admin/audit", label: "Actividad", description: "Registro de eventos del sistema." },
  { to: "/admin/settings", label: "Configuración", description: "Reglas de subida y políticas." },
  { to: "/admin/integrations", label: "Integraciones", description: "Google Drive y servicios externos." },
];

function ModernAdminPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (isAuthLoading) {
    return (
      <div className="page-shell flex min-h-screen items-center justify-center">
        <div className="glass-panel rounded-[28px] px-8 py-6">Cargando administración...</div>
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="page-shell">
        <div className="status-error">
          Acceso denegado. Esta sección solo está disponible para administración.
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <div className="space-y-6">
        <section className="glass-panel rounded-[30px] px-6 py-6 sm:px-7">
          <div className="flex items-center justify-between gap-3">
            <span className="eyebrow">Administración</span>
            <button
              type="button"
              onClick={() => navigate("/")}
              className="app-button-ghost"
              aria-label="Volver a la biblioteca"
            >
              ← Biblioteca
            </button>
          </div>
          <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="section-title text-[var(--text-main)]">
                Panel de control más claro y menos burocrático
              </h1>
              <p className="mt-2 max-w-3xl text-sm text-[var(--text-muted)]">
                El objetivo aquí no es solo gestionar datos, sino hacerlo con menos fricción visual y mejor jerarquía entre tablas, formularios y acciones.
              </p>
            </div>
            <div className="rounded-[24px] bg-white/70 px-5 py-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--text-soft)]">
                Sesión actual
              </p>
              <p className="mt-3 text-lg font-semibold text-[var(--text-main)]">
                {user.username}
              </p>
              <p className="text-sm text-[var(--text-muted)]">{user.email}</p>
            </div>
          </div>
        </section>

        <section className="soft-panel rounded-[30px] p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {tabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  [
                    "rounded-[24px] border px-5 py-4",
                    isActive
                      ? "border-[var(--brand)] bg-[var(--brand)] text-white shadow-lg"
                      : "border-[var(--line-soft)] bg-white/70 text-[var(--text-main)] shadow-sm",
                  ].join(" ")
                }
              >
                <p className="text-lg font-semibold">{tab.label}</p>
                <p
                  className={`mt-1 text-sm ${
                    location.pathname === tab.to ? "text-white/78" : "text-[var(--text-muted)]"
                  }`}
                >
                  {tab.description}
                </p>
              </NavLink>
            ))}
          </div>
        </section>

        <section className="soft-panel rounded-[30px] p-5 sm:p-6">
          <Routes>
            <Route path="/" element={<Navigate to="/admin/overview" replace />} />
            <Route path="overview" element={<DashboardOverview />} />
            <Route path="users" element={<UserManagement />} />
            <Route path="groups" element={<GroupManagement />} />
            <Route path="tags" element={<TagManagement />} />
            <Route path="pending" element={<PendingApprovalsManagement />} />
            <Route path="announcements" element={<AnnouncementsManagement />} />
            <Route path="communications" element={<CommunicationsPanel />} />
            <Route path="access" element={<FileAccessLogView />} />
            <Route path="audit" element={<AuditLogView />} />
            <Route path="settings" element={<SystemSettings />} />
            <Route path="integrations" element={<GoogleDriveIntegration />} />
          </Routes>
        </section>
      </div>
    </div>
  );
}

export default ModernAdminPage;
