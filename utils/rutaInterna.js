// backend/utils/rutaInterna.js
//
// ¿Es `valor` una ruta interna de la Biblioteca a la que se puede volver tras
// iniciar sesión? Se usa con el `redirect` del enlace de acceso por correo:
// quien abre un archivo compartido sin sesión y pide el enlace vuelve a ESE
// archivo. Para que no sea una redirección abierta, solo se acepta una ruta
// que empieza con «/», sin «//» ni «\» (los navegadores leen «/\» como «//»),
// sin esquema (`javascript:`, `https:`), sin espacios ni caracteres de
// control; y una vez decodificada, tampoco «//», «\» ni caracteres de
// control («/%2F%2Fotro.cl», «/%5Cotro.cl»). Un espacio codificado
// («/subir?tema=Absceso%20cerebral») sí vale.
//
// La misma regla vive en el frontend (src/utils/rutaInterna.js); la prueba
// test/enlace-de-acceso.test.js fija los casos.

const RUTA_MAX = 512;
const PROHIBIDOS = /[\\\s\u0000-\u001f\u007f]/;
const PROHIBIDOS_DECODIFICADA = /[\\\u0000-\u001f\u007f]/;
const ESQUEMA = /^[a-z][a-z0-9+.-]*:/i;

const empiezaBien = (ruta) =>
  ruta.startsWith("/") && !ruta.startsWith("//") && !ESQUEMA.test(ruta.slice(1));

// Devuelve la ruta si es segura; si no, null.
const rutaInternaSegura = (valor) => {
  if (typeof valor !== "string") return null;
  if (!valor || valor.length > RUTA_MAX) return null;
  if (!empiezaBien(valor) || PROHIBIDOS.test(valor)) return null;
  let decodificada;
  try {
    decodificada = decodeURIComponent(valor);
  } catch {
    return null;
  }
  if (!empiezaBien(decodificada) || PROHIBIDOS_DECODIFICADA.test(decodificada)) {
    return null;
  }
  return valor;
};

export { rutaInternaSegura, RUTA_MAX };
