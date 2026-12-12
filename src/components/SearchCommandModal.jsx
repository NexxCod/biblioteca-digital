import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import searchService from "../services/searchService";
import fileService from "../services/fileService";
import useDebouncedValue from "../hooks/useDebouncedValue";
import GlifoTipo from "./GlifoTipo";
import Icono from "./Icono";
import { esEnlace, nombreDeTipo } from "../utils/tipoDeArchivo";

function flattenResults(results) {
  const items = [];
  for (const folder of results.folders || []) {
    items.push({ kind: "folder", id: folder._id, label: folder.name, data: folder });
  }
  for (const file of results.files || []) {
    items.push({
      kind: "file",
      id: file._id,
      label: file.filename,
      sublabel: [nombreDeTipo(file.fileType), file.folder?.name].filter(Boolean).join(" · "),
      data: file,
    });
  }
  for (const tag of results.tags || []) {
    items.push({ kind: "tag", id: tag._id, label: tag.name, data: tag });
  }
  return items;
}

const carpetaDe = (file) => file?.folder?._id || file?.folder || null;

/**
 * Buscar en toda la biblioteca (Ctrl K / ⌘K). Elegir un archivo lo ABRE
 * en otra pestaña: es lo que se vino a buscar. «Carpeta» (o Mayús + Enter)
 * lleva a la carpeta donde vive.
 */
function SearchCommandModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const debounced = useDebouncedValue(q, 200);
  const [results, setResults] = useState({ files: [], folders: [], tags: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Reset on open
  useEffect(() => {
    if (!isOpen) return;
    setQ("");
    setResults({ files: [], folders: [], tags: [] });
    setActiveIndex(0);
    setError("");
    setTimeout(() => inputRef.current?.focus(), 30);
  }, [isOpen]);

  // Fetch on debounced change
  useEffect(() => {
    if (!isOpen) return;
    if (!debounced.trim()) {
      setResults({ files: [], folders: [], tags: [] });
      setError("");
      return;
    }
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    searchService
      .search(debounced.trim(), controller.signal)
      .then((data) => {
        setResults(data || { files: [], folders: [], tags: [] });
        setActiveIndex(0);
      })
      .catch((err) => {
        if (err?.name !== "CanceledError" && err?.code !== "ERR_CANCELED") {
          setError("No se pudo buscar. Revisa tu conexión e inténtalo de nuevo.");
        }
      })
      .finally(() => setIsLoading(false));
    return () => controller.abort();
  }, [debounced, isOpen]);

  const items = useMemo(() => flattenResults(results), [results]);

  const irACarpeta = useCallback(
    (item) => {
      const folderId = carpetaDe(item?.data);
      if (!folderId) return;
      navigate(`/folder/${folderId}`);
      onClose?.();
    },
    [navigate, onClose]
  );

  const handleSelect = useCallback(
    (item) => {
      if (!item) return;
      if (item.kind === "folder") {
        navigate(`/folder/${item.id}`);
      } else if (item.kind === "file") {
        const file = item.data;
        if (file.secureUrl) {
          fileService.trackAccess(item.id, esEnlace(file) ? "open_link" : "download");
          window.open(file.secureUrl, "_blank", "noopener,noreferrer");
        } else {
          // Sin dirección (p. ej. aún esperando aprobación): a su carpeta.
          const folderId = carpetaDe(file);
          if (folderId) navigate(`/folder/${folderId}`);
          fileService.trackAccess(item.id, "view");
        }
      } else if (item.kind === "tag") {
        navigate(`/?tag=${encodeURIComponent(item.label)}`);
      }
      onClose?.();
    },
    [navigate, onClose]
  );

  // Scroll active into view
  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector(`[data-idx="${activeIndex}"]`);
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = items[activeIndex];
      if (e.shiftKey && item?.kind === "file") irACarpeta(item);
      else handleSelect(item);
    } else if (e.key === "Escape") {
      onClose?.();
    }
  };

  if (!isOpen) return null;

  const texto = q.trim();
  const secciones = [
    { kind: "folder", titulo: "Carpetas" },
    { kind: "file", titulo: "Archivos y enlaces" },
    { kind: "tag", titulo: "Etiquetas" },
  ];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-velo px-3 pt-[8vh] backdrop-blur-sm sm:px-4 sm:pt-[12vh]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar en la biblioteca"
        className="w-full max-w-[640px] overflow-hidden rounded-card border border-line bg-card shadow-flotante"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-2">
          <span className="text-muted">
            <Icono nombre="buscar" tamano={20} />
          </span>
          <input
            ref={inputRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Busca un archivo, una carpeta o una etiqueta"
            aria-label="Buscar en la biblioteca"
            className="min-h-[44px] flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
          />
          {isLoading && <span className="spinner text-muted" aria-hidden="true" />}
          <button
            type="button"
            onClick={onClose}
            className="icon-btn icon-btn-plain !h-9 !w-9 sm:hidden"
            aria-label="Cerrar la búsqueda"
          >
            <Icono nombre="cerrar" tamano={18} />
          </button>
          <kbd className="kbd hidden sm:inline">Esc</kbd>
        </div>

        <div ref={listRef} className="max-h-[60vh] min-h-[140px] overflow-y-auto py-1" aria-live="polite">
          {error && (
            <p className="status-error mx-4 my-3" role="alert">
              {error}
            </p>
          )}
          {!error && isLoading && items.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-muted">Buscando…</p>
          )}
          {!error && !isLoading && texto && items.length === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="font-display font-semibold text-ink">Nada coincide con «{texto}»</p>
              <p className="mt-1 text-sm text-muted">
                Prueba con menos palabras o con otra forma de escribirlo.
              </p>
            </div>
          )}
          {!texto && (
            <div className="px-4 py-6 text-sm text-muted">
              <p className="text-ink">Escribe para buscar en toda la biblioteca.</p>
              <p className="mt-1">
                Busca por nombre o descripción: «ASPECTS», «protocolo», «glioma».
              </p>
            </div>
          )}

          {secciones.map(({ kind, titulo }) => {
            const deEsta = items.filter((it) => it.kind === kind);
            if (!deEsta.length) return null;
            return (
              <div key={kind} role="group" aria-label={titulo}>
                <p className="rotulo px-4 pb-1 pt-3">{titulo}</p>
                {deEsta.map((item) => {
                  const globalIdx = items.indexOf(item);
                  return (
                    <ResultRow
                      key={`${kind}-${item.id}`}
                      item={item}
                      active={globalIdx === activeIndex}
                      index={globalIdx}
                      onHover={setActiveIndex}
                      onSelect={handleSelect}
                      onFolder={irACarpeta}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>

        <div className="hidden items-center gap-4 border-t border-line bg-surface-2 px-4 py-2 text-xs text-muted sm:flex">
          <span>
            <kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> moverse
          </span>
          <span>
            <kbd className="kbd">Enter</kbd> abrir
          </span>
          <span>
            <kbd className="kbd">Mayús</kbd> + <kbd className="kbd">Enter</kbd> ir a su carpeta
          </span>
        </div>
      </div>
    </div>
  );
}

function ResultRow({ item, active, index, onHover, onSelect, onFolder }) {
  const tieneCarpeta = item.kind === "file" && carpetaDe(item.data);
  return (
    <div
      data-idx={index}
      onMouseEnter={() => onHover(index)}
      className={`mx-2 flex items-center gap-1 rounded-ctl transition-colors ${
        active ? "bg-accent-soft" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(item)}
        className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 rounded-ctl px-2 py-2 text-left text-sm"
      >
        {item.kind === "file" ? (
          <GlifoTipo fileType={item.data.fileType} tamano={32} />
        ) : item.kind === "folder" ? (
          <GlifoTipo carpeta tamano={32} />
        ) : (
          <span className="glifo-tipo tipo-other" style={{ width: 32, height: 32 }} aria-hidden="true">
            <Icono nombre="etiqueta" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-semibold ${active ? "text-accent-ink" : "text-ink"}`}>
            {item.label}
          </span>
          {item.sublabel && <span className="block truncate text-xs text-muted">{item.sublabel}</span>}
        </span>
        {item.kind === "file" && (
          <span className={`hidden shrink-0 items-center gap-1 text-xs sm:flex ${active ? "text-accent-ink" : "text-muted"}`}>
            Abrir
            <Icono nombre="abrir" tamano={14} />
          </span>
        )}
      </button>
      {tieneCarpeta && (
        <button
          type="button"
          onClick={() => onFolder(item)}
          className="app-button-ghost btn-sm mr-1 shrink-0 !px-2.5"
          aria-label={`Ir a la carpeta de ${item.label}`}
          title="Ir a su carpeta"
        >
          <Icono nombre="carpeta" />
          <span className="hidden sm:inline">Carpeta</span>
        </button>
      )}
    </div>
  );
}

export default SearchCommandModal;
