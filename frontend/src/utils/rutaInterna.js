// ¿Es `valor` una ruta interna a la que se puede volver tras iniciar sesión?
// La MISMA regla que el backend (utils/rutaInterna.js de biblioteca-digital,
// fijada por test/enlace-de-acceso.test.js): empieza con «/», sin «//» ni «\»,
// sin esquema, sin espacios ni caracteres de control, y una vez decodificada
// tampoco «//», «\» ni caracteres de control. Así el `redirect` del login y
// del enlace por correo nunca lleva a otro sitio.

const RUTA_MAX = 512;
// eslint-disable-next-line no-control-regex
const PROHIBIDOS = /[\\\s\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex
const PROHIBIDOS_DECODIFICADA = /[\\\u0000-\u001f\u007f]/;
const ESQUEMA = /^[a-z][a-z0-9+.-]*:/i;

const empiezaBien = (ruta) =>
  ruta.startsWith("/") && !ruta.startsWith("//") && !ESQUEMA.test(ruta.slice(1));

/** Devuelve la ruta si es segura; si no, null. */
export const rutaInternaSegura = (valor) => {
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
