// Estantes, tipos de material y tema (contrato de adopción, sección 1).
//
// Las MISMAS claves y rótulos que el backend (utils/clasificacion.js de
// biblioteca-digital) y que el Atlas de Preinforme. Si cambian allá, cambian
// aquí: el backend rechaza con 400 cualquier clave que no conozca.
//
// `sugerirClasificacion` es una copia fiel del sugeridor del backend
// (utils/sugeridorClasificacion.js): el backend no tiene una ruta para
// sugerir sobre un archivo que todavía no se sube, así que la subida propone
// estante y tipo aquí, con la misma tabla y el mismo orden de fuentes. Lo
// propuesto es solo eso: la persona lo ve con su motivo y lo cambia si quiere.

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

// Minúsculas, sin tildes, con todo lo que no sea letra o número como espacio.
export const normalizarTexto = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// ── Sugeridor (copia de utils/sugeridorClasificacion.js del backend) ──

// Palabras clave por estante. Por defecto cuentan como INICIO de palabra
// («neuro» acepta «neurorradiologia»); con «=» delante deben ser la palabra
// completa («=pie» no acepta «piel»).
const CLAVES_ESTANTE = {
  neuro: [
    "neuro", "cerebr", "encefal", "craneo", "craneal", "hipofis", "glioma",
    "ictus", "=acv", "stroke", "medula espinal", "esclerosis multiple",
    "demencia", "epilepsia",
  ],
  torax: [
    "torax", "torac", "thorax", "chest", "pulmon", "pleura", "mediastin",
    "=tep", "bronqu", "intersticial", "cardiac", "corazon", "cardio",
  ],
  abdomen: [
    "abdom", "pelvi", "higado", "hepat", "pancrea", "rinon", "renal",
    "urolog", "gastro", "intestin", "colon", "entero", "biliar", "colangio",
    "prostat", "ginec", "utero", "ovari", "vesicul", "bazo", "esplen",
    "obstetr", "suprarrenal",
  ],
  msk: [
    "=msk", "musculo", "muscul", "osteo", "oseo", "hueso", "rodilla",
    "hombro", "cadera", "tobillo", "muneca", "codo", "tendon", "ligament",
    "menisco", "artritis", "artro", "traumatolog", "fractura", "sarcoma",
  ],
  mama: ["mama", "mamari", "mamograf", "breast", "birads", "bi rads"],
  vascular: [
    "vascular", "angio", "doppler", "aorta", "aortic", "arteri", "venos",
    "intervencion", "emboliz", "aneurism", "fistula arteriovenosa",
  ],
  cuello: [
    "cuello", "cabeza y cuello", "head and neck", "tiroid", "paratiroid",
    "=orl", "otorrino", "laring", "faring", "parotid", "salival", "orbita",
    "peñasco", "penasco", "senos paranasales", "oido",
  ],
  otro: [
    "radioproteccion", "fisica medica", "fisica de", "contraste",
    "gestion", "=general", "generales",
  ],
};

const CLAVES_TIPO = {
  clase: ["clase", "seminario", "presentacion", "charla", "curso", "lecture", "conferencia"],
  paper: ["paper", "articulo", "journal", "revista", "=review", "=doi", "publicacion"],
  protocolo: ["protocolo", "protocol"],
  guia: ["guia", "guideline", "consenso", "recomendacion", "manual", "=acr"],
  caso: ["caso", "=case", "=cases", "casuistica"],
  video: ["video", "grabacion"],
};

const EXTENSIONES_VIDEO = new Set(["mp4", "mov", "avi", "mkv", "webm", "m4v", "wmv"]);
const EXTENSIONES_PRESENTACION = new Set(["ppt", "pptx", "key", "odp"]);

const compilar = (claves) =>
  claves.map((clave) => {
    const exacta = clave.startsWith("=");
    const texto = normalizarTexto(exacta ? clave.slice(1) : clave);
    return {
      clave: texto,
      regex: new RegExp(`(?:^| )${texto}${exacta ? "(?= |$)" : ""}`),
    };
  });

const REGLAS_ESTANTE = Object.entries(CLAVES_ESTANTE).map(([valor, claves]) => ({
  valor,
  claves: compilar(claves),
}));
const REGLAS_TIPO = Object.entries(CLAVES_TIPO).map(([valor, claves]) => ({
  valor,
  claves: compilar(claves),
}));

