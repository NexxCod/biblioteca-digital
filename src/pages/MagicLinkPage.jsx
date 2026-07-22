import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

function MagicLinkPage() {
  const { token } = useParams();
  const navigate = useNavigate();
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
        navigate("/", { replace: true });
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
      <div className="glass-panel w-full max-w-md rounded-[28px] px-8 py-10 text-center">
        {status === "verifying" ? (
          <>
            <h1 className="text-2xl font-semibold text-[var(--text-main)]">
              Entrando a la biblioteca...
            </h1>
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              Estamos validando tu enlace de acceso. Esto toma solo un momento.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold text-[var(--text-main)]">
              No pudimos validar el enlace
            </h1>
            <p className="mt-3 text-sm text-[var(--text-muted)]">{errorMessage}</p>
            <p className="mt-2 text-xs text-[var(--text-soft)]">
              Los enlaces duran 15 minutos y solo pueden usarse una vez.
            </p>
            <Link to="/login" className="app-button-primary mt-6 inline-block">
              Solicitar un nuevo enlace
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default MagicLinkPage;
