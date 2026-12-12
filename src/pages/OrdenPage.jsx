import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { useAuth } from "../contexts/AuthContext";
import PaginaBiblioteca from "../components/PaginaBiblioteca";
import Modal from "../components/Modal";
import Icono from "../components/Icono";
import EditItemModal from "../components/Modals/EditItemModal";
import ordenService from "../services/ordenService";
import fileService from "../services/fileService";
import groupService from "../services/groupService";
import { olvidarConteosPorEstante } from "../hooks/useConteosPorEstante";
import { ESTANTES, TIPOS_MATERIAL, rotuloEstante, rotuloTipoMaterial } from "../utils/clasificacion";
import { formatearTamano } from "../utils/tipoDeArchivo";

// Panel «Orden» (admin y docente). Proponer no es decidir: aquí todo es una
// propuesta, y cada cambio pide una vista previa al backend («cuántos
// cambian») y después la confirmación de una persona. Nada se aplica solo.

const PESTANAS = [
  { clave: "clasificar", rotulo: "Clasificar", icono: "estante" },
  { clave: "duplicados", rotulo: "Duplicados", icono: "versiones" },
  { clave: "carpetas", rotulo: "Carpetas", icono: "carpeta" },
  { clave: "sin-descripcion", rotulo: "Sin descripción", icono: "lapiz" },
];

const contar = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const MOTIVOS_OMITIDO = {
  ya_clasificado: "ya tenía estante o tipo (no se pisa lo puesto)",
  sin_permiso: "no está a tu cargo",
  no_existe: "ya no existe",
  sin_cambios: "no había nada que cambiar",
};

const mensajeDe = (err, porDefecto) => err?.message || porDefecto;

function Cargando({ texto = "Cargando…" }) {
  return (
    <p className="flex items-center gap-2 py-6 text-sm text-muted" role="status">
      <span className="spinner" aria-hidden="true" />
      {texto}
    </p>
  );
}

function ErrorConReintento({ texto, alReintentar }) {
  return (
    <div className="status-error flex flex-wrap items-center justify-between gap-3" role="alert">
      <span>{texto}</span>
      <button type="button" onClick={alReintentar} className="app-button-secondary btn-sm">
        <Icono nombre="recargar" />
        Reintentar
      </button>
    </div>
  );
}

