// backend/utils/sugeridorClasificacion.js
//
// Sugiere estante y tipo de material para un archivo que no los tiene
// (contrato de adopción, sección 4: «proponer no es decidir»). Es una función
// pura: no lee ni escribe la base. La usan el panel «Orden»
// (controllers/ordenController.js) y la migración en seco
// (scripts/proponer-clasificacion.js), así ambos proponen lo mismo.
//
// De dónde sale cada sugerencia, en este orden:
//   Estante: 1) el nombre de la carpeta y de sus carpetas madre, de la más
//            cercana al archivo hacia la raíz; 2) el nombre del archivo.
//   Tipo:    1) la extensión si es video (.mp4, .mov…) o un enlace de video;
//            2) el nombre del archivo; 3) las carpetas (de la más cercana a
//            la raíz); 4) la extensión de presentación (.ppt/.pptx → clase).
// En cada fuente se buscan palabras clave al inicio de palabra, sin tildes ni
// mayúsculas («Neurorradiología» → «neuro…»). Si una fuente apunta a DOS
// estantes distintos (p. ej. «AngioTC cerebral»: vascular y neuro) no decide:
// se pasa a la siguiente. Si ninguna decide, no hay sugerencia (mejor nada que
// una sugerencia dudosa). Cada sugerencia dice POR QUÉ se propone.

import path from "node:path";
import {
  normalizarTexto,
  rotuloEstante,
  rotuloTipoMaterial,
} from "./clasificacion.js";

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

// Palabras clave por tipo de material (mismo formato).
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

// ¿A qué valores apunta un texto? Devuelve [{ valor, clave }] (uno por valor).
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

const nombreSinExtension = (filename) => {
  const ext = path.extname(filename || "");
  return ext ? String(filename).slice(0, -ext.length) : String(filename || "");
};

const extensionDe = (filename) =>
  path.extname(filename || "").toLowerCase().replace(/^\./, "");

// Fuentes en orden de prioridad para el estante.
const fuentesEstante = ({ filename, carpetas }) => [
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

const decidir = (fuentes, reglas) => {
  for (const fuente of fuentes) {
    const hits = coincidencias(fuente.texto, reglas);
    if (hits.length === 1) {
      const [{ valor, clave }] = hits;
      return { valor, fuente: fuente.tipo, motivo: fuente.describir(clave, valor) };
    }
    // 0 → no dice nada; 2 o más → ambigua: se mira la siguiente fuente.
  }
  return null;
};

const sugerirEstante = ({ filename, carpetas }) => {
  const r = decidir(fuentesEstante({ filename, carpetas }), REGLAS_ESTANTE);
  return r ? { ...r, rotulo: rotuloEstante(r.valor) } : null;
};

const sugerirTipoMaterial = ({ filename, fileType, carpetas }) => {
  const ext = extensionDe(filename);
  if (fileType === "video_link") {
    return {
      valor: "video",
      rotulo: rotuloTipoMaterial("video"),
      fuente: "extension",
      motivo: "Es un enlace de video.",
    };
  }
  if (EXTENSIONES_VIDEO.has(ext) || fileType === "video") {
    return {
      valor: "video",
      rotulo: rotuloTipoMaterial("video"),
      fuente: "extension",
      motivo: ext
        ? `La extensión .${ext} sugiere Video.`
        : "El tipo de archivo es video.",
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
      rotulo: rotuloTipoMaterial("clase"),
      fuente: "extension",
      motivo: `La extensión .${ext} (presentación) sugiere Clase.`,
    };
  }
  return null;
};

// Entrada: { filename, fileType, carpetas: [nombres desde la RAÍZ hasta la
// carpeta del archivo] }. Salida: { estante, tipoMaterial }, cada uno
// { valor, rotulo, fuente, motivo } o null si no hay una sugerencia clara.
const sugerirClasificacion = ({ filename = "", fileType = "", carpetas = [] } = {}) => ({
  estante: sugerirEstante({ filename, carpetas }),
  tipoMaterial: sugerirTipoMaterial({ filename, fileType, carpetas }),
});

export { sugerirClasificacion, sugerirEstante, sugerirTipoMaterial };
