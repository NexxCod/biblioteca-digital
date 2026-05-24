import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import searchService from "../services/searchService";
import fileService from "../services/fileService";
import useDebouncedValue from "../hooks/useDebouncedValue";

const TYPE_LABELS = {
  pdf: "PDF",
  word: "Doc",
  excel: "Hoja",
  pptx: "Slides",
  image: "Img",
  video: "Video",
  audio: "Audio",
  archive: "Zip",
  video_link: "Link",
  generic_link: "Link",
  other: "Archivo",
};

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
      sublabel: file.folder?.name,
      tag: TYPE_LABELS[file.fileType] || "Archivo",
      data: file,
    });
  }
  for (const tag of results.tags || []) {
    items.push({ kind: "tag", id: tag._id, label: tag.name, data: tag });
  }
  return items;
}

function SearchCommandModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const debounced = useDebouncedValue(q, 200);
  const [results, setResults] = useState({ files: [], folders: [], tags: [] });
  const [isLoading, setIsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Reset on open
  useEffect(() => {
    if (!isOpen) return;
    setQ("");
    setResults({ files: [], folders: [], tags: [] });
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 30);
  }, [isOpen]);

  // Fetch on debounced change
  useEffect(() => {
    if (!isOpen) return;
    if (!debounced.trim()) {
      setResults({ files: [], folders: [], tags: [] });
      return;
    }
    const controller = new AbortController();
    setIsLoading(true);
    searchService
      .search(debounced.trim(), controller.signal)
      .then((data) => {
        setResults(data || { files: [], folders: [], tags: [] });
        setActiveIndex(0);
      })
      .catch((err) => {
        if (err?.name !== "CanceledError" && err?.code !== "ERR_CANCELED") {
          console.warn("search error:", err?.message);
        }
      })
      .finally(() => setIsLoading(false));
    return () => controller.abort();
  }, [debounced, isOpen]);

  const items = useMemo(() => flattenResults(results), [results]);

  const handleSelect = useCallback(
    (item) => {
      if (!item) return;
      if (item.kind === "folder") {
        navigate(`/folder/${item.id}`);
      } else if (item.kind === "file") {
        // Abre la carpeta destacando el archivo; preview/open queda al usuario.
        const folderId = item.data.folder?._id || item.data.folder;
        if (folderId) {
          navigate(`/folder/${folderId}?file=${item.id}`);
        }
        fileService.trackAccess(item.id, "view");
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
      handleSelect(items[activeIndex]);
    } else if (e.key === "Escape") {
      onClose?.();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 px-4 pt-[10vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-[640px] overflow-hidden rounded-[20px] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--line-soft)] px-4 py-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-5 w-5 text-[var(--text-soft)]"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Buscar archivos, carpetas, etiquetas..."
            className="flex-1 bg-transparent text-base text-[var(--text-main)] outline-none placeholder:text-[var(--text-soft)]"
          />
          <span className="hidden text-[10px] font-bold uppercase tracking-wide text-[var(--text-soft)] sm:inline">
            Esc
          </span>
        </div>

        <div
          ref={listRef}
          className="max-h-[55vh] min-h-[140px] overflow-y-auto"
        >
          {isLoading && (
            <p className="px-4 py-4 text-sm text-[var(--text-muted)]">
              Buscando...
            </p>
          )}
          {!isLoading && q.trim() && items.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
              Nada coincide con "{q.trim()}".
            </p>
          )}
          {!isLoading && !q.trim() && (
            <div className="px-4 py-6 text-sm text-[var(--text-muted)]">
              <p className="mb-2">Empieza a escribir para buscar.</p>
              <ul className="space-y-1 text-xs">
                <li>↑ ↓ para navegar</li>
                <li>Enter para abrir</li>
                <li>Esc para cerrar</li>
              </ul>
            </div>
          )}

          {results.folders?.length > 0 && (
            <SectionLabel>Carpetas</SectionLabel>
          )}
          {items
            .filter((it) => it.kind === "folder")
            .map((item) => {
              const globalIdx = items.indexOf(item);
              return (
                <ResultRow
                  key={`f-${item.id}`}
                  item={item}
                  active={globalIdx === activeIndex}
                  index={globalIdx}
                  onHover={setActiveIndex}
                  onSelect={handleSelect}
                />
              );
            })}

          {results.files?.length > 0 && <SectionLabel>Archivos</SectionLabel>}
          {items
            .filter((it) => it.kind === "file")
            .map((item) => {
              const globalIdx = items.indexOf(item);
              return (
                <ResultRow
                  key={`fi-${item.id}`}
                  item={item}
                  active={globalIdx === activeIndex}
                  index={globalIdx}
                  onHover={setActiveIndex}
                  onSelect={handleSelect}
                />
              );
            })}

          {results.tags?.length > 0 && <SectionLabel>Etiquetas</SectionLabel>}
          {items
            .filter((it) => it.kind === "tag")
            .map((item) => {
              const globalIdx = items.indexOf(item);
              return (
                <ResultRow
                  key={`t-${item.id}`}
                  item={item}
                  active={globalIdx === activeIndex}
                  index={globalIdx}
                  onHover={setActiveIndex}
                  onSelect={handleSelect}
                />
              );
            })}
        </div>
      </div>
    </div>
  );
}

function SectionLabel({ children }) {
  return (
    <p className="border-t border-[var(--line-soft)] bg-[var(--surface-1,rgba(0,0,0,0.02))] px-4 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--text-soft)]">
      {children}
    </p>
  );
}

function ResultRow({ item, active, index, onHover, onSelect }) {
  const kindIcon =
    item.kind === "folder" ? "📁" : item.kind === "tag" ? "🏷" : "📄";
  return (
    <button
      type="button"
      data-idx={index}
      onMouseEnter={() => onHover(index)}
      onClick={() => onSelect(item)}
      className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors ${
        active
          ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
          : "text-[var(--text-main)] hover:bg-[var(--brand-soft)]"
      }`}
    >
      <span className="text-base">{kindIcon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{item.label}</span>
        {item.sublabel && (
          <span className="block truncate text-xs text-[var(--text-soft)]">
            {item.sublabel}
          </span>
        )}
      </span>
      {item.tag && (
        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--text-soft)] shadow-sm">
          {item.tag}
        </span>
      )}
    </button>
  );
}

export default SearchCommandModal;
