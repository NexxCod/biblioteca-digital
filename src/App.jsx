import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import ProtectedRoute from "./components/ProtectedRoute";
import ModernLoginPage from "./pages/ModernLoginPage";
import ModernRegisterPage from "./pages/ModernRegisterPage";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useTheme } from "./hooks/useTheme";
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

function ThemedToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      position="top-right"
      gutter={8}
      toastOptions={{
        duration: 4000,
        style: {
          background: resolved === "dark" ? "#1e2b28" : "#ffffff",
          color: resolved === "dark" ? "#ecf2ef" : "#18312d",
          border:
            resolved === "dark"
              ? "1px solid rgba(255,255,255,0.08)"
              : "1px solid rgba(42,61,54,0.12)",
          padding: "10px 14px",
          borderRadius: "12px",
          fontSize: "14px",
          boxShadow:
            resolved === "dark"
              ? "0 14px 40px rgba(0,0,0,0.45)"
              : "0 14px 40px rgba(22,36,31,0.10)",
        },
        success: { iconTheme: { primary: "#3b6f63", secondary: "#fff" } },
        error: { iconTheme: { primary: "#b84532", secondary: "#fff" } },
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
            <div className="glass-panel rounded-[28px] px-8 py-6 text-lg">
              Cargando página...
            </div>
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

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <HomePage />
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
                <div className="glass-panel rounded-[30px] px-8 py-10 text-center">
                  <span className="eyebrow">404</span>
                  <h1 className="mt-4 text-4xl text-[var(--text-main)]">
                    Página no encontrada
                  </h1>
                  <p className="mt-3 max-w-md text-sm text-[var(--text-muted)]">
                    La ruta que intentaste abrir no existe o cambió durante el rediseño.
                  </p>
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