const coincidencias = (texto, reglas) => {
  const normal = normalizarTexto(texto);
  if (!normal) return [];
  const encontrados = [];
  for (const regla of reglas) {
    const hit = regla.claves.find((c) => c.regex.test(normal));
    if (hit) encontrados.push({ valor: regla.valor, clave: hit.clave });
  }
  return encontrados;
};

// Como path.extname de Node: lo que va desde el último punto (si no es el
// primer carácter del nombre).
const extname = (filename) => {
  const nombre = String(filename || "").split(/[\\/]/).pop();
  const i = nombre.lastIndexOf(".");
  return i > 0 ? nombre.slice(i) : "";
};

const nombreSinExtension = (filename) => {
  const ext = extname(filename);
  return ext ? String(filename).slice(0, -ext.length) : String(filename || "");
};

export const extensionDe = (filename) => extname(filename).toLowerCase().replace(/^\./, "");

const decidir = (fuentes, reglas) => {
  for (const fuente of fuentes) {
    const hits = coincidencias(fuente.texto, reglas);
    if (hits.length === 1) {
      const [{ valor, clave }] = hits;
      return { valor, fuente: fuente.tipo, motivo: fuente.describir(clave, valor) };
    }
  }
  return null;
};

export const sugerirEstante = ({ filename, carpetas }) => {
  const fuentes = [
    ...[...(carpetas || [])].reverse().map((nombre) => ({
      tipo: "carpeta",
      texto: nombre,
      describir: (clave, valor) =>
        `La carpeta «${nombre}» sugiere ${rotuloEstante(valor)} (contiene «${clave}»).`,
    })),
    {
      tipo: "nombre",
      texto: nombreSinExtension(filename),
      describir: (clave, valor) =>
        `El nombre del archivo sugiere ${rotuloEstante(valor)} (contiene «${clave}»).`,
    },
  ];
  const r = decidir(fuentes, REGLAS_ESTANTE);
  return r ? { ...r, rotulo: rotuloEstante(r.valor) } : null;
};

export const sugerirTipoMaterial = ({ filename, fileType, carpetas }) => {
  const ext = extensionDe(filename);
  if (fileType === "video_link") {
    return { valor: "video", rotulo: "Video", fuente: "extension", motivo: "Es un enlace de video." };
  }
  if (EXTENSIONES_VIDEO.has(ext) || fileType === "video") {
    return {
      valor: "video",
      rotulo: "Video",
      fuente: "extension",
      motivo: ext ? `La extensión .${ext} sugiere Video.` : "El tipo de archivo es video.",
    };
  }
  const fuentes = [
    {
      tipo: "nombre",
      texto: nombreSinExtension(filename),
      describir: (clave, valor) =>
        `El nombre del archivo sugiere ${rotuloTipoMaterial(valor)} (contiene «${clave}»).`,
    },
    ...[...(carpetas || [])].reverse().map((nombre) => ({
      tipo: "carpeta",
      texto: nombre,
      describir: (clave, valor) =>
        `La carpeta «${nombre}» sugiere ${rotuloTipoMaterial(valor)} (contiene «${clave}»).`,
    })),
  ];
  const r = decidir(fuentes, REGLAS_TIPO);
  if (r) return { ...r, rotulo: rotuloTipoMaterial(r.valor) };
  if (EXTENSIONES_PRESENTACION.has(ext)) {
    return {
      valor: "clase",
      rotulo: "Clase",
      fuente: "extension",
      motivo: `La extensión .${ext} (presentación) sugiere Clase.`,
    };
  }
  return null;
};

/**
 * Entrada: { filename, fileType, carpetas: [nombres desde la RAÍZ hasta la
 * carpeta del archivo] }. Salida: { estante, tipoMaterial }, cada uno
 * { valor, rotulo, fuente, motivo } o null si no hay una sugerencia clara.
 */
export const sugerirClasificacion = ({ filename = "", fileType = "", carpetas = [] } = {}) => ({
  estante: sugerirEstante({ filename, carpetas }),
  tipoMaterial: sugerirTipoMaterial({ filename, fileType, carpetas }),
});
