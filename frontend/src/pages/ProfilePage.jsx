import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ChangePasswordForm from "../components/Profile/ChangePasswordForm";
import { useAuth } from "../contexts/AuthContext";
import aportesService from "../services/aportesService";
import Icono from "../components/Icono";

const LogoutIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
  </svg>
);

const BackIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M17 10a1 1 0 0 1-1 1H6.4l2.3 2.3a1 1 0 1 1-1.4 1.4l-4-4a1 1 0 0 1 0-1.4l4-4a1 1 0 1 1 1.4 1.4L6.4 9H16a1 1 0 0 1 1 1Z" clipRule="evenodd" />
  </svg>
);

const formatDate = (dateString) => {
  if (!dateString) return "N/A";
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString("es-CL", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch (error) {
    console.error("Error formateando fecha:", error);
    return dateString;
  }
};

const InfoRow = ({ label, value }) => (
  <div className="rounded-card bg-card px-4 py-4">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">
      {label}
    </p>
    <p className="mt-2 text-sm font-semibold text-ink">{value}</p>
  </div>
);

/**
 * «Mis aportes»: cuántos archivos subí y cuántas veces los abrieron otras
 * personas. Es solo de quien mira su propio perfil: sin rankings ni
 * comparaciones con nadie (contrato de adopción, sección 5).
 */
function MisAportes() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelado = false;
    aportesService
      .misAportes()
      .then((d) => {
        if (!cancelado) setDatos(d);
      })
      .catch(() => {
        if (!cancelado) setError(true);
      });
    return () => {
      cancelado = true;
    };
  }, []);

  const cifra = (valor, rotulo, detalle) => (
    <div className="rounded-card border border-line bg-card px-4 py-4">
      <p className="rotulo">{rotulo}</p>
      <p className="mt-1 font-display text-[28px] font-bold leading-none text-ink tabular-nums">{valor}</p>
      {detalle && <p className="mt-1.5 text-xs text-muted">{detalle}</p>}
    </div>
  );

  return (
    <section className="soft-panel rounded-card p-5 sm:p-6" aria-labelledby="mis-aportes-titulo">
      <div className="mb-5 border-b border-line pb-4">
        <h2 id="mis-aportes-titulo" className="text-xl text-ink">Mis aportes</h2>
        <p className="mt-1 text-sm text-muted">
          Lo que compartiste y cuánto se ha usado. Solo tú ves estas cifras.
        </p>
      </div>
      {error ? (
        <p className="status-error" role="alert">
          No se pudieron cargar tus aportes. Inténtalo más tarde.
        </p>
      ) : !datos ? (
        <p className="flex items-center gap-2 text-sm text-muted" role="status">
          <span className="spinner" aria-hidden="true" />
          Contando tus aportes…
        </p>
      ) : datos.archivosSubidos === 0 ? (
        <div className="empty-state">
          <p className="es-title">Todavía no has subido material</p>
          <p className="es-hint">
            Cuando compartas una clase, un paper o un caso, aquí verás cuántas veces lo abrieron.
          </p>
          <Link to="/subir" className="app-button-secondary mt-4">
            <Icono nombre="subir" />
            Subir material
          </Link>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          {cifra(datos.archivosSubidos, datos.archivosSubidos === 1 ? "Archivo subido" : "Archivos subidos")}
          {cifra(
            datos.aperturas,
            "Veces que se abrieron",
            `Sin contar tus propias aperturas.${datos.descargas ? ` Además, ${datos.descargas} ${datos.descargas === 1 ? "descarga" : "descargas"}.` : ""}`
          )}
          {cifra(datos.aperturasEsteMes, "Aperturas este mes")}
        </div>
      )}
    </section>
  );
}

function ProfilePage() {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (isLoading) {
    return (
      <div className="page-shell flex min-h-screen items-center justify-center">
        <div className="glass-panel rounded-card px-8 py-6">Cargando perfil...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="page-shell">
        <div className="status-error">Usuario no encontrado. Debes iniciar sesión.</div>
      </div>
    );
  }

  const groupNames =
    user.groups && user.groups.length > 0
      ? user.groups.map((group) => group.name).join(", ")
      : "Ninguno";

  return (
    <div className="page-shell">
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="glass-panel rounded-card px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="eyebrow">Perfil</span>
              <h1 className="mt-3 text-[1.8rem] text-ink">Mi cuenta</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/" className="app-button-ghost">
                <BackIcon />
                Volver
              </Link>
              <button onClick={handleLogout} className="app-button-ghost !text-danger">
                <LogoutIcon />
                Salir
              </button>
            </div>
          </div>
        </section>

        <section className="soft-panel rounded-card p-5 sm:p-6">
          <div className="mb-5 border-b border-line pb-4">
            <h2 className="text-xl text-ink">Información de la cuenta</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <InfoRow label="Usuario" value={user.username} />
            <InfoRow label="Correo" value={user.email} />
            <InfoRow label="Rol" value={user.role} />
            <InfoRow label="Grupos" value={groupNames} />
            <InfoRow label="Miembro desde" value={formatDate(user.createdAt)} />
          </div>
        </section>

        <MisAportes />

        <ChangePasswordForm />
      </div>
    </div>
  );
}

export default ProfilePage;
