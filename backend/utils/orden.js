// backend/utils/orden.js
//
// Lógica pura del panel «Orden» (contrato de adopción, sección 4: «proponer
// no es decidir»). Nada aquí lee ni escribe la base: recibe listas y devuelve
// propuestas o planes. La usan controllers/ordenController.js (panel) y
// scripts/proponer-clasificacion.js (migración en seco), así proponen y
// aplican lo mismo.
//
// Regla que no se rompe: lo manual manda. Un plan de clasificación NUNCA
// cambia un estante o tipo que ya tiene valor (lo puso una persona al subir o
// editar, o lo confirmó antes desde una propuesta). Solo llena lo vacío; para
// cambiar algo ya puesto está la edición normal del archivo.

import {
  CLAVES_ESTANTE,
  CLAVES_TIPO_MATERIAL,
  normalizarTexto,
} from "./clasificacion.js";
import { sugerirClasificacion } from "./sugeridorClasificacion.js";

const PROFUNDIDAD_MAXIMA = 3;
const CAMPOS_CLASIFICACION = ["estante", "tipoMaterial"];
const TIPOS_ENLACE = new Set(["video_link", "generic_link"]);

const idDe = (valor) => (valor ? String(valor?._id || valor) : null);
const vacio = (v) => v === undefined || v === null || v === "";

// --- Carpetas ---

const construirMapaCarpetas = (carpetas = []) => {
  const mapa = new Map();
  for (const c of carpetas) {
    mapa.set(String(c._id), {
      id: String(c._id),
      nombre: c.name,
      padre: idDe(c.parentFolder),
      archivada: Boolean(c.archivedAt),
      createdBy: idDe(c.createdBy),
      assignedGroup: idDe(c.assignedGroup),
      original: c,
    });
  }
  return mapa;
};

// Nombres desde la raíz hasta la carpeta (a prueba de ciclos).
const rutaDe = (mapa, folderId) => {
  const nombres = [];
  const vistos = new Set();
  let actual = idDe(folderId);
  while (actual && mapa.has(actual) && !vistos.has(actual)) {
    vistos.add(actual);
    const c = mapa.get(actual);
    nombres.unshift(c.nombre);
    actual = c.padre;
  }
  return nombres;
};

const profundidadDe = (mapa, folderId) => rutaDe(mapa, folderId).length;

const resumenCarpeta = (mapa, folderId) => {
  const id = idDe(folderId);
  const ruta = rutaDe(mapa, id);
  return { id, nombre: ruta[ruta.length - 1] || null, ruta: ruta.join(" / ") };
};

// --- Archivos ---

const archivoResumido = (f, mapa) => ({
  id: String(f._id),
  titulo: f.filename,
  carpeta: resumenCarpeta(mapa, f.folder),
  estante: f.estante || null,
  tipoMaterial: f.tipoMaterial || null,
  tema: f.tema || null,
  creadoAt: f.createdAt || null,
});

// Sugerencias para los archivos a los que les falta estante o tipo. Solo se
// sugiere lo que falta; lo que ya tiene valor no se toca ni se propone.
const proponerClasificaciones = (archivos = [], mapa = new Map()) =>
  archivos
    .filter((f) => vacio(f.estante) || vacio(f.tipoMaterial))
    .map((f) => {
      const s = sugerirClasificacion({
        filename: f.filename,
        fileType: f.fileType,
        carpetas: rutaDe(mapa, f.folder),
      });
      const falta = CAMPOS_CLASIFICACION.filter((c) => vacio(f[c]));
      const sugerencia = {};
      for (const campo of falta) sugerencia[campo] = s[campo] || null;
      return { ...archivoResumido(f, mapa), falta, sugerencia };
    });

