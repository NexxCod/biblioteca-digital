// backend/scripts/proponer-clasificacion.js
//
// Migración EN SECO: propone estante y tipo de material para todo lo que ya
// existe y no los tiene, con el MISMO sugeridor del panel «Orden»
// (utils/sugeridorClasificacion.js). Por defecto NO escribe nada: imprime las
// propuestas y un resumen. Solo escribe con --aplicar, y aun así respeta la
// regla del panel: llena estante/tipo VACÍOS, nunca pisa lo que ya tiene valor
// (lo puso una persona), y deja constancia en AuditLog a nombre de --actor.
//
// Uso (desde la carpeta del backend, con MONGO_URI en el entorno o en .env):
//   node scripts/proponer-clasificacion.js                       # en seco
//   node scripts/proponer-clasificacion.js --json propuestas.json  # en seco + archivo
//   node scripts/proponer-clasificacion.js --aplicar --actor admin@ejemplo.cl
//   node scripts/proponer-clasificacion.js --aplicar --actor admin@ejemplo.cl --campos estante
//
//   --campos estante,tipoMaterial  qué campos aplicar (por defecto los dos).
//   --actor <email>                cuenta admin a cuyo nombre queda el AuditLog
//                                  (obligatorio con --aplicar).

import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  construirMapaCarpetas,
  proponerClasificaciones,
  planClasificar,
  resumenPlan,
  ejecutarPlan,
} from "../utils/orden.js";

const CAMPOS_VALIDOS = ["estante", "tipoMaterial"];

const leerArgumentos = (argv) => {
  const opciones = { aplicar: false, json: null, actor: null, campos: [...CAMPOS_VALIDOS] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--aplicar") opciones.aplicar = true;
    else if (a === "--json") opciones.json = argv[++i];
    else if (a === "--actor") opciones.actor = argv[++i];
    else if (a === "--campos") {
      opciones.campos = String(argv[++i] || "")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
    } else if (a === "--ayuda" || a === "--help") opciones.ayuda = true;
    else throw new Error(`Argumento desconocido: ${a}`);
  }
  const malos = opciones.campos.filter((c) => !CAMPOS_VALIDOS.includes(c));
  if (malos.length || !opciones.campos.length) {
    throw new Error(`--campos acepta: ${CAMPOS_VALIDOS.join(", ")}.`);
  }
  if (opciones.aplicar && !opciones.actor) {
    throw new Error("--aplicar exige --actor <email de un admin>.");
  }
  return opciones;
};

// Núcleo testeable: no sabe de Mongo. `repo` = { listarCarpetas,
// listarArchivos, fijarSiVacio, marcarOrigen, auditar }.
const correrMigracion = async ({ repo, aplicar = false, campos = CAMPOS_VALIDOS, actor = null }) => {
  const mapa = construirMapaCarpetas(await repo.listarCarpetas());
  const archivos = await repo.listarArchivos({
    $or: [{ estante: null }, { tipoMaterial: null }],
  });
  const propuestas = proponerClasificaciones(archivos, mapa);

  const cambios = propuestas
    .map((p) => {
      const c = { id: p.id };
      for (const campo of campos) {
        if (p.sugerencia[campo]) c[campo] = p.sugerencia[campo].valor;
      }
      return c;
    })
    .filter((c) => Object.keys(c).length > 1);

  const porId = new Map(archivos.map((f) => [String(f._id), f]));
  const plan = planClasificar(cambios, porId);
  const resumen = {
    sinClasificar: propuestas.length,
    conSugerencia: cambios.length,
    sinSugerencia: propuestas.length - cambios.length,
    ...resumenPlan(plan),
  };

  if (!aplicar) return { aplicado: false, propuestas, resumen };

  const hecho = await ejecutarPlan(plan, {
    fijarSiVacio: repo.fijarSiVacio,
    marcarOrigen: repo.marcarOrigen,
  });
  if (hecho.archivos > 0) {
    await repo.auditar({
      req: { user: actor },
      action: "classify_files",
      targetType: "file",
      targetId: null,
      targetName: `${hecho.archivos} archivo(s)`,
      metadata: {
        origen: "migracion",
        archivos: hecho.archivos,
        campos: hecho.campos,
        cambios: plan.aplicar
          .filter((a) => hecho.ids.includes(a.id))
          .slice(0, 500)
          .map((a) => ({ id: a.id, ...a.set })),
      },
    });
  }
  return { aplicado: true, propuestas, resumen, hecho };
};

const imprimir = ({ propuestas, resumen, aplicado, hecho }) => {
  for (const p of propuestas) {
    const partes = Object.entries(p.sugerencia).map(([campo, s]) =>
      s ? `${campo}=${s.valor} (${s.motivo})` : `${campo}=— (sin sugerencia clara)`
    );
    console.log(`${p.id}\t${p.carpeta.ruta} / ${p.titulo}\t${partes.join("  ")}`);
  }
  console.log("");
  console.log(`Sin estante o tipo: ${resumen.sinClasificar}`);
  console.log(`Con alguna sugerencia: ${resumen.conSugerencia} (estante: ${resumen.porCampo.estante}, tipo: ${resumen.porCampo.tipoMaterial})`);
  console.log(`Sin sugerencia clara (quedan en «Por ordenar»): ${resumen.sinSugerencia}`);
  if (aplicado) {
    console.log(`APLICADO: ${hecho.archivos} archivo(s), ${hecho.campos} campo(s).`);
  } else {
    console.log("EN SECO: no se escribió nada. Para aplicar: --aplicar --actor <email>.");
  }
};

const main = async () => {
  const opciones = leerArgumentos(process.argv.slice(2));
  if (opciones.ayuda) {
    console.log("Ver el encabezado de scripts/proponer-clasificacion.js o README («Migración en seco»).");
    return;
  }
  const { default: mongoose } = await import("mongoose");
  await import("dotenv/config");
  if (!process.env.MONGO_URI) throw new Error("Falta MONGO_URI.");
  await mongoose.connect(process.env.MONGO_URI);
  try {
    const { repoOrdenMongo } = await import("../controllers/ordenController.js");
    const { logAudit } = await import("../utils/auditLog.js");
    let actor = null;
    if (opciones.aplicar) {
      const { default: User } = await import("../models/User.js");
      actor = await User.findOne({ email: opciones.actor.toLowerCase().trim() })
        .select("_id email username role")
        .lean();
      if (!actor || actor.role !== "admin") {
        throw new Error("--actor debe ser el email de una cuenta admin existente.");
      }
    }
    const resultado = await correrMigracion({
      repo: { ...repoOrdenMongo, auditar: logAudit },
      aplicar: opciones.aplicar,
      campos: opciones.campos,
      actor,
    });
    imprimir(resultado);
    if (opciones.json) {
      await writeFile(opciones.json, JSON.stringify(resultado.propuestas, null, 2), "utf8");
      console.log(`Propuestas guardadas en ${opciones.json}`);
    }
  } finally {
    await mongoose.disconnect();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error?.message || error);
    process.exit(1);
  });
}

export { correrMigracion, leerArgumentos };
