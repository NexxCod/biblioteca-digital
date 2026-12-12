import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import ProtectedRoute from "./components/ProtectedRoute";
import ModernLoginPage from "./pages/ModernLoginPage";
import ModernRegisterPage from "./pages/ModernRegisterPage";
import { ThemeProvider } from "./contexts/ThemeContext";
import SearchCommandModal from "./components/SearchCommandModal";

const HomePage = lazy(() => import("./pages/LibraryHomePage"));
const AdminPage = lazy(() => import("./pages/ModernAdminPage"));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"));
const MagicLinkPage = lazy(() => import("./pages/MagicLinkPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ModernForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ModernResetPasswordPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const RecentFilesPage = lazy(() => import("./pages/RecentFilesPage"));
const SsoPage = lazy(() => import("./pages/SsoPage"));
const EstantesPage = lazy(() => import("./pages/EstantesPage"));
const EstantePage = lazy(() => import("./pages/EstantePage"));
const FilePage = lazy(() => import("./pages/FilePage"));
const SubirPage = lazy(() => import("./pages/SubirPage"));
const OrdenPage = lazy(() => import("./pages/OrdenPage"));

// Los avisos usan los tokens (siguen al tema sin elegir colores aquí): la
// tarjeta, su filete y la sombra larga; el ícono, el tono semántico.
function ThemedToaster() {
  return (
    <Toaster
      position="top-right"
      gutter={8}
      toastOptions={{
        duration: 4000,
        style: {
          background: "var(--card)",
          color: "var(--ink)",
          border: "1px solid var(--line)",
          padding: "10px 14px",
          borderRadius: "12px",
          fontSize: "14px",
          boxShadow: "var(--shadow-lg)",
        },
        success: { iconTheme: { primary: "var(--ok)", secondary: "var(--card)" } },
        error: { iconTheme: { primary: "var(--danger)", secondary: "var(--card)" } },
      }}
    />
  );
}

function AppShell() {
  const [searchOpen, setSearchOpen] = useState(false);

  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);

  // Atajo global Cmd/Ctrl+K
  useEffect(() => {
    const onKey = (e) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Expone función para que el header pueda abrir el modal
  useEffect(() => {
    window.__openSearch = handleOpenSearch;
    return () => {
      delete window.__openSearch;
    };
  }, [handleOpenSearch]);

  return (
    <>
      <ThemedToaster />
      <SearchCommandModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
      <Suspense
        fallback={
          <div className="page-shell flex min-h-screen items-center justify-center">
            <p className="flex items-center gap-3 text-sm text-muted" role="status">
              <span className="spinner text-accent" aria-hidden="true" />
              Cargando…
            </p>
          </div>
        }
      >
        <Routes>
          <Route path="/login" element={<ModernLoginPage />} />
          <Route path="/register" element={<ModernRegisterPage />} />
          <Route path="/verify-email/:token" element={<VerifyEmailPage />} />
          <Route path="/magic-link/:token" element={<MagicLinkPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
          <Route path="/sso" element={<SsoPage />} />

          {/* El inicio son los estantes; las carpetas de siempre quedan en
              «Colecciones» (/colecciones y /folder/:id, sin cambios). */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <EstantesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/colecciones"
            element={
              <ProtectedRoute>
                <HomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/estante/:clave"
            element={
              <ProtectedRoute>
                <EstantePage />
              </ProtectedRoute>
            }
          />
          {/* Enlace directo (se comparte): sin sesión, login o /sso y vuelta aquí. */}
          <Route
            path="/file/:fileId"
            element={
              <ProtectedRoute>
                <FilePage />
              </ProtectedRoute>
            }
          />
          {/* /subir?estante=<clave>&tema=<texto>: lo usa Preinforme. */}
          <Route
            path="/subir"
            element={
              <ProtectedRoute>
                <SubirPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orden"
            element={
              <ProtectedRoute>
                <OrdenPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/folder/:folderId"
            element={
              <ProtectedRoute>
                <HomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/*"
            element={
              <ProtectedRoute>
                <AdminPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/recent"
            element={
              <ProtectedRoute>
                <RecentFilesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="*"
            element={
              <div className="page-shell flex min-h-screen items-center justify-center">
                <div className="card max-w-md px-8 py-10 text-center">
                  <span className="rotulo">Error 404</span>
                  <h1 className="mt-3 text-[27px] font-bold text-ink">
                    Esta página no existe
                  </h1>
                  <p className="mt-2 text-sm text-muted">
                    El enlace puede estar incompleto o la página cambió de lugar.
                    Vuelve al inicio y búscala desde ahí.
                  </p>
                  <a href="/" className="app-button-primary mt-6">
                    Ir al inicio de la biblioteca
                  </a>
                </div>
              </div>
            }
          />
        </Routes>
      </Suspense>
    </>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

export default App;
