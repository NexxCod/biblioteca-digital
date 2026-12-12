import React, { useEffect, useMemo, useState } from "react";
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
import useArchivosVisibles from "../hooks/useArchivosVisibles";
import useFavorites from "../hooks/useFavorites";
import usePersistedState from "../hooks/usePersistedState";
import groupService from "../services/groupService";
import {
  ESTANTES,
  TIPOS_MATERIAL,
  ROLES_QUE_SUBEN,
  normalizarTexto,
} from "../utils/clasificacion";

const POR_PAGINA = 48;
const contar = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Un estante (p. ej. Neuro) con chips de tipo para filtrar: Clase, Paper,
 * Protocolo, Guía, Caso, Video, Otro. El tipo elegido queda en la dirección
 * (?tipo=paper) para poder compartir «los papers de Neuro». «Subir aquí»
 * abre la subida con este estante (y el tipo elegido) ya puestos.
 */
function EstantePage() {
  const { clave } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { archivos, cargando, error, recargar } = useArchivosVisibles();
  const { favoriteIds, toggle: toggleFavorite } = useFavorites(Boolean(user));
  const [viewMode, setViewMode] = usePersistedState("library:viewMode", "grid");
  const [filtro, setFiltro] = useState("");
  const [mostrar, setMostrar] = useState(POR_PAGINA);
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

  const delEstante = useMemo(
    () => archivos.filter((f) => f.estante === clave),
    [archivos, clave]
  );

  const porTipo = useMemo(() => {
    const m = new Map();
    for (const f of delEstante) {
      const t = f.tipoMaterial || "";
      m.set(t, (m.get(t) || 0) + 1);
    }
    return m;
  }, [delEstante]);

  const visibles = useMemo(() => {
    const q = normalizarTexto(filtro);
    return delEstante
      .filter((f) => {
        if (tipo === "sin-tipo") return !f.tipoMaterial;
        return !tipo || f.tipoMaterial === tipo;
      })
      .filter((f) => {
        if (!q) return true;
        return normalizarTexto(
          [f.filename, f.tema, f.description, ...(f.tags || []).map((t) => t.name)].join(" ")
        ).includes(q);
      })
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }, [delEstante, tipo, filtro]);

  useEffect(() => {
    setMostrar(POR_PAGINA);
  }, [clave, tipo, filtro]);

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
  const sinTipo = porTipo.get("") || 0;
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

  const lista = visibles.slice(0, mostrar);
  const comunes = {
    files: lista,
    isLoading: cargando && !archivos.length,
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
            {cargando ? "Cargando…" : `${contar(delEstante.length, "archivo", "archivos")} · ${estante.detalle}`}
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
            Todos <span className="cuenta">{delEstante.length}</span>
          </button>
          {TIPOS_MATERIAL.map((t) => {
            const n = porTipo.get(t.clave) || 0;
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
          {visibles.length > mostrar && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => setMostrar((m) => m + POR_PAGINA)}
                className="app-button-secondary"
              >
                Ver más ({visibles.length - mostrar} restantes)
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
