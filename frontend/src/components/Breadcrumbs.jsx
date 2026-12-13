import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import folderService from "../services/folderService";
import Icono from "./Icono";

// Las migas: de dónde viene la carpeta. Cada tramo lleva a su carpeta; el
// último es donde se está (aria-current). En el teléfono se desliza de lado.
function Breadcrumbs({ folderId }) {
  const [path, setPath] = useState([]);

  useEffect(() => {
    let cancelled = false;
    if (!folderId) {
      setPath([]);
      return;
    }
    folderService
      .getBreadcrumbs(folderId)
      .then((p) => {
        if (!cancelled) setPath(p || []);
      })
      .catch(() => {
        if (!cancelled) setPath([]);
      });
    return () => {
      cancelled = true;
    };
  }, [folderId]);

  const tramo =
    "inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-1.5 text-muted no-underline transition-colors hover:bg-surface-2 hover:text-ink";

  return (
    <nav aria-label="Ubicación" className="-mx-1.5 overflow-x-auto">
      <ol className="flex items-center gap-0.5 whitespace-nowrap text-[13px]">
        <li>
          <Link to="/colecciones" className={tramo}>
            <Icono nombre="carpeta" tamano={14} />
            Colecciones
          </Link>
        </li>
        {path.map((p, idx) => {
          const isLast = idx === path.length - 1;
          return (
            <li key={p._id} className="flex items-center gap-0.5">
              <span className="text-rule" aria-hidden="true">
                <Icono nombre="chevron-der" tamano={14} />
              </span>
              {isLast ? (
                <span aria-current="page" className="px-1.5 font-semibold text-ink">
                  {p.name}
                </span>
              ) : (
                <Link to={`/folder/${p._id}`} className={tramo}>
                  {p.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default Breadcrumbs;
