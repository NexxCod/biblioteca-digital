import React, { useCallback, useEffect, useMemo, useState } from "react";
import Modal from "../Modal";
import folderService from "../../services/folderService";
import fileService from "../../services/fileService";

const buildFolderTree = (folders) => {
  const map = new Map();
  folders.forEach((f) => map.set(String(f._id), { ...f, children: [] }));
  const roots = [];
  map.forEach((node) => {
    if (node.parentFolder) {
      const parent = map.get(String(node.parentFolder));
      if (parent) parent.children.push(node);
      else roots.push(node);
    } else {
      roots.push(node);
    }
  });
  const sortRec = (list) => {
    list.sort((a, b) => a.name.localeCompare(b.name));
    list.forEach((n) => sortRec(n.children));
  };
  sortRec(roots);
  return roots;
};

function FolderTreeNode({
  node,
  level,
  selectedId,
  onSelect,
  excludedIds,
  expandedMap,
  toggleExpanded,
}) {
  const isExcluded = excludedIds.has(String(node._id));
  const expanded = expandedMap[node._id] !== false;
  return (
    <div>
      <button
        type="button"
        disabled={isExcluded}
        onClick={() => onSelect(node._id)}
        className={`flex w-full items-center gap-2 rounded-[12px] px-2 py-1.5 text-left text-sm ${
          isExcluded
            ? "cursor-not-allowed text-[var(--text-soft)] line-through"
            : selectedId === node._id
            ? "bg-[var(--brand)] text-white"
            : "hover:bg-white/80 text-[var(--text-main)]"
        }`}
        style={{ paddingLeft: `${level * 14 + 6}px` }}
      >
        {node.children.length > 0 && (
          <span
            onClick={(e) => {
              e.stopPropagation();
              toggleExpanded(node._id);
            }}
            className="cursor-pointer text-xs"
          >
            {expanded ? "▼" : "▶"}
          </span>
        )}
        <span className="truncate">{node.name}</span>
      </button>
      {expanded && node.children.length > 0 && (
        <div>
          {node.children.map((c) => (
            <FolderTreeNode
              key={c._id}
              node={c}
              level={level + 1}
              selectedId={selectedId}
              onSelect={onSelect}
              excludedIds={excludedIds}
              expandedMap={expandedMap}
              toggleExpanded={toggleExpanded}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// `items` puede mezclar archivos y carpetas: [{ _id, type: 'file'|'folder', name, parentFolder? }]
function MoveItemsModal({ isOpen, onClose, items, onMoved }) {
  const [allFolders, setAllFolders] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [allowRoot, setAllowRoot] = useState(false);
  const [expandedMap, setExpandedMap] = useState({});
  const [isMoving, setIsMoving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setSelectedId(null);
    setAllowRoot(false);
    setError("");
    setIsLoading(true);
    folderService
      .listAllFolders()
      .then((data) => {
        if (!cancelled) setAllFolders(data || []);
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            err?.response?.data?.message || "Error obteniendo carpetas."
          );
      })
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const tree = useMemo(() => buildFolderTree(allFolders), [allFolders]);

  // Excluir las carpetas que se están moviendo y todos sus descendientes
  const excludedIds = useMemo(() => {
    const excluded = new Set();
    const movingFolders = (items || []).filter((i) => i.type === "folder");
    if (!movingFolders.length) return excluded;
    const byParent = new Map();
    allFolders.forEach((f) => {
      const key = String(f.parentFolder || "root");
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(String(f._id));
    });
    const walk = (id) => {
      excluded.add(id);
      const children = byParent.get(id) || [];
      children.forEach(walk);
    };
    movingFolders.forEach((f) => walk(String(f._id)));
    return excluded;
  }, [items, allFolders]);

  const toggleExpanded = useCallback(
    (id) => setExpandedMap((p) => ({ ...p, [id]: p[id] === false ? true : false })),
    []
  );

  const handleMove = async () => {
    if (!selectedId && !allowRoot) {
      setError("Selecciona una carpeta destino.");
      return;
    }
    setIsMoving(true);
    setError("");
    try {
      const targetFolderId = allowRoot ? null : selectedId;
      const fileIds = items.filter((i) => i.type === "file").map((i) => i._id);
      const folderIds = items.filter((i) => i.type === "folder").map((i) => i._id);

      // Para mover archivos en lote, se requiere targetFolderId
      if (fileIds.length > 0) {
        if (!targetFolderId) {
          setError("Los archivos no se pueden mover a la raíz.");
          setIsMoving(false);
          return;
        }
        await fileService.moveFilesBatch(fileIds, targetFolderId);
      }
      // Carpetas: una a una
      for (const id of folderIds) {
        await folderService.moveFolder(id, targetFolderId);
      }

      onMoved?.();
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || "Error moviendo."
      );
    } finally {
      setIsMoving(false);
    }
  };

  if (!isOpen) return null;

  const moveLabel =
    items.length === 1
      ? `Mover "${items[0].name}"`
      : `Mover ${items.length} elementos`;

  const hasFiles = items.some((i) => i.type === "file");

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={moveLabel}>
      <div className="space-y-3">
        {!hasFiles && (
          <label className="flex items-center gap-2 text-sm text-[var(--text-main)]">
            <input
              type="checkbox"
              checked={allowRoot}
              onChange={(e) => {
                setAllowRoot(e.target.checked);
                if (e.target.checked) setSelectedId(null);
              }}
            />
            Mover a la raíz (sin carpeta padre)
          </label>
        )}

        <div className="max-h-[360px] overflow-y-auto rounded-[16px] bg-white/70 p-2">
          {isLoading && (
            <p className="px-2 py-3 text-sm text-[var(--text-muted)]">
              Cargando carpetas...
            </p>
          )}
          {!isLoading &&
            tree.map((root) => (
              <FolderTreeNode
                key={root._id}
                node={root}
                level={0}
                selectedId={selectedId}
                onSelect={(id) => {
                  setSelectedId(id);
                  setAllowRoot(false);
                }}
                excludedIds={excludedIds}
                expandedMap={expandedMap}
                toggleExpanded={toggleExpanded}
              />
            ))}
        </div>

        {error && <p className="status-error">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isMoving}
            className="app-button-ghost"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleMove}
            disabled={isMoving || (!selectedId && !allowRoot)}
            className="app-button-primary"
          >
            {isMoving ? "Moviendo..." : "Mover aquí"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default MoveItemsModal;
