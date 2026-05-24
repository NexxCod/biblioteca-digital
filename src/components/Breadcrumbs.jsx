import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import folderService from "../services/folderService";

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

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]"
    >
      <Link
        to="/"
        className="rounded-md px-1.5 py-0.5 hover:bg-white/70 hover:text-[var(--text-main)]"
      >
        Inicio
      </Link>
      {path.map((p, idx) => {
        const isLast = idx === path.length - 1;
        return (
          <React.Fragment key={p._id}>
            <span className="text-[var(--text-soft)]">›</span>
            {isLast ? (
              <span className="rounded-md px-1.5 py-0.5 font-semibold text-[var(--text-main)]">
                {p.name}
              </span>
            ) : (
              <Link
                to={`/folder/${p._id}`}
                className="rounded-md px-1.5 py-0.5 hover:bg-white/70 hover:text-[var(--text-main)]"
              >
                {p.name}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export default Breadcrumbs;
