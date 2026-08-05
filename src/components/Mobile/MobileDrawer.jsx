import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../hooks/useTheme";
import { PREINFORME_URL, HAY_PREINFORME } from "../../utils/preinforme";

const ItemIcon = ({ children }) => (
  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
    {children}
  </span>
);

function DrawerLink({ icon, label, hint, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left hover:bg-white/70 active:bg-white/85"
    >
      <ItemIcon>{icon}</ItemIcon>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[var(--text-main)]">
          {label}
        </span>
        {hint && (
          <span className="block truncate text-xs text-[var(--text-muted)]">
            {hint}
          </span>
        )}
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
    >
      <div className="absolute inset-0 bg-black/45" onClick={onClose} />
      <aside
        className={`absolute left-0 top-0 flex h-full w-[84vw] max-w-[320px] flex-col bg-[var(--panel-strong)] shadow-2xl backdrop-blur-md transition-transform duration-200 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
        role="dialog"
        aria-label="Menú principal"
      >
        <header className="border-b border-[var(--line-soft)] px-4 py-5">
          <button
            type="button"
            onClick={() => go("/profile")}
            className="flex w-full items-center gap-3 text-left"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-5 14a5 5 0 1 1 10 0H5Z" clipRule="evenodd" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold text-[var(--text-main)]">
                {user?.username || "Usuario"}
              </span>
              <span className="block truncate text-xs uppercase tracking-[0.16em] text-[var(--text-soft)]">
                {user?.role || "Cuenta"}
              </span>
              <span className="mt-1 block truncate text-[11px] text-[var(--text-muted)]">
                {user?.email}
              </span>
            </span>
          </button>
        </header>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
          <DrawerLink
            icon={
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M9.7 2.3a1 1 0 0 1 .6 0l7 3A1 1 0 0 1 18 6.2V16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6.2a1 1 0 0 1 .7-.9l7-3Z" />
              </svg>
            }
            label="Biblioteca"
            hint="Ver carpetas raíz"
            onClick={() => go("/")}
          />
          <DrawerLink
            icon={<span className="text-base">⭐</span>}
            label="Recientes y favoritos"
            hint="Lo último que abriste"
            onClick={() => go("/recent")}
          />
          {user?.role === "admin" && (
            <DrawerLink
              icon={
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M3 6h14M3 10h14M3 14h14" strokeLinecap="round" />
                </svg>
              }
              label="Administración"
              hint="Panel y configuración"
              onClick={() => go("/admin/overview")}
            />
          )}
          <DrawerLink
            icon={
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M10 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-5 14a5 5 0 1 1 10 0H5Z" />
              </svg>
            }
            label="Mi perfil"
            onClick={() => go("/profile")}
          />

          <div className="my-3 h-px bg-[var(--line-soft)]" />

          {/* La puerta de vuelta a la otra mitad de la plataforma. En el
              teléfono es donde más falta hace: no hay pestañas a mano ni
              «atrás» del navegador si la biblioteca se abrió sola. */}
          {HAY_PREINFORME && (
            <a
              href={PREINFORME_URL}
              onClick={onClose}
              className="flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left hover:bg-white/70 active:bg-white/85"
            >
              <ItemIcon>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                  <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                  <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                  <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                  <path d="M14 12H8" />
                  <path d="m11 9-3 3 3 3" />
                </svg>
              </ItemIcon>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[var(--text-main)]">
                  Preinforme Analytics
                </span>
                <span className="block truncate text-xs text-[var(--text-muted)]">
                  Volver a la plataforma de preinformes
                </span>
              </span>
            </a>
          )}

          <div className="my-3 h-px bg-[var(--line-soft)]" />

          <button
            type="button"
            onClick={() => {
              toggleTheme();
            }}
            className="flex w-full items-center justify-between rounded-[14px] px-3 py-2.5 hover:bg-white/70"
          >
            <span className="flex items-center gap-3">
              <ItemIcon>
                {resolved === "dark" ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
                  </svg>
                )}
              </ItemIcon>
              <span className="text-sm font-semibold text-[var(--text-main)]">
                {resolved === "dark" ? "Modo claro" : "Modo oscuro"}
              </span>
            </span>
            <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--brand)]">
              {resolved}
            </span>
          </button>
        </nav>

        <footer className="border-t border-[var(--line-soft)] px-3 py-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout?.();
            }}
            className="flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left hover:bg-white/70"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M3 4a2 2 0 0 1 2-2h5a1 1 0 1 1 0 2H5v12h5a1 1 0 1 1 0 2H5a2 2 0 0 1-2-2V4Zm10.3 1.3a1 1 0 0 1 1.4 0l3 3a1 1 0 0 1 0 1.4l-3 3a1 1 0 1 1-1.4-1.4L14.6 10H8a1 1 0 1 1 0-2h6.6l-1.3-1.3a1 1 0 0 1 0-1.4Z" clipRule="evenodd" />
              </svg>
            </span>
            <span className="text-sm font-semibold text-[var(--text-main)]">
              Cerrar sesión
            </span>
          </button>
        </footer>
      </aside>
    </div>
  );
}

export default MobileDrawer;
