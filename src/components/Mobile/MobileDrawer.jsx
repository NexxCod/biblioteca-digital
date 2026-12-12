import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../hooks/useTheme";
import Icono from "../Icono";
import { PREINFORME_URL, HAY_PREINFORME } from "../../utils/preinforme";

const ItemIcon = ({ nombre, tono = "bg-accent-soft text-accent-ink" }) => (
  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-ctl ${tono}`}>
    <Icono nombre={nombre} tamano={18} />
  </span>
);

const FILA =
  "flex min-h-[52px] w-full items-center gap-3 rounded-ctl px-3 py-2 text-left text-ink no-underline transition-colors hover:bg-surface-2 active:bg-surface-3";

function DrawerLink({ icon, label, hint, onClick }) {
  return (
    <button type="button" onClick={onClick} className={FILA}>
      <ItemIcon nombre={icon} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{label}</span>
        {hint && <span className="block truncate text-xs text-muted">{hint}</span>}
      </span>
    </button>
  );
}

function MobileDrawer({ open, onClose, user, onLogout }) {
  const navigate = useNavigate();
  const { resolved, toggle: toggleTheme } = useTheme();

  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const go = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <div
      className={`fixed inset-0 z-[55] transition-opacity duration-200 md:hidden ${
        open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
      }`}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="absolute inset-0 bg-velo" onClick={onClose} />
      <aside
        className={`absolute left-0 top-0 flex h-full w-[84vw] max-w-[320px] flex-col border-r border-line bg-card shadow-flotante transition-transform duration-200 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Menú principal"
      >
        <header className="relative border-b border-line px-3 py-4">
          <button type="button" onClick={() => go("/profile")} className={FILA}>
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-lg font-bold text-accent-ink"
              aria-hidden="true"
            >
              {(user?.username || "?").slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold">
                {user?.username || "Mi perfil"}
              </span>
              <span className="block truncate text-xs text-muted">{user?.email}</span>
            </span>
          </button>
          <span
            className="pointer-events-none absolute inset-x-0 -bottom-px h-0.5"
            style={{ background: "var(--espectro)" }}
            aria-hidden="true"
          />
        </header>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3" aria-label="Secciones">
          <DrawerLink icon="estante" label="Estantes" hint="Neuro, Tórax, Abdomen…" onClick={() => go("/")} />
          <DrawerLink
            icon="carpeta"
            label="Colecciones"
            hint="Las carpetas de siempre"
            onClick={() => go("/colecciones")}
          />
          <DrawerLink
            icon="estrella"
            label="Recientes y favoritos"
            hint="Lo último que abriste"
            onClick={() => go("/recent")}
          />
          {(user?.role === "admin" || user?.role === "docente") && (
            <DrawerLink
              icon="ordenar"
              label="Orden"
              hint="Clasificar, duplicados y carpetas"
              onClick={() => go("/orden")}
            />
          )}
          {user?.role === "admin" && (
            <DrawerLink
              icon="ajustes"
              label="Administración"
              hint="Usuarios, grupos y aprobaciones"
              onClick={() => go("/admin/overview")}
            />
          )}
          <DrawerLink icon="usuario" label="Mi perfil" onClick={() => go("/profile")} />

          {/* La puerta de vuelta a la otra mitad de la plataforma. En el
              teléfono es donde más falta hace: no hay pestañas a mano ni
              «atrás» del navegador si la biblioteca se abrió sola. */}
          {HAY_PREINFORME && (
            <>
              <div className="my-2 h-px bg-line" />
              <a href={PREINFORME_URL} onClick={onClose} className={FILA}>
                <ItemIcon nombre="preinforme" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">Preinforme Analytics</span>
                  <span className="block truncate text-xs text-muted">
                    Volver a la plataforma de preinformes
                  </span>
                </span>
              </a>
            </>
          )}

          <div className="my-2 h-px bg-line" />

          <button type="button" onClick={toggleTheme} className={FILA}>
            <ItemIcon nombre={resolved === "dark" ? "sol" : "luna"} tono="bg-surface-2 text-ink" />
            <span className="flex-1 text-[15px] font-semibold">
              {resolved === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            </span>
          </button>
        </nav>

        <footer
          className="border-t border-line px-2 py-2"
          style={{ paddingBottom: "calc(8px + env(safe-area-inset-bottom, 0px))" }}
        >
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout?.();
            }}
            className={FILA}
          >
            <ItemIcon nombre="salir" tono="bg-danger-bg text-danger-ink" />
            <span className="text-[15px] font-semibold">Cerrar sesión</span>
          </button>
        </footer>
      </aside>
    </div>
  );
}

export default MobileDrawer;