// Posibles duplicados: mismo nombre normalizado y mismo tamaño (archivos), o
// mismo enlace (enlaces). Solo se proponen: borrar es una decisión manual.
const detectarDuplicados = (archivos = [], mapa = new Map()) => {
  const grupos = new Map();
  for (const f of archivos) {
    let clave = null;
    let motivo = null;
    if (TIPOS_ENLACE.has(f.fileType)) {
      const url = String(f.secureUrl || "").trim().replace(/\/+$/, "").toLowerCase();
      if (url) {
        clave = `enlace:${url}`;
        motivo = "Mismo enlace.";
      }
    } else {
      const nombre = normalizarTexto(f.filename);
      const tam = Number(f.size || 0);
      if (nombre && tam > 0) {
        clave = `archivo:${nombre}:${tam}`;
        motivo = "Mismo nombre y mismo tamaño.";
      }
    }
    if (!clave) continue;
    if (!grupos.has(clave)) grupos.set(clave, { motivo, archivos: [] });
    grupos.get(clave).archivos.push(f);
  }
  return [...grupos.values()]
    .filter((g) => g.archivos.length > 1)
    .map((g) => ({
      motivo: g.motivo,
      archivos: g.archivos
        .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0))
        .map((f) => ({ ...archivoResumido(f, mapa), size: Number(f.size || 0) })),
    }));
};

const sinDescripcionNiTema = (archivos = [], mapa = new Map()) =>
  archivos
    .filter((f) => !String(f.description || "").trim() && !String(f.tema || "").trim())
    .map((f) => archivoResumido(f, mapa));

// Carpetas por simplificar. `conteoArchivos`: Map folderId → cantidad de
// archivos (de cualquier estado). Solo carpetas activas (no archivadas).
//   - vacía (sin archivos ni subcarpetas activas) → «archivar»;
//   - con un solo archivo y sin subcarpetas      → «subir_contenido»;
//   - a más de 3 niveles de profundidad          → «subir_contenido».
// «subir_contenido» necesita una carpeta madre: en la raíz no se propone acción.
const carpetasPorSimplificar = (mapa = new Map(), conteoArchivos = new Map()) => {
  const hijasActivas = new Map();
  for (const c of mapa.values()) {
    if (c.archivada || !c.padre) continue;
    hijasActivas.set(c.padre, (hijasActivas.get(c.padre) || 0) + 1);
  }
  const propuestas = [];
  for (const c of mapa.values()) {
    if (c.archivada) continue;
    const archivos = Number(conteoArchivos.get(c.id) || 0);
    const subcarpetas = hijasActivas.get(c.id) || 0;
    const profundidad = profundidadDe(mapa, c.id);
    const motivos = [];
    let accion = null;
    if (archivos === 0 && subcarpetas === 0) {
      motivos.push("Está vacía.");
      accion = "archivar";
    } else {
      if (archivos === 1 && subcarpetas === 0) motivos.push("Tiene un solo archivo.");
      if (profundidad > PROFUNDIDAD_MAXIMA) {
        motivos.push(`Está a ${profundidad} niveles de profundidad (más de ${PROFUNDIDAD_MAXIMA}).`);
      }
      if (motivos.length) {
        accion = c.padre ? "subir_contenido" : null;
        if (!c.padre) motivos.push("Está en la raíz: no hay un nivel al que subir su contenido.");
      }
    }
    if (!motivos.length) continue;
    propuestas.push({
      carpeta: resumenCarpeta(mapa, c.id),
      profundidad,
      motivos,
      accion,
      vistaPrevia: { archivos, subcarpetas },
    });
  }
  return propuestas.sort((a, b) => a.carpeta.ruta.localeCompare(b.carpeta.ruta, "es"));
};

// --- Clasificar (aplicar lo que una persona confirmó) ---

