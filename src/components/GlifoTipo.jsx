import React from "react";
import Icono from "./Icono";
import { claseDeTipo, iconoDeTipo } from "../utils/tipoDeArchivo";

// El cuadro con el ícono y el tono del tipo de archivo (o de una carpeta).
function GlifoTipo({ fileType, carpeta = false, tamano = 40 }) {
  const clase = carpeta ? "tipo-carpeta" : claseDeTipo(fileType);
  return (
    <span
      className={`glifo-tipo ${clase}`}
      style={{ width: tamano, height: tamano }}
      aria-hidden="true"
    >
      <Icono nombre={carpeta ? "carpeta" : iconoDeTipo(fileType)} tamano={Math.round(tamano * 0.5)} />
    </span>
  );
}

export default GlifoTipo;
