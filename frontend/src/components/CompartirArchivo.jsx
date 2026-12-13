import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import Icono from "./Icono";
import { enlaceDeArchivo, enlaceWhatsApp } from "../utils/filePreview";

const copiar = async (texto) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    /* se intenta a la antigua */
  }
  try {
    const campo = document.createElement("textarea");
    campo.value = texto;
    campo.setAttribute("readonly", "");
    campo.style.position = "fixed";
    campo.style.opacity = "0";
    document.body.appendChild(campo);
    campo.select();
    const ok = document.execCommand("copy");
    campo.remove();
    return ok;
  } catch {
    return false;
  }
};

const ANCHO_MENU = 240;

/**
 * «Compartir» un archivo: copiar su enlace o mandarlo por WhatsApp
 * (https://wa.me/?text=<título> <enlace>). El menú se dibuja fijo sobre la
 * página para que no lo recorte una tabla con desplazamiento lateral.
 *
 * variante: "boton" (botón con texto), "icono" (acción de tarjeta) o
 * "principal" (botón grande, en la página del archivo).
 */
function CompartirArchivo({ file, variante = "boton", className = "" }) {
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState(null);
  const botonRef = useRef(null);
  const menuRef = useRef(null);
  const titulo = file?.filename || file?.titulo || "Archivo de la biblioteca";
  const enlace = enlaceDeArchivo(file?._id || file?.id);

  const cerrar = useCallback((devolverFoco = true) => {
    setAbierto(false);
    if (devolverFoco) botonRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!abierto || !botonRef.current) return;
    const r = botonRef.current.getBoundingClientRect();
    const izquierda = Math.min(
      Math.max(8, r.right - ANCHO_MENU),
      window.innerWidth - ANCHO_MENU - 8
    );
    const abajo = r.bottom + 6;
    const cabeAbajo = abajo + 120 < window.innerHeight;
    setPos({
      left: izquierda,
      top: cabeAbajo ? abajo : undefined,
      bottom: cabeAbajo ? undefined : window.innerHeight - r.top + 6,
    });
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return undefined;
    menuRef.current?.querySelector("[role=menuitem]")?.focus();
    const alTeclear = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        cerrar();
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = [...(menuRef.current?.querySelectorAll("[role=menuitem]") || [])];
        const i = items.indexOf(document.activeElement);
        const siguiente = e.key === "ArrowDown" ? i + 1 : i - 1;
        items[(siguiente + items.length) % items.length]?.focus();
        e.preventDefault();
      }
    };
    const alTocarFuera = (e) => {
      if (menuRef.current?.contains(e.target) || botonRef.current?.contains(e.target)) return;
      cerrar(false);
    };
    const alMover = () => cerrar(false);
    document.addEventListener("keydown", alTeclear, true);
    document.addEventListener("mousedown", alTocarFuera);
    window.addEventListener("scroll", alMover, true);
    window.addEventListener("resize", alMover);
    return () => {
      document.removeEventListener("keydown", alTeclear, true);
      document.removeEventListener("mousedown", alTocarFuera);
      window.removeEventListener("scroll", alMover, true);
      window.removeEventListener("resize", alMover);
    };
  }, [abierto, cerrar]);

  const alCopiar = async () => {
    const ok = await copiar(enlace);
    cerrar();
    if (ok) toast.success("Enlace copiado. Pégalo donde quieras compartirlo.");
    else toast.error("No se pudo copiar. Copia el enlace desde la barra de direcciones.");
  };

  const claseBoton =
    variante === "icono"
      ? "accion-tarjeta relative z-[2]"
      : variante === "principal"
      ? "app-button-secondary"
      : "app-button-secondary btn-sm relative z-[2]";

  return (
    <>
      <button
        ref={botonRef}
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className={`${claseBoton} ${className}`}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={variante === "icono" ? `Compartir ${titulo}` : undefined}
        title={variante === "icono" ? "Compartir" : undefined}
      >
        <Icono nombre="compartir" />
        {variante !== "icono" && "Compartir"}
      </button>

      {abierto && pos && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Compartir ${titulo}`}
          className="fixed z-[70] rounded-card border border-line bg-card p-1.5 shadow-flotante"
          style={{ width: ANCHO_MENU, left: pos.left, top: pos.top, bottom: pos.bottom }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={alCopiar}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-ctl px-3 text-left text-sm font-semibold text-ink hover:bg-surface-2 focus-visible:bg-surface-2"
          >
            <Icono nombre="enlace" />
            Copiar enlace
          </button>
          <a
            role="menuitem"
            href={enlaceWhatsApp(titulo, enlace)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => cerrar(false)}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-ctl px-3 text-sm font-semibold text-ink no-underline hover:bg-surface-2 focus-visible:bg-surface-2"
          >
            <Icono nombre="mensaje" />
            Compartir por WhatsApp
          </a>
          <p className="px-3 pb-1.5 pt-1 text-[11.5px] leading-snug text-muted">
            Quien lo abra necesita una cuenta de la biblioteca que pueda ver este archivo.
          </p>
        </div>
      )}
    </>
  );
}

export default CompartirArchivo;
