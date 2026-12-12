import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import authService from "../services/authService";
import AuthSplitLayout from "../components/AuthSplitLayout";
import Icono from "../components/Icono";
import { PREINFORME_URL, HAY_PREINFORME } from "../utils/preinforme";
import { rutaInternaSegura } from "../utils/rutaInterna";

// Destinos que Preinforme sabe devolver tras su acceso único (R30.1):
// un archivo o la subida. Para esos se ofrece «Entrar con Preinforme».
const esDestinoCompartible = (ruta) =>
  /^\/file\/[A-Za-z0-9_-]{1,64}$/.test(ruta) || /^\/subir(\?[^#\s]{0,300})?$/.test(ruta);

function ModernLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, isLoggedIn, isLoading, user } = useAuth();
  const [mode, setMode] = useState("password"); // "password" | "magic"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showResendVerification, setShowResendVerification] = useState(false);
  const [resendError, setResendError] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [magicMessage, setMagicMessage] = useState("");
  const [isSendingMagicLink, setIsSendingMagicLink] = useState(false);

  const sessionExpired = searchParams.get("expired") === "1";
  const redirectTarget = useMemo(() => {
    // Solo una ruta interna (nunca otro sitio): la misma regla del backend.
    return rutaInternaSegura(searchParams.get("redirect")) || "/";
  }, [searchParams]);

  useEffect(() => {
    if (isLoggedIn) {
      navigate(redirectTarget, { replace: true });
    }
  }, [isLoggedIn, navigate, user, redirectTarget]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setMagicMessage("");
    setResendError("");
    setResendMessage("");
    setShowResendVerification(false);
  };

  const handleResendVerification = async () => {
    if (!email) {
      setResendError("Ingresa tu correo para reenviar la verificación.");
      return;
    }

    setIsResending(true);
    setResendError("");
    setResendMessage("");

    try {
      const response = await authService.resendVerificationEmail(email);
      setResendMessage(
        response.message || "Se ha enviado un nuevo correo de verificación."
      );
      setShowResendVerification(false);
    } catch (err) {
      setResendError(
        err.message || "No se pudo reenviar el correo de verificación."
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setResendError("");
    setResendMessage("");
    setShowResendVerification(false);

    if (!email || !password) {
      setError("Ingresa tu correo y contraseña.");
      return;
    }

    try {
      const success = await login(email, password);
      if (success) {
        navigate(redirectTarget, { replace: true });
      }
    } catch (err) {
      const errorMessage =
        err.message || "Error al iniciar sesión. Verifica tus credenciales.";

      setError(errorMessage);

      if (
        errorMessage.toLowerCase().includes("verifica tu correo") ||
        errorMessage.toLowerCase().includes("email no verificado") ||
        err.response?.data?.needsVerification === true
      ) {
        setShowResendVerification(true);
      }
    }
  };

  const handleMagicLinkSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMagicMessage("");

    if (!email) {
      setError("Ingresa tu correo para enviarte el enlace de acceso.");
      return;
    }

    setIsSendingMagicLink(true);
    try {
      // El enlace del correo vuelve a la página que se quiso abrir.
      const response = await authService.requestLoginLink(
        email,
        redirectTarget !== "/" ? redirectTarget : undefined
      );
      setMagicMessage(
        response.message ||
          "Si tu correo está registrado, recibirás un enlace de acceso en unos segundos."
      );
    } catch (err) {
      setError(err.message || "No se pudo enviar el enlace de acceso.");
    } finally {
      setIsSendingMagicLink(false);
    }
  };

  if (isLoading && !isLoggedIn) {
    return (
      <div className="page-shell flex min-h-screen items-center justify-center">
        <p className="flex items-center gap-2 text-muted" role="status">
          <span className="spinner" aria-hidden="true" />
          Cargando…
        </p>
      </div>
    );
  }

  if (isLoggedIn) {
    return null;
  }

  return (
    <AuthSplitLayout
      title="Entrar a la biblioteca"
      description="Con la misma cuenta de siempre."
    >
      {redirectTarget.startsWith("/file/") && (
        <p className="status-info mb-4 text-sm" role="status">
          Te compartieron un archivo. Entra y te llevamos directo a él.
        </p>
      )}
      {HAY_PREINFORME && esDestinoCompartible(redirectTarget) && (
        <a
          href={`${PREINFORME_URL}/biblioteca?ir=${encodeURIComponent(redirectTarget)}`}
          className="app-button-secondary mb-4 w-full"
        >
          <Icono nombre="preinforme" />
          Entrar con mi cuenta de Preinforme
        </a>
      )}

      <div className="seg mb-5 flex w-full" role="group" aria-label="Cómo quieres entrar">
        <button
          type="button"
          onClick={() => switchMode("password")}
          aria-pressed={mode === "password"}
        >
          Contraseña
        </button>
        <button type="button" onClick={() => switchMode("magic")} aria-pressed={mode === "magic"}>
          Enlace al correo
        </button>
      </div>

      {mode === "magic" ? (
        <form onSubmit={handleMagicLinkSubmit} className="space-y-5">
          <div>
            <label className="field-label" htmlFor="magic-email">
              Correo electrónico
            </label>
            <input
              type="email"
              id="magic-email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="tu@correo.cl"
              className="app-input"
              autoComplete="email"
              autoFocus
              required
            />
            <p className="mt-2 text-xs text-muted">
              Te enviaremos un enlace para entrar sin escribir tu contraseña.
              Válido por 15 minutos.
            </p>
          </div>

          {sessionExpired && !error && !magicMessage && (
            <div className="status-warning">
              Tu sesión expiró. Vuelve a iniciar sesión para continuar.
            </div>
          )}

          {error && (
            <div className="status-error" role="alert">
              {error}
            </div>
          )}
          {magicMessage && <div className="status-success">{magicMessage}</div>}

          <button
            type="submit"
            disabled={isSendingMagicLink}
            className="app-button-primary w-full"
          >
            {isSendingMagicLink
              ? "Enviando el enlace…"
              : magicMessage
                ? "Reenviar enlace"
                : "Enviarme el enlace de acceso"}
          </button>

          <div className="flex items-center justify-between gap-3 pt-1 text-sm text-muted">
            <Link to="/register" className="auth-link">
              Crear cuenta
            </Link>
            <button
              type="button"
              onClick={() => switchMode("password")}
              className="auth-link"
            >
              Prefiero usar contraseña
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="field-label" htmlFor="email">
              Correo electrónico
            </label>
            <input
              type="email"
              id="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="tu@correo.cl"
              className="app-input"
              autoComplete="email"
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="password">
              Contraseña
            </label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Tu contraseña"
              className="app-input"
              autoComplete="current-password"
              required
            />
          </div>

          {sessionExpired && !error && (
            <div className="status-warning">
              Tu sesión expiró. Vuelve a iniciar sesión para continuar.
            </div>
          )}

          {error && (
            <div className="status-error" role="alert">
              {error}
            </div>
          )}

          {showResendVerification && !resendMessage && (
            <div className="status-warning space-y-3">
              <p>Tu correo aún no está verificado.</p>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={isResending}
                className={`app-button-secondary w-full ${isResending ? "cursor-not-allowed opacity-50" : ""}`}
              >
                {isResending ? "Reenviando…" : "Reenviar verificación"}
              </button>
              {resendError && <p className="text-sm text-warn-ink">{resendError}</p>}
            </div>
          )}

          {resendMessage && <div className="status-success">{resendMessage}</div>}

          <button
            type="submit"
            disabled={isLoading}
            className={`app-button-primary w-full ${isLoading ? "cursor-not-allowed opacity-50" : ""}`}
          >
            {isLoading ? "Entrando…" : "Entrar"}
          </button>

          <div className="flex items-center justify-between gap-3 pt-1 text-sm text-muted">
            <Link to="/register" className="auth-link">
              Crear cuenta
            </Link>
            <Link to="/forgot-password" className="auth-link">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
        </form>
      )}
    </AuthSplitLayout>
  );
}

export default ModernLoginPage;
