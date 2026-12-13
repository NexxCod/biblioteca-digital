import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import Icono from "../components/Icono";
import { PREINFORME_URL, HAY_PREINFORME } from "../utils/preinforme";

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
    <div className="login-wrap">
      <main className="login-card text-center" aria-live="polite">
        <span className="marca mx-auto mb-4 !h-11 !w-11 !rounded-xl">
          <Icono nombre="carpeta" tamano={22} />
        </span>
        {status === "working" ? (
          <>
            <span className="spinner mx-auto mb-3 block !h-6 !w-6 text-accent" aria-hidden="true" />
            <h1 className="text-[22px] font-bold text-ink">Entrando a la biblioteca…</h1>
            <p className="mt-2 text-sm text-muted">
              Estamos validando tu acceso desde la plataforma de preinformes.
              Esto toma solo un momento.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-[22px] font-bold text-ink">No pudimos validar el acceso</h1>
            <p className="status-error mt-3 text-left" role="alert">
              {errorMessage}
            </p>
            <Link to="/login" className="app-button-primary mt-5 w-full">
              Entrar con tu cuenta
            </Link>
          </>
        )}
      </main>
      {HAY_PREINFORME && (
        <p className="login-pie">
          <a href={PREINFORME_URL}>Volver a Preinforme Analytics</a>
        </p>
      )}
    </div>
  );
}

export default SsoPage;
