import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import PaginaBiblioteca from "../components/PaginaBiblioteca";
import LibraryFileGrid from "../components/LibraryFileGrid";
import LibraryFileList from "../components/LibraryFileList";
import FilePreviewModal from "../components/Modals/FilePreviewModal";
import CommentsModal from "../components/Modals/CommentsModal";
import FileVersionsModal from "../components/Modals/FileVersionsModal";
import EditItemModal from "../components/Modals/EditItemModal";
import ConfirmDeleteModal from "../components/Modals/ConfirmDeleteModal";
import UploadFileModal from "../components/Modals/UploadFileModal";
import Icono from "../components/Icono";
import useConteosPorEstante from "../hooks/useConteosPorEstante";
import useFavorites from "../hooks/useFavorites";
import usePersistedState from "../hooks/usePersistedState";
import groupService from "../services/groupService";
import fileService from "../services/fileService";
import {
  ESTANTES,
  TIPOS_MATERIAL,
  ROLES_QUE_SUBEN,
} from "../utils/clasificacion";

const POR_PAGINA = 48;
const ESPERA_FILTRO_MS = 300;
const contar = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Un estante (p. ej. Neuro) con chips de tipo para filtrar: Clase, Paper,
 * Protocolo, Guía, Caso, Video, Otro. El tipo elegido queda en la dirección
 * (?tipo=paper) para poder compartir «los papers de Neuro». «Subir aquí»
 * abre la subida con este estante (y el tipo elegido) ya puestos.
 * Los conteos de los chips y la lista (filtrada, buscada y paginada) salen
 * del servidor, con la misma regla de permisos que la descarga.
 */