/** La ventana «¿Confirmas?»: dice qué cambia y espera el sí. */
function DialogoConfirmar({ titulo, children, textoConfirmar, alConfirmar, alCerrar, ocupado, deshabilitado }) {
  return (
    <Modal isOpen onClose={ocupado ? () => {} : alCerrar} title={titulo}>
      <div className="space-y-4">
        <div className="space-y-2 text-sm text-ink">{children}</div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={alCerrar} disabled={ocupado} className="app-button-ghost">
            Cancelar
          </button>
          <button
            type="button"
            onClick={alConfirmar}
            disabled={ocupado || deshabilitado}
            className="app-button-primary"
            autoFocus
          >
            {ocupado ? <span className="spinner" aria-hidden="true" /> : <Icono nombre="seleccionar" />}
            {textoConfirmar}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ── Clasificar ────────────────────────────────────────────────────────────

function FilaClasificar({ archivo, eleccion, alElegir, marcado, alMarcar, alConfirmarUno }) {
  const campos = archivo.falta || [];
  return (
    <li className="card p-3.5">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={marcado}
          onChange={alMarcar}
          className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]"
          aria-label={`Marcar ${archivo.titulo}`}
        />
        <div className="min-w-0 flex-1">
          <Link to={`/file/${archivo.id}`} className="font-semibold text-ink hover:underline">
            {archivo.titulo}
          </Link>
          <p className="truncate text-xs text-muted">
            <Icono nombre="carpeta" tamano={12} className="mr-1 inline align-[-1px]" />
            {archivo.carpeta?.ruta || "Sin carpeta"}
          </p>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            {["estante", "tipoMaterial"].map((campo) => {
              const falta = campos.includes(campo);
              const sugerencia = archivo.sugerencia?.[campo];
              const opciones = campo === "estante" ? ESTANTES : TIPOS_MATERIAL;
              const rotulo = campo === "estante" ? "Estante" : "Tipo";
              const idCampo = `orden-${archivo.id}-${campo}`;
              if (!falta) {
                return (
                  <div key={campo}>
                    <p className="field-label">{rotulo}</p>
                    <p className="text-sm text-ink">
                      {campo === "estante" ? rotuloEstante(archivo.estante) : rotuloTipoMaterial(archivo.tipoMaterial)}{" "}
                      <span className="text-xs text-muted">(ya puesto, no se toca)</span>
                    </p>
                  </div>
                );
              }
              return (
                <div key={campo}>
                  <label className="field-label" htmlFor={idCampo}>
                    {rotulo}
                  </label>
                  <select
                    id={idCampo}
                    value={eleccion?.[campo] ?? ""}
                    onChange={(e) => alElegir(campo, e.target.value)}
                    className="app-select"
                    aria-describedby={sugerencia ? `${idCampo}-motivo` : undefined}
                  >
                    <option value="">{sugerencia ? "Dejar vacío" : "Sin propuesta: elegir…"}</option>
                    {opciones.map((o) => (
                      <option key={o.clave} value={o.clave}>
                        {o.rotulo}
                        {sugerencia?.valor === o.clave ? " (propuesto)" : ""}
                      </option>
                    ))}
                  </select>
                  {sugerencia ? (
                    <p id={`${idCampo}-motivo`} className="mt-1 text-xs text-muted">
                      {sugerencia.motivo}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted">Nada en la carpeta ni en el nombre lo dice con claridad.</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          onClick={alConfirmarUno}
          className="app-button-secondary btn-sm hidden shrink-0 sm:inline-flex"
        >
          Confirmar
        </button>
      </div>
      <button type="button" onClick={alConfirmarUno} className="app-button-secondary btn-sm mt-3 w-full sm:hidden">
        Confirmar este
      </button>
    </li>
  );
}

function PestanaClasificar({ alCambiarTotal }) {
  const [pagina, setPagina] = useState(1);
  const [soloConSugerencia, setSoloConSugerencia] = useState(true);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [elecciones, setElecciones] = useState({}); // id → { estante, tipoMaterial }
  const [marcados, setMarcados] = useState(() => new Set());
  const [vistaPrevia, setVistaPrevia] = useState(null); // { cambios, resumen }
  const [aplicando, setAplicando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const d = await ordenService.sugerencias({ pagina, limite: 25, soloConSugerencia });
      setDatos(d);
      // Lo propuesto entra ya elegido; la persona lo cambia o lo deja vacío.
      const iniciales = {};
      for (const a of d.archivos || []) {
        iniciales[a.id] = {};
        for (const campo of a.falta || []) {
          iniciales[a.id][campo] = a.sugerencia?.[campo]?.valor || "";
        }
      }
      setElecciones(iniciales);
      setMarcados(new Set());
    } catch (err) {
      setError(mensajeDe(err, "No se pudieron cargar las propuestas."));
    } finally {
      setCargando(false);
    }
  }, [pagina, soloConSugerencia]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const archivos = useMemo(() => datos?.archivos || [], [datos]);
  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / (datos.limite || 25))) : 1;

  const cambioDe = (id) => {
    const e = elecciones[id] || {};
    const c = { id };
    if (e.estante) c.estante = e.estante;
    if (e.tipoMaterial) c.tipoMaterial = e.tipoMaterial;
    return c.estante || c.tipoMaterial ? c : null;
  };

  const pedirVistaPrevia = async (ids) => {
    const cambios = ids.map(cambioDe).filter(Boolean);
    if (!cambios.length) {
      toast.error("Elige al menos un estante o un tipo antes de confirmar.");
      return;
    }
    try {
      const resumen = await ordenService.clasificar(cambios, { confirmar: false });
      setVistaPrevia({ cambios, resumen });
    } catch (err) {
      toast.error(mensajeDe(err, "No se pudo preparar la vista previa."));
    }
  };

  const confirmar = async () => {
    if (!vistaPrevia) return;
    setAplicando(true);
    try {
      const r = await ordenService.clasificar(vistaPrevia.cambios, { confirmar: true });
      const n = r?.aplicados?.archivos || 0;
      toast.success(n ? `Listo: ${contar(n, "archivo ordenado", "archivos ordenados")}.` : "No cambió nada.");
      olvidarConteosPorEstante();
      setVistaPrevia(null);
      await cargar();
      alCambiarTotal?.();
    } catch (err) {
      toast.error(mensajeDe(err, "No se pudo aplicar."));
    } finally {
      setAplicando(false);
    }
  };

  const conPropuesta = archivos.filter((a) => cambioDe(a.id));
  const todosMarcados = conPropuesta.length > 0 && conPropuesta.every((a) => marcados.has(a.id));
  const alternarTodos = () =>
    setMarcados(todosMarcados ? new Set() : new Set(conPropuesta.map((a) => a.id)));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Archivos sin estante o sin tipo, con lo que proponemos y por qué. Revisa, cambia lo que no
        corresponda y confirma. Solo se llenan campos vacíos: lo que ya puso una persona no se toca.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-[40px] items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--accent)]"
            checked={soloConSugerencia}
            onChange={(e) => {
              setSoloConSugerencia(e.target.checked);
              setPagina(1);
            }}
          />
          Solo los que tienen propuesta
        </label>
        {datos && (
          <span className="text-sm text-muted">
            {contar(datos.total, "archivo", "archivos")}
            {soloConSugerencia ? " con propuesta" : " por ordenar"}
            {!soloConSugerencia && ` · ${datos.conSugerencia} con propuesta`}
          </span>
        )}
      </div>

      {error && <ErrorConReintento texto={error} alReintentar={cargar} />}
      {cargando && !datos && <Cargando texto="Buscando qué proponer…" />}

      {datos && !archivos.length && !cargando && (
        <div className="empty-state !py-12">
          <p className="es-title">Nada por clasificar aquí</p>
          <p className="es-hint">
            {soloConSugerencia
              ? "No quedan archivos con una propuesta clara. Desmarca «Solo los que tienen propuesta» para ver el resto."
              : "Todo lo que está a tu cargo ya tiene estante y tipo."}
          </p>
        </div>
      )}

      {archivos.length > 0 && (
        <>
          <section
            aria-label="Confirmar en lote"
            className="sticky top-[60px] z-20 flex flex-wrap items-center justify-between gap-3 rounded-card border border-accent/50 bg-accent-soft px-4 py-3 shadow-card md:top-[70px]"
          >
            <label className="flex min-h-[40px] items-center gap-2 text-sm font-semibold text-ink">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[var(--accent)]"
                checked={todosMarcados}
                onChange={alternarTodos}
              />
              Todos los de esta página con propuesta
            </label>
            <button
              type="button"
              onClick={() => pedirVistaPrevia([...marcados])}
              disabled={!marcados.size}
              className="app-button-primary"
            >
              <Icono nombre="seleccionar" />
              Revisar y confirmar {marcados.size ? `(${marcados.size})` : ""}
            </button>
          </section>

          <ul className="space-y-2.5" aria-busy={cargando}>
            {archivos.map((a) => (
              <FilaClasificar
                key={a.id}
                archivo={a}
                eleccion={elecciones[a.id]}
                alElegir={(campo, valor) =>
                  setElecciones((prev) => ({ ...prev, [a.id]: { ...prev[a.id], [campo]: valor } }))
                }
                marcado={marcados.has(a.id)}
                alMarcar={() =>
                  setMarcados((prev) => {
                    const next = new Set(prev);
                    if (next.has(a.id)) next.delete(a.id);
                    else next.add(a.id);
                    return next;
                  })
                }
                alConfirmarUno={() => pedirVistaPrevia([a.id])}
              />
            ))}
          </ul>

          {totalPaginas > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-between gap-2 border-t border-line pt-4">
              <span className="text-sm text-muted">
                Página {pagina} de {totalPaginas}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPagina((p) => Math.max(1, p - 1))}
                  disabled={pagina <= 1 || cargando}
                  className="app-button-secondary"
                >
                  <Icono nombre="atras" />
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                  disabled={pagina >= totalPaginas || cargando}
                  className="app-button-secondary"
                >
                  Siguiente
                  <Icono nombre="chevron-der" />
                </button>
              </div>
            </nav>
          )}
        </>
      )}

      {vistaPrevia && (
        <DialogoConfirmar
          titulo="Confirmar la clasificación"
          textoConfirmar={`Aplicar a ${contar(vistaPrevia.resumen.cambiarian, "archivo", "archivos")}`}
          alConfirmar={confirmar}
          alCerrar={() => setVistaPrevia(null)}
          ocupado={aplicando}
          deshabilitado={!vistaPrevia.resumen.cambiarian}
        >
          <p className="font-semibold">
            {vistaPrevia.resumen.cambiarian
              ? `Cambiarían ${contar(vistaPrevia.resumen.cambiarian, "archivo", "archivos")}: ${contar(
                  vistaPrevia.resumen.porCampo?.estante || 0,
                  "estante",
                  "estantes"
                )} y ${contar(vistaPrevia.resumen.porCampo?.tipoMaterial || 0, "tipo", "tipos")}.`
              : "Ninguno cambiaría."}
          </p>
          {vistaPrevia.resumen.archivos?.length > 0 && (
            <ul className="max-h-[220px] space-y-1 overflow-y-auto rounded-ctl border border-line bg-surface-2 p-2.5 text-[13px]">
              {vistaPrevia.resumen.archivos.map((a) => (
                <li key={a.id}>
                  <span className="font-semibold">{a.titulo}</span>
                  <span className="text-muted">
                    {" → "}
                    {[
                      a.set?.estante && rotuloEstante(a.set.estante),
                      a.set?.tipoMaterial && rotuloTipoMaterial(a.set.tipoMaterial),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {vistaPrevia.resumen.omitidos?.length > 0 && (
            <p className="text-muted">
              {contar(vistaPrevia.resumen.omitidos.length, "se omite", "se omiten")}:{" "}
              {[...new Set(vistaPrevia.resumen.omitidos.map((o) => MOTIVOS_OMITIDO[o.motivo] || o.motivo))].join("; ")}.
            </p>
          )}
        </DialogoConfirmar>
      )}
    </div>
  );
}

// ── Duplicados (solo mostrar y enlazar) ──────────────────────────────────

function PestanaDuplicados() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    setError("");
    try {
      setDatos(await ordenService.duplicados());
    } catch (err) {
      setError(mensajeDe(err, "No se pudieron buscar los duplicados."));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (error) return <ErrorConReintento texto={error} alReintentar={cargar} />;
  if (!datos) return <Cargando texto="Buscando posibles duplicados…" />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Archivos con el mismo nombre y el mismo tamaño, o el mismo enlace. Aquí solo se muestran:
        ábrelos y decide tú cuál queda (bórralo o muévelo desde su carpeta).
      </p>
      {!datos.grupos?.length ? (
        <div className="empty-state !py-12">
          <p className="es-title">No encontramos duplicados</p>
          <p className="es-hint">Nada tiene el mismo nombre y tamaño, ni el mismo enlace.</p>
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold text-ink">
            {contar(datos.total, "grupo de posibles duplicados", "grupos de posibles duplicados")}
            {datos.total > datos.grupos.length ? ` (se muestran los primeros ${datos.grupos.length})` : ""}
          </p>
          <ul className="space-y-3">
            {datos.grupos.map((g, i) => (
              <li key={i} className="card p-3.5">
                <p className="rotulo mb-2">{g.motivo}</p>
                <ul className="divide-y divide-[var(--line)]">
                  {g.archivos.map((a) => (
                    <li key={a.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <Link to={`/file/${a.id}`} className="font-semibold text-ink hover:underline">
                          {a.titulo}
                        </Link>
                        <p className="truncate text-xs text-muted">
                          {a.carpeta?.ruta || "Sin carpeta"}
                          {a.size ? ` · ${formatearTamano(a.size)}` : ""}
                          {a.creadoAt ? ` · ${format(new Date(a.creadoAt), "dd/MM/yyyy")}` : ""}
                        </p>
                      </div>
                      {a.carpeta?.id && (
                        <Link to={`/folder/${a.carpeta.id}`} className="app-button-ghost btn-sm shrink-0">
                          <Icono nombre="carpeta" />
                          Ver su carpeta
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// ── Carpetas por simplificar ─────────────────────────────────────────────

function PestanaCarpetas() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [dialogo, setDialogo] = useState(null); // { tipo, carpeta, vista }
  const [aplicando, setAplicando] = useState(false);

  const cargar = useCallback(async () => {
    setError("");
    try {
      setDatos(await ordenService.carpetas());
    } catch (err) {
      setError(mensajeDe(err, "No se pudieron revisar las carpetas."));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const preparar = async (tipo, carpeta) => {
    try {
      let vista = null;
      if (tipo === "archivar") vista = await ordenService.archivarCarpeta(carpeta.id);
      if (tipo === "subir_contenido") vista = await ordenService.subirContenido(carpeta.id);
      setDialogo({ tipo, carpeta, vista });
    } catch (err) {
      toast.error(mensajeDe(err, "No se pudo preparar el cambio."));
    }
  };

  const confirmar = async () => {
    if (!dialogo) return;
    setAplicando(true);
    try {
      const { tipo, carpeta } = dialogo;
      if (tipo === "archivar") {
        await ordenService.archivarCarpeta(carpeta.id, { confirmar: true });
        toast.success("Carpeta archivada. Ya no aparece en las colecciones.");
      } else if (tipo === "subir_contenido") {
        const r = await ordenService.subirContenido(carpeta.id, { confirmar: true });
        toast.success(
          `Listo: ${contar(r?.movidos?.archivos || 0, "archivo", "archivos")} y ${contar(
            r?.movidos?.subcarpetas || 0,
            "subcarpeta",
            "subcarpetas"
          )} subieron un nivel.`
        );
      } else if (tipo === "desarchivar") {
        await ordenService.desarchivarCarpeta(carpeta.id);
        toast.success("La carpeta vuelve a aparecer en las colecciones.");
      }
      olvidarConteosPorEstante();
      setDialogo(null);
      await cargar();
    } catch (err) {
      toast.error(mensajeDe(err, "No se pudo aplicar."));
    } finally {
      setAplicando(false);
    }
  };

  if (error) return <ErrorConReintento texto={error} alReintentar={cargar} />;
  if (!datos) return <Cargando texto="Revisando las carpetas…" />;

  const v = dialogo?.vista;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Carpetas vacías, con un solo archivo o a más de 3 niveles de profundidad. Archivar no borra
        nada (se puede deshacer) y subir el contenido solo lo mueve a la carpeta de arriba.
      </p>

      {!datos.carpetas?.length ? (
        <div className="empty-state !py-12">
          <p className="es-title">Las carpetas están en orden</p>
          <p className="es-hint">Ninguna está vacía, con un solo archivo ni demasiado profunda.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {datos.carpetas.map((p) => (
            <li key={p.carpeta.id} className="card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center">
              <span className="glifo-tipo tipo-carpeta" style={{ width: 40, height: 40 }} aria-hidden="true">
                <Icono nombre="carpeta" tamano={20} />
              </span>
              <div className="min-w-0 flex-1">
                <Link to={`/folder/${p.carpeta.id}`} className="font-semibold text-ink hover:underline">
                  {p.carpeta.nombre}
                </Link>
                <p className="truncate text-xs text-muted">{p.carpeta.ruta}</p>
                <p className="mt-1 text-[13px] text-ink">{p.motivos.join(" ")}</p>
                <p className="text-xs text-muted">
                  {contar(p.vistaPrevia.archivos, "archivo", "archivos")} ·{" "}
                  {contar(p.vistaPrevia.subcarpetas, "subcarpeta", "subcarpetas")}
                </p>
              </div>
              {p.accion === "archivar" && (
                <button type="button" onClick={() => preparar("archivar", p.carpeta)} className="app-button-secondary">
                  <Icono nombre="archivar" />
                  Archivar
                </button>
              )}
              {p.accion === "subir_contenido" && (
                <button
                  type="button"
                  onClick={() => preparar("subir_contenido", p.carpeta)}
                  className="app-button-secondary"
                >
                  <Icono nombre="subir-nivel" />
                  Subir su contenido un nivel
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {datos.archivadas?.length > 0 && (
        <section aria-labelledby="archivadas-titulo" className="pt-2">
          <h3 id="archivadas-titulo" className="section-title mb-2">
            Archivadas ({datos.archivadas.length})
          </h3>
          <ul className="space-y-2">
            {datos.archivadas.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface-2 px-3.5 py-2.5">
                <span className="min-w-0 text-sm">
                  <span className="font-semibold text-ink">{c.nombre}</span>
                  <span className="block truncate text-xs text-muted">{c.ruta}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDialogo({ tipo: "desarchivar", carpeta: c, vista: null })}
                  className="app-button-ghost btn-sm"
                >
                  Desarchivar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {dialogo && (
        <DialogoConfirmar
          titulo={
            dialogo.tipo === "archivar"
              ? "Archivar la carpeta"
              : dialogo.tipo === "desarchivar"
              ? "Desarchivar la carpeta"
              : "Subir el contenido un nivel"
          }
          textoConfirmar={
            dialogo.tipo === "archivar" ? "Archivar" : dialogo.tipo === "desarchivar" ? "Desarchivar" : "Subir el contenido"
          }
          alConfirmar={confirmar}
          alCerrar={() => setDialogo(null)}
          ocupado={aplicando}
          deshabilitado={dialogo.tipo === "subir_contenido" && v?.puedeConfirmar === false}
        >
          {dialogo.tipo === "archivar" && (
            <>
              <p>
                «{v?.carpeta?.ruta || dialogo.carpeta.ruta}» está vacía. Dejará de aparecer en las colecciones;
                no se borra y se puede desarchivar después.
              </p>
              <p className="text-muted">
                Cambian: {contar(v?.cambian?.archivos || 0, "archivo", "archivos")} y{" "}
                {contar(v?.cambian?.subcarpetas || 0, "subcarpeta", "subcarpetas")}.
              </p>
            </>
          )}
          {dialogo.tipo === "subir_contenido" && v && (
            <>
              <p>
                Lo que hay en «{v.carpeta?.ruta}» pasa a «{v.destino?.ruta}».
              </p>
              {v.bloqueo && (
                <p className="status-warning" role="alert">
                  {v.bloqueo}
                </p>
              )}
              <p className="font-semibold">
                Cambian {contar(v.cambian?.archivos || 0, "archivo", "archivos")} y{" "}
                {contar(v.cambian?.subcarpetas || 0, "subcarpeta", "subcarpetas")}.
              </p>
              {v.conflictos?.length > 0 && (
                <p className="status-warning">
                  No se mueven {contar(v.conflictos.length, "subcarpeta", "subcarpetas")} porque ya hay una con el
                  mismo nombre arriba: {v.conflictos.map((c) => `«${c.nombre}»`).join(", ")}.
                </p>
              )}
              <p className="text-muted">No se borra nada. La carpeta queda (vacía) y luego puedes archivarla.</p>
            </>
          )}
          {dialogo.tipo === "desarchivar" && (
            <p>«{dialogo.carpeta.ruta}» vuelve a aparecer en las colecciones.</p>
          )}
        </DialogoConfirmar>
      )}
    </div>
  );
}

// ── Sin descripción ni tema ──────────────────────────────────────────────

function PestanaSinDescripcion() {
  const { user } = useAuth();
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [editando, setEditando] = useState(null);
  const [grupos, setGrupos] = useState([]);

  const cargar = useCallback(async () => {
    setError("");
    try {
      setDatos(await ordenService.sinDescripcion({ pagina, limite: 25 }));
    } catch (err) {
      setError(mensajeDe(err, "No se pudo cargar la lista."));
    }
  }, [pagina]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const completar = async (id) => {
    try {
      const file = await fileService.getFile(id);
      if (user?.role === "admin") {
        setGrupos((await groupService.listGroups().catch(() => [])) || []);
      } else {
        setGrupos(user?.groups || []);
      }
      setEditando({ ...file, type: "file" });
    } catch (err) {
      toast.error(mensajeDe(err, "No se pudo abrir el archivo."));
    }
  };

  if (error) return <ErrorConReintento texto={error} alReintentar={cargar} />;
  if (!datos) return <Cargando />;
  const totalPaginas = Math.max(1, Math.ceil(datos.total / (datos.limite || 25)));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Archivos sin descripción ni tema: son los más difíciles de encontrar. Una línea o un tema
        («Absceso cerebral») basta.
      </p>
      {!datos.archivos?.length ? (
        <div className="empty-state !py-12">
          <p className="es-title">Todos tienen descripción o tema</p>
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold text-ink">{contar(datos.total, "archivo", "archivos")}</p>
          <ul className="space-y-2">
            {datos.archivos.map((a) => (
              <li key={a.id} className="card flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <Link to={`/file/${a.id}`} className="font-semibold text-ink hover:underline">
                    {a.titulo}
                  </Link>
                  <p className="truncate text-xs text-muted">
                    {[rotuloEstante(a.estante), rotuloTipoMaterial(a.tipoMaterial), a.carpeta?.ruta]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <button type="button" onClick={() => completar(a.id)} className="app-button-secondary btn-sm">
                  <Icono nombre="lapiz" />
                  Completar
                </button>
              </li>
            ))}
          </ul>
          {totalPaginas > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-between gap-2 border-t border-line pt-4">
              <span className="text-sm text-muted">
                Página {pagina} de {totalPaginas}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPagina((p) => Math.max(1, p - 1))}
                  disabled={pagina <= 1}
                  className="app-button-secondary"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                  disabled={pagina >= totalPaginas}
                  className="app-button-secondary"
                >
                  Siguiente
                </button>
              </div>
            </nav>
          )}
        </>
      )}
      {editando && (
        <EditItemModal
          isOpen
          onClose={() => setEditando(null)}
          itemToEdit={editando}
          groupsToShow={grupos}
          onItemUpdated={cargar}
        />
      )}
    </div>
  );
}

// ── La página ─────────────────────────────────────────────────────────────

function OrdenPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [porClasificar, setPorClasificar] = useState(null);
  const pestana = PESTANAS.some((p) => p.clave === params.get("pestana"))
    ? params.get("pestana")
    : "clasificar";
  const puede = user?.role === "admin" || user?.role === "docente";

  const contarPorClasificar = useCallback(() => {
    ordenService
      .sugerencias({ limite: 1 })
      .then((d) => setPorClasificar(Number(d?.total) || 0))
      .catch(() => setPorClasificar(null));
  }, []);

  useEffect(() => {
    if (puede) contarPorClasificar();
  }, [puede, contarPorClasificar]);

  if (!puede) return <Navigate to="/" replace />;

  const elegir = (clave) => {
    const siguiente = new URLSearchParams(params);
    if (clave === "clasificar") siguiente.delete("pestana");
    else siguiente.set("pestana", clave);
    setParams(siguiente, { replace: true });
  };

  const alTeclearPestana = (e, i) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const j = (i + (e.key === "ArrowRight" ? 1 : -1) + PESTANAS.length) % PESTANAS.length;
    elegir(PESTANAS[j].clave);
    document.getElementById(`pestana-${PESTANAS[j].clave}`)?.focus();
  };

  return (
    <PaginaBiblioteca tituloMovil="Orden" rotuloMovil="Biblioteca">
      <div className="mb-4 md:mb-5">
        <p className="rotulo">{user?.role === "admin" ? "Administración" : "Docencia"}</p>
        <h1 className="mt-1 hidden text-[27px] font-bold leading-tight text-ink md:block">Orden</h1>
        <p className="mt-0.5 text-sm text-muted">
          Propuestas para que la biblioteca se encuentre mejor. Nada se aplica sin que lo confirmes.
          {user?.role === "docente" && " Ves lo que subiste y lo de las carpetas donde puedes escribir."}
        </p>
      </div>

      <div className="pestanas" role="tablist" aria-label="Qué ordenar">
        {PESTANAS.map((p, i) => (
          <button
            key={p.clave}
            id={`pestana-${p.clave}`}
            type="button"
            role="tab"
            aria-selected={pestana === p.clave}
            aria-controls={`panel-${p.clave}`}
            tabIndex={pestana === p.clave ? 0 : -1}
            onClick={() => elegir(p.clave)}
            onKeyDown={(e) => alTeclearPestana(e, i)}
          >
            <Icono nombre={p.icono} />
            {p.rotulo}
            {p.clave === "clasificar" && porClasificar > 0 && <span className="cuenta">{porClasificar}</span>}
          </button>
        ))}
      </div>

      <div id={`panel-${pestana}`} role="tabpanel" aria-labelledby={`pestana-${pestana}`}>
        {pestana === "clasificar" && <PestanaClasificar alCambiarTotal={contarPorClasificar} />}
        {pestana === "duplicados" && <PestanaDuplicados />}
        {pestana === "carpetas" && <PestanaCarpetas />}
        {pestana === "sin-descripcion" && <PestanaSinDescripcion />}
      </div>
    </PaginaBiblioteca>
  );
}

export default OrdenPage;
