import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";

// Página pública de SSO servicio-a-servicio (preinforme-analytics).
// Recibe el token en el hash (#token=<jwt>&redirect=<path>), lo guarda en
// localStorage, valida contra /users/me y recarga por completo hacia el
// destino con window.location.replace para que AuthContext se re-bootstrapee.
// A propósito NO usa AuthContext.

// Solo se aceptan paths internos: deben empezar con "/" y no ser "//host"
// (protocol-relative) ni "/\host" (los navegadores normalizan "\" a "/")
// para evitar open redirects.
const sanitizeRedirect = (raw) => {
  if (typeof raw !== "string") return "/";
  const candidate = raw.trim();
  if (!/^\/(?![/\\])/.test(candidate)) return "/";
  return candidate;
};

function SsoPage() {
  const [status, setStatus] = useState("working"); // "working" | "error"
  const [errorMessage, setErrorMessage] = useState("");
  // Evita el doble canje por el montaje doble de efectos de StrictMode.
  const hasAttempted = useRef(false);

  useEffect(() => {
    if (hasAttempted.current) return;
    hasAttempted.current = true;

    const rawHash = window.location.hash.startsWith("#")
      ? window.location.hash.slice(1)
      : window.location.hash;
    const params = new URLSearchParams(rawHash);
    const token = params.get("token");
    const redirect = sanitizeRedirect(params.get("redirect"));

    // Higiene: quita el token de la barra de direcciones cuanto antes.
    if (rawHash) {
      window.history.replaceState(null, "", window.location.pathname);
    }

    if (!token) {
      setStatus("error");
      setErrorMessage(
        "El enlace de acceso está incompleto (falta el token)."
      );
      return;
    }

    const doSso = async () => {
      try {
        localStorage.setItem("authToken", token);
        // El interceptor de `api` añade el Bearer desde localStorage.
        const response = await api.get("/users/me");
        localStorage.setItem("authUser", JSON.stringify(response.data));
        // Recarga completa para que AuthContext se inicialice con la sesión.
        window.location.replace(redirect);
      } catch (err) {
        localStorage.removeItem("authToken");
        localStorage.removeItem("authUser");
        setStatus("error");
        setErrorMessage(
          err?.message ||
            "No pudimos validar tu acceso. Intenta iniciar sesión manualmente."
        );
      }
    };
    doSso();
  }, []);

  return (
    <div className="page-shell flex min-h-screen items-center justify-center px-4">
      <div className="glass-panel w-full max-w-md rounded-[28px] px-8 py-10 text-center">
        {status === "working" ? (
          <>
            <div
              className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-[var(--text-muted)] border-t-transparent"
              aria-hidden="true"
            />
            <h1 className="text-2xl font-semibold text-[var(--text-main)]">
              Entrando a la biblioteca…
            </h1>
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              Estamos validando tu acceso desde la plataforma de preinformes.
              Esto toma solo un momento.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold text-[var(--text-main)]">
              No pudimos validar el acceso
            </h1>
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              {errorMessage}
            </p>
            <Link to="/login" className="app-button-primary mt-6 inline-block">
              Ir a iniciar sesión
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default SsoPage;