function EstantePage() {
  const { clave } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    conteos,
    cargando: cargandoConteos,
    error: errorConteos,
    recargar: recargarConteos,
  } = useConteosPorEstante();
  const { favoriteIds, toggle: toggleFavorite } = useFavorites(Boolean(user));
  const [viewMode, setViewMode] = usePersistedState("library:viewMode", "grid");
  const [filtro, setFiltro] = useState("");
  const [filtroAplicado, setFiltroAplicado] = useState("");
  const [archivos, setArchivos] = useState([]);
  const [paginacion, setPaginacion] = useState(null);
  const [cargandoLista, setCargandoLista] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [errorLista, setErrorLista] = useState("");
  // Solo la última petición pinta: un cambio rápido de tipo o de filtro no
  // deja que una respuesta vieja pise a la nueva.
  const pedido = useRef(0);
  const [previewFile, setPreviewFile] = useState(null);
  const [commentsFile, setCommentsFile] = useState(null);
  const [versionsFile, setVersionsFile] = useState(null);
  const [itemToEdit, setItemToEdit] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [subiendo, setSubiendo] = useState(false);
  const [grupos, setGrupos] = useState([]);

  const estante = ESTANTES.find((e) => e.clave === clave) || null;
  const tipo = params.get("tipo") || "";

  useEffect(() => {
    if (user?.role === "admin") {
      groupService
        .listGroups()
        .then((g) => setGrupos(g || []))
        .catch(() => setGrupos([]));
    } else {
      setGrupos(user?.groups || []);
    }
  }, [user]);

  // El filtro de texto se manda al servidor cuando se deja de escribir.
  useEffect(() => {
    const t = setTimeout(() => setFiltroAplicado(filtro.trim()), ESPERA_FILTRO_MS);
    return () => clearTimeout(t);
  }, [filtro]);

  const cargarPagina = useCallback(
    async (pagina) => {
      if (!estante) return;
      const n = ++pedido.current;
      if (pagina === 1) {
        setCargandoLista(true);
        setErrorLista("");
      } else {
        setCargandoMas(true);
      }
      try {
        const r = await fileService.listarEstante({
          estante: estante.clave,
          tipoMaterial: tipo && tipo !== "sin-tipo" ? tipo : undefined,
          sinTipo: tipo === "sin-tipo",
          search: filtroAplicado || undefined,
          page: pagina,
          limit: POR_PAGINA,
        });
        if (n !== pedido.current) return;
        setArchivos((prev) => (pagina === 1 ? r.items : [...prev, ...r.items]));
        setPaginacion(r.pagination);
      } catch (err) {
        if (n !== pedido.current) return;
        setErrorLista(err?.message || "No se pudo cargar el estante.");
      } finally {
        if (n === pedido.current) {
          setCargandoLista(false);
          setCargandoMas(false);
        }
      }
    },
    [estante, tipo, filtroAplicado]
  );

  useEffect(() => {
    cargarPagina(1);
  }, [cargarPagina]);

  const recargar = useCallback(() => {
    recargarConteos();
    cargarPagina(1);
  }, [recargarConteos, cargarPagina]);

  const delEstanteConteo = conteos?.estantes?.find((e) => e.clave === clave) || null;
  const totalEstante = delEstanteConteo?.archivos || 0;
  const porTipo = delEstanteConteo?.porTipo || {};
  const error = errorConteos || errorLista;

  const elegirTipo = (valor) => {
    const siguiente = new URLSearchParams(params);
    if (!valor || valor === tipo) siguiente.delete("tipo");
    else siguiente.set("tipo", valor);
    setParams(siguiente, { replace: true });
  };

  if (!estante) {
    return (
      <PaginaBiblioteca tituloMovil="Estante" rotuloMovil="Biblioteca" alVolver={() => navigate("/")}>
        <div className="empty-state !py-12">
          <p className="es-title">Ese estante no existe</p>
          <p className="es-hint">El enlace puede estar incompleto. Vuelve al inicio y elige un estante.</p>
          <Link to="/" className="app-button-secondary mt-4">
            <Icono nombre="inicio" />
            Ir a los estantes
          </Link>
        </div>
      </PaginaBiblioteca>
    );
  }

  const puedeSubir = ROLES_QUE_SUBEN.includes(user?.role);
  const sinTipo = porTipo.sinTipo || 0;
  const tipoRotulo =
    tipo === "sin-tipo" ? "sin tipo" : TIPOS_MATERIAL.find((t) => t.clave === tipo)?.rotulo;
  const textoVacio = filtro
    ? "Nada en este estante coincide con lo que escribiste."
    : tipo
    ? `Todavía no hay material de tipo «${tipoRotulo}» en ${estante.rotulo}.`
    : `Todavía no hay material en ${estante.rotulo}.`;
  const accionVacio =
    puedeSubir && !filtro ? (
      <button type="button" onClick={() => setSubiendo(true)} className="app-button-secondary">
        <Icono nombre="subir" />
        Subir el primero
      </button>
    ) : filtro ? (
      <button type="button" onClick={() => setFiltro("")} className="app-button-secondary">
        <Icono nombre="cerrar" />
        Quitar el filtro
      </button>
    ) : null;

  const totalLista = paginacion?.totalItems ?? archivos.length;
  const restantes = Math.max(totalLista - archivos.length, 0);
  const comunes = {
    files: archivos,
    isLoading: cargandoLista && !archivos.length,
    showEmptyMessage: true,
    emptyMessage: textoVacio,
    emptyAction: accionVacio,
    onPreviewClick: setPreviewFile,
    onCommentsClick: setCommentsFile,
    onFavoriteToggle: toggleFavorite,
    favoriteIds,
  };

  return (
    <PaginaBiblioteca
      tituloMovil={estante.rotulo}
      rotuloMovil="Estante"
      alVolver={() => navigate("/")}
    >
      <div className="mb-4 flex flex-col gap-3 md:mb-5 md:flex-row md:items-end md:justify-between md:gap-6">
        <div className="min-w-0">
          <nav aria-label="Ubicación" className="-mx-1.5">
            <ol className="flex items-center gap-0.5 whitespace-nowrap text-[13px]">
              <li>
                <Link
                  to="/"
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-1.5 text-muted no-underline hover:bg-surface-2 hover:text-ink"
                >
                  <Icono nombre="inicio" tamano={14} />
                  Estantes
                </Link>
              </li>
              <li aria-hidden="true" className="text-muted">
                <Icono nombre="chevron-der" tamano={14} />
              </li>
              <li>
                <span aria-current="page" className="px-1.5 font-semibold text-ink">
                  {estante.rotulo}
                </span>
              </li>
            </ol>
          </nav>
          <h1 className="mt-1 hidden items-center gap-3 text-[27px] font-bold leading-tight text-ink md:flex">
            <span
              className={`glifo-tipo estante-${estante.clave}`}
              style={{ width: 38, height: 38 }}
              aria-hidden="true"
            >
              <Icono nombre="estante" tamano={20} />
            </span>
            {estante.rotulo}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {cargandoConteos ? "Cargando…" : `${contar(totalEstante, "archivo", "archivos")} · ${estante.detalle}`}
          </p>
        </div>
        {puedeSubir && (
          <button
            type="button"
            onClick={() => setSubiendo(true)}
            className="app-button-primary w-full md:w-auto"
          >
            <Icono nombre="subir" tamano={18} />
            Subir aquí
          </button>
        )}
      </div>

      <div className="space-y-4">
        <div className="chips" role="group" aria-label="Filtrar por tipo de material">
          <button type="button" className="chip" aria-pressed={!tipo} onClick={() => elegirTipo("")}>
            Todos <span className="cuenta">{totalEstante}</span>
          </button>
          {TIPOS_MATERIAL.map((t) => {
            const n = porTipo[t.clave] || 0;
            return (
              <button
                key={t.clave}
                type="button"
                className="chip"
                aria-pressed={tipo === t.clave}
                onClick={() => elegirTipo(t.clave)}
              >
                {t.rotulo} <span className="cuenta">{n}</span>
              </button>
            );
          })}
          {sinTipo > 0 && (
            <button
              type="button"
              className="chip"
              aria-pressed={tipo === "sin-tipo"}
              onClick={() => elegirTipo("sin-tipo")}
            >
              Sin tipo <span className="cuenta">{sinTipo}</span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="solo-lector">Filtrar en este estante</span>
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
              <Icono nombre="filtros" />
            </span>
            <input
              type="search"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder={`Filtrar en ${estante.rotulo}: título, tema, etiqueta…`}
              className="app-input app-input-with-icon"
            />
          </label>
          <div className="seg" role="group" aria-label="Cómo mostrar los archivos">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode !== "list"}
              aria-label="Ver en tarjetas"
            >
              <Icono nombre="grilla" tamano={15} />
              <span className="hidden sm:inline">Tarjetas</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              aria-label="Ver en lista"
            >
              <Icono nombre="lista" tamano={15} />
              <span className="hidden sm:inline">Lista</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="status-error flex flex-wrap items-center justify-between gap-3" role="alert">
            <span>No se pudo cargar el estante. Revisa tu conexión e inténtalo de nuevo.</span>
            <button type="button" onClick={recargar} className="app-button-secondary btn-sm">
              <Icono nombre="recargar" />
              Reintentar
            </button>
          </div>
        )}

        <section aria-label={`Material de ${estante.rotulo}`}>
          {!error &&
            (viewMode === "list" ? (
              <LibraryFileList {...comunes} />
            ) : (
              <LibraryFileGrid
                {...comunes}
                user={user}
                onEditClick={(item, type) => setItemToEdit({ ...item, type })}
                onDeleteClick={(item, type) => setItemToDelete({ ...item, type })}
                onVersionsClick={setVersionsFile}
              />
            ))}
          {!errorLista && paginacion?.hasNextPage && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => cargarPagina((paginacion?.page || 1) + 1)}
                className="app-button-secondary"
                disabled={cargandoMas}
              >
                {cargandoMas ? "Cargando…" : `Ver más (${restantes} restantes)`}
              </button>
            </div>
          )}
        </section>
      </div>

      {subiendo && (
        <UploadFileModal
          isOpen={subiendo}
          onClose={() => setSubiendo(false)}
          targetFolderId={null}
          groupsToShow={grupos}
          onFileUploaded={recargar}
          estanteInicial={estante.clave}
          tipoInicial={tipo && tipo !== "sin-tipo" ? tipo : ""}
        />
      )}
      {previewFile && <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />}
      {commentsFile && <CommentsModal file={commentsFile} onClose={() => setCommentsFile(null)} />}
      {versionsFile && (
        <FileVersionsModal file={versionsFile} onClose={() => setVersionsFile(null)} onReplaced={recargar} />
      )}
      {itemToEdit && (
        <EditItemModal
          isOpen={Boolean(itemToEdit)}
          onClose={() => setItemToEdit(null)}
          itemToEdit={itemToEdit}
          groupsToShow={grupos}
          onItemUpdated={recargar}
        />
      )}
      {itemToDelete && (
        <ConfirmDeleteModal
          isOpen={Boolean(itemToDelete)}
          onClose={() => setItemToDelete(null)}
          itemToDelete={itemToDelete}
          onItemDeleted={recargar}
        />
      )}
    </PaginaBiblioteca>
  );
}

export default EstantePage;
