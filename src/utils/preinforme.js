// Vuelta a la plataforma de preinformes (preinfor.me).
//
// La biblioteca y Preinforme Analytics son dos aplicaciones distintas que la
// misma gente usa como si fueran una: se entra aquí desde el enlace
// «Biblioteca» del menú de allá (acceso único, sin segunda contraseña) y
// después no había ninguna puerta de vuelta — solo el botón «atrás» del
// navegador, que no existe cuando la biblioteca se abrió en una pestaña nueva.
//
// La URL sale del entorno para que cada despliegue apunte a la suya (o a un
// preproducción). Definir `VITE_PREINFORME_URL` VACÍA oculta el botón: una
// instalación de la biblioteca sin Preinforme Analytics detrás no tiene por
// qué ofrecer un enlace a un sitio donde sus usuarios no tienen cuenta.
const crudo = import.meta.env.VITE_PREINFORME_URL;

export const PREINFORME_URL = (crudo === undefined ? 'https://preinfor.me' : crudo)
  .toString()
  .trim()
  .replace(/\/+$/, '');

/** ¿Se muestra la vuelta? Solo con una URL http(s) de verdad. */
export const HAY_PREINFORME = /^https?:\/\/\S+$/i.test(PREINFORME_URL);
