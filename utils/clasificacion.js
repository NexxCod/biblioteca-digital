// backend/utils/clasificacion.js
//
// Estantes y tipos de material (contrato de adopción, sección 1). Cada archivo
// puede llevar, además de su carpeta:
//   - estante: el sistema, con las MISMAS claves del Atlas de Preinforme.
//   - tipoMaterial: qué clase de material es.
//   - tema: texto libre corto (p. ej. «Absceso cerebral»), que se cruza con los
//     diagnósticos del Atlas.
// Los tres son opcionales: lo antiguo no los tiene y aparece en «Por ordenar».

const ESTANTES = [
  { clave: "neuro", rotulo: "Neuro" },
  { clave: "torax", rotulo: "Tórax" },
  { clave: "abdomen", rotulo: "Abdomen y pelvis" },
  { clave: "msk", rotulo: "Musculoesquelético" },
  { clave: "mama", rotulo: "Mama" },
  { clave: "vascular", rotulo: "Vascular" },
  { clave: "cuello", rotulo: "Cabeza y cuello" },
  { clave: "otro", rotulo: "General y otros" },
];

const TIPOS_MATERIAL = [
  { clave: "clase", rotulo: "Clase" },
  { clave: "paper", rotulo: "Paper" },
  { clave: "protocolo", rotulo: "Protocolo" },
  { clave: "guia", rotulo: "Guía" },
  { clave: "caso", rotulo: "Caso" },
  { clave: "video", rotulo: "Video" },
  { clave: "otro", rotulo: "Otro" },
];

const CLAVES_ESTANTE = ESTANTES.map((e) => e.clave);
const CLAVES_TIPO_MATERIAL = TIPOS_MATERIAL.map((t) => t.clave);
const TEMA_MAX = 120;

const rotuloEstante = (clave) =>
  ESTANTES.find((e) => e.clave === clave)?.rotulo || null;
const rotuloTipoMaterial = (clave) =>
  TIPOS_MATERIAL.find((t) => t.clave === clave)?.rotulo || null;

// Minúsculas, sin tildes, con todo lo que no sea letra o número como espacio.
const normalizarTexto = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const escaparRegex = (valor) =>
  String(valor).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Expresión para buscar en Mongo «sin tildes ni mayúsculas»: cada vocal admite
// sus variantes acentuadas, la n admite ñ. Se arma desde el texto normalizado
// (sin tildes), así «tórax», «TORAX» y «torax» buscan lo mismo.
// Las mayúsculas acentuadas van explícitas: no depender de cómo pliega
// mayúsculas el motor de expresiones de Mongo fuera de ASCII.
const VARIANTES = {
  a: "aáàäâãÁÀÄÂÃ",
  e: "eéèëêÉÈËÊ",
  i: "iíìïîÍÌÏÎ",
  o: "oóòöôõÓÒÖÔÕ",
  u: "uúùüûÚÙÜÛ",
  n: "nñÑ",
  c: "cçÇ",
};
const regexSinTildes = (texto) => {
  const base = String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const patron = [...base]
    .map((ch) => {
      if (VARIANTES[ch]) return `[${VARIANTES[ch]}]`;
      if (ch === " ") return "\\s+";
      return escaparRegex(ch);
    })
    .join("");
  return new RegExp(patron, "i");
};

const vacio = (v) => v === undefined || v === null || v === "";

// Valida estante/tipoMaterial/tema de un cuerpo de petición.
// - Campo ausente (undefined): no se toca (`cambios` no lo trae).
// - "" o null: se limpia (solo si `permitirLimpiar`, p. ej. en la edición).
// - Valor fuera de la lista o tema demasiado largo: error 400.
// Devuelve { cambios, error }.
const validarClasificacion = (body = {}, { permitirLimpiar = false } = {}) => {
  const cambios = {};
  const { estante, tipoMaterial, tema } = body || {};

  if (estante !== undefined) {
    if (vacio(estante)) {
      if (permitirLimpiar) cambios.estante = null;
    } else if (typeof estante !== "string" || !CLAVES_ESTANTE.includes(estante.trim())) {
      return {
        error: `estante inválido. Valores aceptados: ${CLAVES_ESTANTE.join(", ")}.`,
      };
    } else {
      cambios.estante = estante.trim();
    }
  }

  if (tipoMaterial !== undefined) {
    if (vacio(tipoMaterial)) {
      if (permitirLimpiar) cambios.tipoMaterial = null;
    } else if (
      typeof tipoMaterial !== "string" ||
      !CLAVES_TIPO_MATERIAL.includes(tipoMaterial.trim())
    ) {
      return {
        error: `tipoMaterial inválido. Valores aceptados: ${CLAVES_TIPO_MATERIAL.join(", ")}.`,
      };
    } else {
      cambios.tipoMaterial = tipoMaterial.trim();
    }
  }

  if (tema !== undefined) {
    if (vacio(tema) || (typeof tema === "string" && !tema.trim())) {
      if (permitirLimpiar) cambios.tema = null;
    } else if (typeof tema !== "string") {
      return { error: "tema debe ser texto." };
    } else {
      const limpio = tema.replace(/\s+/g, " ").trim();
      if (limpio.length > TEMA_MAX) {
        return { error: `tema admite hasta ${TEMA_MAX} caracteres.` };
      }
      cambios.tema = limpio;
    }
  }

  return { cambios, error: null };
};

// Aplica `cambios` (de validarClasificacion) a un documento File de Mongoose,
// marcando que lo puso una persona. null → se borra el campo.
const aplicarClasificacionManual = (file, cambios) => {
  let toco = false;
  for (const campo of ["estante", "tipoMaterial", "tema"]) {
    if (!(campo in cambios)) continue;
    file[campo] = cambios[campo] === null ? undefined : cambios[campo];
    toco = true;
  }
  if (toco && ("estante" in cambios || "tipoMaterial" in cambios)) {
    file.clasificacionOrigen = "persona";
    file.clasificadoAt = new Date();
  }
  return toco;
};

// Campos para File.create a partir de `cambios` (nulls fuera).
const camposDeCreacion = (cambios = {}) => {
  const campos = {};
  for (const campo of ["estante", "tipoMaterial", "tema"]) {
    if (!vacio(cambios[campo])) campos[campo] = cambios[campo];
  }
  if (campos.estante || campos.tipoMaterial) {
    campos.clasificacionOrigen = "persona";
    campos.clasificadoAt = new Date();
  }
  return campos;
};

const catalogoClasificacion = () => ({
  estantes: ESTANTES.map((e) => ({ ...e })),
  tiposMaterial: TIPOS_MATERIAL.map((t) => ({ ...t })),
  temaMax: TEMA_MAX,
});

export {
  ESTANTES,
  TIPOS_MATERIAL,
  CLAVES_ESTANTE,
  CLAVES_TIPO_MATERIAL,
  TEMA_MAX,
  rotuloEstante,
  rotuloTipoMaterial,
  normalizarTexto,
  regexSinTildes,
  escaparRegex,
  validarClasificacion,
  aplicarClasificacionManual,
  camposDeCreacion,
  catalogoClasificacion,
};
