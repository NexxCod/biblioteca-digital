// Estantes, tipos de material y tema (contrato de adopción, sección 1).
//
// Las MISMAS claves y rótulos que el backend (utils/clasificacion.js de
// biblioteca-digital) y que el Atlas de Preinforme. Si cambian allá, cambian
// aquí: el backend rechaza con 400 cualquier clave que no conozca.
//
// La propuesta de estante y tipo para la subida la hace el backend
// (POST /api/files/sugerencia, utils/sugeridorClasificacion.js): aquí no hay
// copia de su tabla, así no pueden separarse.

export const ESTANTES = [
  { clave: "neuro", rotulo: "Neuro", detalle: "Cerebro, columna y médula" },
  { clave: "torax", rotulo: "Tórax", detalle: "Pulmón, mediastino y corazón" },
  { clave: "abdomen", rotulo: "Abdomen y pelvis", detalle: "Digestivo, urología y ginecología" },
  { clave: "msk", rotulo: "Musculoesquelético", detalle: "Huesos, articulaciones y partes blandas" },
  { clave: "mama", rotulo: "Mama", detalle: "Mamografía, ecografía y RM" },
  { clave: "vascular", rotulo: "Vascular", detalle: "Angio, Doppler e intervención" },
  { clave: "cuello", rotulo: "Cabeza y cuello", detalle: "Cuello, órbitas, oídos y senos" },
  { clave: "otro", rotulo: "General y otros", detalle: "Física, contraste, gestión y más" },
];

export const TIPOS_MATERIAL = [
  { clave: "clase", rotulo: "Clase" },
  { clave: "paper", rotulo: "Paper" },
  { clave: "protocolo", rotulo: "Protocolo" },
  { clave: "guia", rotulo: "Guía" },
  { clave: "caso", rotulo: "Caso" },
  { clave: "video", rotulo: "Video" },
  { clave: "otro", rotulo: "Otro" },
];

export const TEMA_MAX = 120;

// Quién puede subir sin elegir carpeta (backend: utils/carpetaDeEstante.js).
export const ROLES_QUE_SUBEN = ["admin", "docente", "residente"];

export const rotuloEstante = (clave) =>
  ESTANTES.find((e) => e.clave === clave)?.rotulo || null;
export const rotuloTipoMaterial = (clave) =>
  TIPOS_MATERIAL.find((t) => t.clave === clave)?.rotulo || null;
export const esEstante = (clave) => ESTANTES.some((e) => e.clave === clave);
export const esTipoMaterial = (clave) => TIPOS_MATERIAL.some((t) => t.clave === clave);

/** Un archivo sin estante o sin tipo está «por ordenar». */
export const porOrdenar = (file) => !file?.estante || !file?.tipoMaterial;
