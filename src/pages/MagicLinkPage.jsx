import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { rutaInternaSegura } from "../utils/rutaInterna";

function MagicLinkPage() {
  const { token } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  // Vuelta a la página que se quiso abrir sin sesión (p. ej. /file/<id>).
  // Solo una ruta interna: lo demás va al inicio.
  const destino = rutaInternaSegura(searchParams.get("redirect")) || "/";
  const { loginWithMagicLink } = useAuth();
  const [status, setStatus] = useState("verifying"); // "verifying" | "error"
  const [errorMessage, setErrorMessage] = useState("");
  // El token es de un solo uso: evita el doble canje que provocaría
  // StrictMode (montaje doble de efectos en desarrollo).
  const hasAttempted = useRef(false);

  useEffect(() => {
    if (hasAttempted.current) return;
    hasAttempted.current = true;

    if (!token) {
      setStatus("error");
      setErrorMessage("El enlace de acceso está incompleto.");
      return;
    }

    const doLogin = async () => {
      try {
        await loginWithMagicLink(token);
        navigate(destino, { replace: true });
      } catch (err) {
        setStatus("error");
        setErrorMessage(
          err?.message ||
            "El enlace de acceso es inválido o ya expiró. Solicita uno nuevo."
        );
      }
    };
    doLogin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <div className="page-shell flex min-h-screen items-center justify-center px-4">
      <div className="glass-panel w-full max-w-md rounded-card px-8 py-10 text-center">
        {status === "verifying" ? (
          <>
            <h1 className="text-2xl font-semibold text-ink">
              Entrando a la biblioteca...
            </h1>
            <p className="mt-3 text-sm text-muted">
              Estamos validando tu enlace de acceso. Esto toma solo un momento.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold text-ink">
              No pudimos validar el enlace
            </h1>
            <p className="mt-3 text-sm text-muted">{errorMessage}</p>
            <p className="mt-2 text-xs text-muted">
              Los enlaces duran 15 minutos y solo pueden usarse una vez.
            </p>
            <Link
              to={destino !== "/" ? `/login?redirect=${encodeURIComponent(destino)}` : "/login"}
              className="app-button-primary mt-6 inline-block"
            >
              Solicitar un nuevo enlace
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default MagicLinkPage;
