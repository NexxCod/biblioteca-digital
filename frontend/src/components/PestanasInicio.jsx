import React from "react";
import { NavLink } from "react-router-dom";
import Icono from "./Icono";

/**
 * Dos maneras de recorrer la biblioteca: por estantes (el sistema: Neuro,
 * Tórax…) o por colecciones (las carpetas de siempre, p. ej. un curso).
 * Las carpetas no cambian: solo pasan a su propia pestaña.
 */
function PestanasInicio() {
  return (
    <nav className="pestanas" aria-label="Cómo recorrer la biblioteca">
      <NavLink to="/" end>
        <Icono nombre="estante" />
        Estantes
      </NavLink>
      <NavLink to="/colecciones">
        <Icono nombre="carpeta" />
        Colecciones
      </NavLink>
    </nav>
  );
}

export default PestanasInicio;
