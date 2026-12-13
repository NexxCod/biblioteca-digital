import React from "react";
import Icono from "./Icono";
import { PREINFORME_URL, HAY_PREINFORME } from "../utils/preinforme";

/**
 * La puerta (entrar, crear cuenta, recuperar la contraseña): la hoja sobre
 * el grafito con las luces del espectro, como la de Preinforme Analytics.
 * Igual en los dos temas. Arriba, la marca; abajo, la vuelta a Preinforme.
 */
function AuthSplitLayout({ title, description, children }) {
  return (
    <div className="login-wrap">
      <main className="login-card">
        <div className="mb-5 flex flex-col items-center gap-2.5 text-center">
          <span className="marca !h-11 !w-11 !rounded-xl">
            <Icono nombre="carpeta" tamano={22} />
          </span>
          <p className="login-eyebrow">Biblioteca digital · Imagenología</p>
        </div>

        <h1 className="text-center text-[24px] font-bold leading-tight text-ink">{title}</h1>
        {description ? (
          <p className="mt-1.5 text-center text-sm leading-6 text-muted">{description}</p>
        ) : null}
        <div className="mt-6">{children}</div>
      </main>

      {HAY_PREINFORME && (
        <p className="login-pie">
          ¿Buscabas los preinformes? <a href={PREINFORME_URL}>Ir a Preinforme Analytics</a>
        </p>
      )}
    </div>
  );
}

export default AuthSplitLayout;