// Valida la lista de cambios. Devuelve { error } o { cambios } normalizados.
const MAX_CAMBIOS = 200;
const validarCambios = (cambios) => {
  if (!Array.isArray(cambios) || !cambios.length) {
    return { error: "Se espera { cambios: [ { id, estante?, tipoMaterial? } ] }." };
  }
  if (cambios.length > MAX_CAMBIOS) {
    return { error: `Se aceptan hasta ${MAX_CAMBIOS} cambios por lote.` };
  }
  const limpios = [];
  for (const c of cambios) {
    if (!c || typeof c !== "object") return { error: "Cada cambio debe ser un objeto." };
    const limpio = { id: String(c.id ?? "") };
    if (!vacio(c.estante)) {
      if (!CLAVES_ESTANTE.includes(c.estante)) {
        return { error: `estante inválido: ${String(c.estante).slice(0, 40)}.` };
      }
      limpio.estante = c.estante;
    }
    if (!vacio(c.tipoMaterial)) {
      if (!CLAVES_TIPO_MATERIAL.includes(c.tipoMaterial)) {
        return { error: `tipoMaterial inválido: ${String(c.tipoMaterial).slice(0, 40)}.` };
      }
      limpio.tipoMaterial = c.tipoMaterial;
    }
    limpios.push(limpio);
  }
  return { cambios: limpios };
};

// Plan: qué se escribiría. `archivosPorId`: Map id → archivo actual;
// `enAlcance(archivo)`: si quien confirma puede tocarlo.
const planClasificar = (cambios, archivosPorId, enAlcance = () => true) => {
  const aplicar = [];
  const omitidos = [];
  const vistos = new Set();
  for (const c of cambios) {
    if (vistos.has(c.id)) continue;
    vistos.add(c.id);
    const f = archivosPorId.get(c.id);
    if (!f) {
      omitidos.push({ id: c.id, motivo: "no_existe" });
      continue;
    }
    if (!enAlcance(f)) {
      omitidos.push({ id: c.id, motivo: "sin_permiso" });
      continue;
    }
    const set = {};
    const yaPuestos = [];
    for (const campo of CAMPOS_CLASIFICACION) {
      if (vacio(c[campo])) continue;
      if (!vacio(f[campo])) {
        yaPuestos.push(campo); // lo manual manda: nunca se pisa
        continue;
      }
      set[campo] = c[campo];
    }
    if (!Object.keys(set).length) {
      omitidos.push({
        id: c.id,
        motivo: yaPuestos.length ? "ya_clasificado" : "sin_cambios",
      });
      continue;
    }
    aplicar.push({
      id: c.id,
      titulo: f.filename,
      set,
      ...(yaPuestos.length ? { noSeTocan: yaPuestos } : {}),
    });
  }
  return { aplicar, omitidos };
};

const resumenPlan = ({ aplicar, omitidos }) => ({
  cambiarian: aplicar.length,
  porCampo: {
    estante: aplicar.filter((a) => a.set.estante).length,
    tipoMaterial: aplicar.filter((a) => a.set.tipoMaterial).length,
  },
  archivos: aplicar,
  omitidos,
});

// Escribe un plan. `fijarSiVacio(id, campo, valor)` debe escribir SOLO si el
// campo sigue vacío en la base (condición en la propia actualización), así una
// edición manual hecha entre la vista previa y la confirmación tampoco se pisa.
// Devuelve cuántos campos y archivos cambiaron de verdad.
const ejecutarPlan = async (plan, { fijarSiVacio, marcarOrigen }) => {
  let campos = 0;
  const cambiados = [];
  for (const item of plan.aplicar) {
    let tocado = false;
    for (const [campo, valor] of Object.entries(item.set)) {
      if (await fijarSiVacio(item.id, campo, valor)) {
        campos += 1;
        tocado = true;
      }
    }
    if (tocado) {
      if (marcarOrigen) await marcarOrigen(item.id);
      cambiados.push(item.id);
    }
  }
  return { archivos: cambiados.length, campos, ids: cambiados };
};

export {
  PROFUNDIDAD_MAXIMA,
  MAX_CAMBIOS,
  construirMapaCarpetas,
  rutaDe,
  profundidadDe,
  proponerClasificaciones,
  detectarDuplicados,
  sinDescripcionNiTema,
  carpetasPorSimplificar,
  validarCambios,
  planClasificar,
  resumenPlan,
  ejecutarPlan,
};
