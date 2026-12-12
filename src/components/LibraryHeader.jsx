import React from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import NotificationsBell from "./NotificationsBell";
import Icono from "./Icono";
import { useTheme } from "../hooks/useTheme";
import { PREINFORME_URL, HAY_PREINFORME } from "../utils/preinforme";

// El atajo de búsqueda, dicho como lo escribe cada sistema.
const ATAJO =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "")
    ? "⌘K"
    : "Ctrl K";

const abrirBusqueda = () => {
  if (typeof window !== "undefined" && typeof window.__openSearch === "function") {
    window.__openSearch();
  }
};

/**
 * La barra superior de escritorio (en el teléfono manda MobileTopBar): la
 * marca a la izquierda y, a la derecha, buscar, recientes, la vuelta a
 * Preinforme, avisos, tema y la cuenta. Vidrio con el espectro debajo, como
 * la de Preinforme Analytics. El título y las acciones de la carpeta van en
 * la página (LibraryPageHeading), no aquí.
 */
function LibraryHeader({ user, logout }) {
  const { resolved, toggle: toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const enColecciones = pathname === "/colecciones" || pathname.startsWith("/folder/");
  const ordena = user?.role === "admin" || user?.role === "docente";
  const inicial = (user?.username || "?").slice(0, 1).toUpperCase();

  const enlaceNav = ({ isActive }) =>
    `inline-flex min-h-[40px] items-center gap-2 rounded-ctl px-3 text-sm font-semibold transition-colors ${
      isActive ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-surface-2 hover:text-ink"
    }`;

  return (
    <header className="topbar hidden md:block">
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-6 py-2.5">
        <Link
          to="/"
          className="mr-2 flex items-center gap-2.5 rounded-ctl text-ink no-underline"
          aria-label="Biblioteca digital: ir al inicio"
        >
          <span className="marca">
            <Icono nombre="carpeta" tamano={17} />
          </span>
          <span className="hidden leading-tight 2xl:block">
            <span className="block font-display text-[16px] font-bold tracking-tight">Biblioteca</span>
            <span className="block text-[11px] font-medium text-muted">Imagenología</span>
          </span>
        </Link>

        <nav aria-label="Secciones" className="flex items-center gap-1">
          <NavLink
            to="/"
            title="Estantes"
            className={() =>
              enlaceNav({ isActive: pathname === "/" || pathname.startsWith("/estante/") })
            }
          >
            <Icono nombre="estante" />
            <span className="sr-only xl:not-sr-only">Estantes</span>
          </NavLink>
          <NavLink to="/colecciones" className={() => enlaceNav({ isActive: enColecciones })} title="Colecciones">
            <Icono nombre="carpeta" />
            <span className="sr-only xl:not-sr-only">Colecciones</span>
          </NavLink>
          <NavLink to="/recent" className={enlaceNav} title="Recientes">
            <Icono nombre="estrella" />
            <span className="sr-only xl:not-sr-only">Recientes</span>
          </NavLink>
          {ordena && (
            <NavLink to="/orden" className={enlaceNav} title="Orden">
              <Icono nombre="ordenar" />
              <span className="sr-only xl:not-sr-only">Orden</span>
            </NavLink>
          )}
          {user?.role === "admin" && (
            <NavLink to="/admin/overview" className={enlaceNav} title="Administración">
              <Icono nombre="ajustes" />
              <span className="sr-only xl:not-sr-only">Administración</span>
            </NavLink>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={abrirBusqueda}
            className="flex min-h-[40px] items-center gap-2 rounded-ctl border border-rule bg-surface-2 px-3 text-left text-sm text-muted transition-colors hover:border-field-border hover:text-ink 2xl:w-[280px]"
            aria-keyshortcuts="Control+K Meta+K"
          >
            <Icono nombre="buscar" />
            <span className="flex-1 truncate">
              Buscar<span className="hidden 2xl:inline"> en la biblioteca</span>
            </span>
            <kbd className="kbd hidden xl:inline">{ATAJO}</kbd>
          </button>

          {/* Vuelta a la otra mitad de la plataforma: se entra aquí desde el
              menú de Preinforme Analytics y sin esto no había puerta de
              regreso (con la biblioteca en otra pestaña, ni siquiera servía
              el «atrás»). Es un <a> para poder abrirlo en otra pestaña, y
              dice su nombre completo: «Volver» es la navegación de carpetas. */}
          {HAY_PREINFORME && (
            <a
              href={PREINFORME_URL}
              className="app-button-secondary !px-3 text-[13px]"
              title="Volver a la plataforma de preinformes"
            >
              <Icono nombre="preinforme" />
              <span className="hidden 2xl:inline">Preinforme Analytics</span>
              <span className="hidden xl:inline 2xl:hidden">Preinforme</span>
              <span className="sr-only xl:hidden">Preinforme Analytics</span>
            </a>
          )}

          <NotificationsBell />

          <button
            type="button"
            onClick={toggleTheme}
            className="icon-btn"
            aria-label={resolved === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            title={resolved === "dark" ? "Modo claro" : "Modo oscuro"}
          >
            <Icono nombre={resolved === "dark" ? "sol" : "luna"} tamano={18} />
          </button>

          <Link
            to="/profile"
            className="flex min-h-[40px] items-center gap-2 rounded-ctl py-1 pl-1 pr-2 text-ink no-underline transition-colors hover:bg-surface-2"
            title={user?.email ? `Mi perfil (${user.email})` : "Mi perfil"}
          >
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft font-display text-sm font-bold text-accent-ink"
              aria-hidden="true"
            >
              {inicial}
            </span>
            <span className="hidden max-w-[140px] truncate text-sm font-semibold 2xl:inline">
              {user?.username || "Mi perfil"}
            </span>
            <span className="solo-lector 2xl:hidden">Mi perfil</span>
          </Link>

          <button
            type="button"
            onClick={logout}
            className="icon-btn icon-btn-plain"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <Icono nombre="salir" tamano={18} />
          </button>
        </div>
      </div>
    </header>
  );
}

export default LibraryHeader;
