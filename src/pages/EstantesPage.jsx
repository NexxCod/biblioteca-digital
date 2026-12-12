import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import PaginaBiblioteca from "../components/PaginaBiblioteca";
import PestanasInicio from "../components/PestanasInicio";
import AnnouncementBanner from "../components/AnnouncementBanner";
import RecentUploadsPanel from "../components/RecentUploadsPanel";
import FilePreviewModal from "../components/Modals/FilePreviewModal";
import Icono from "../components/Icono";
import useArchivosVisibles from "../hooks/useArchivosVisibles";
import ordenService from "../services/ordenService";
import { ESTANTES, ROLES_QUE_SUBEN } from "../utils/clasificacion";

const contar = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * El inicio: los 8 estantes (los mismos sistemas del Atlas de Preinforme),
 * cada uno con cuántos archivos tiene. Las carpetas de siempre siguen en la
 * pestaña «Colecciones». Admin y docente ven además cuánto queda «por
 * ordenar» (sin estante o sin tipo) y la puerta al panel Orden.
 */
function EstantesPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { archivos, cargando, error, recargar } = useArchivosVisibles();
  const [porOrdenarTotal, setPorOrdenarTotal] = useState(0);
  const [previewFile, setPreviewFile] = useState(null);
  const ordena = user?.role === "admin" || user?.role === "docente";
  const puedeSubir = ROLES_QUE_SUBEN.includes(user?.role);

  const conteo = useMemo(() => {
    const porEstante = new Map(ESTANTES.map((e) => [e.clave, 0]));
    let sinEstante = 0;
    for (const f of archivos) {
      if (f.estante && porEstante.has(f.estante)) {
        porEstante.set(f.estante, porEstante.get(f.estante) + 1);
      } else {
        sinEstante += 1;
      }
    }
    return { porEstante, sinEstante };
  }, [archivos]);

  // «Por ordenar» lo cuenta el backend con el alcance de quien mira (admin:
  // todo; docente: lo que subió o lo de sus carpetas).
  useEffect(() => {
    if (!ordena) return undefined;
    let cancelado = false;
    ordenService
      .sugerencias({ limite: 1 })
      .then((d) => {
        if (!cancelado) setPorOrdenarTotal(Number(d?.total) || 0);
      })
      .catch(() => {
        if (!cancelado) setPorOrdenarTotal(0);
      });
    return () => {
      cancelado = true;
    };
  }, [ordena]);

  const total = archivos.length;

  return (
    <PaginaBiblioteca tituloMovil="Estantes" rotuloMovil="Biblioteca">
      <div className="mb-4 flex flex-col gap-3 md:mb-5 md:flex-row md:items-end md:justify-between md:gap-6">
        <div className="min-w-0">
          <p className="rotulo">Inicio</p>
          <h1 className="mt-1 hidden text-[27px] font-bold leading-tight text-ink md:block">
            Biblioteca digital
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {cargando
              ? "Contando el material…"
              : `${contar(total, "archivo", "archivos")} en 8 estantes. Elige un sistema para ver su material.`}
          </p>
        </div>
        {puedeSubir && (
          <button
            type="button"
            onClick={() => navigate("/subir")}
            className="app-button-primary w-full md:w-auto"
          >
            <Icono nombre="subir" tamano={18} />
            Subir material
          </button>
        )}
      </div>

      <PestanasInicio />

      <div className="space-y-4">
        <AnnouncementBanner />

        {ordena && porOrdenarTotal > 0 && (
          <div className="notice flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-warn-ink">
              <Icono nombre="ordenar" />
              {porOrdenarTotal === 1
                ? "1 archivo está por ordenar: le falta el estante o el tipo."
                : `${porOrdenarTotal} archivos están por ordenar: les falta el estante o el tipo.`}
            </span>
            <Link to="/orden" className="app-button-secondary btn-sm">
              Ordenar
            </Link>
          </div>
        )}

        {error && (
          <div className="status-error flex flex-wrap items-center justify-between gap-3" role="alert">
            <span>No se pudo cargar la biblioteca. Revisa tu conexión e inténtalo de nuevo.</span>
            <button type="button" onClick={recargar} className="app-button-secondary btn-sm">
              <Icono nombre="recargar" />
              Reintentar
            </button>
          </div>
        )}

        <section aria-labelledby="estantes-titulo">
          <h2 id="estantes-titulo" className="section-title mb-2.5">
            Estantes
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {ESTANTES.map((e) => {
              const n = conteo.porEstante.get(e.clave) || 0;
              return (
                <li key={e.clave}>
                  <Link
                    to={`/estante/${e.clave}`}
                    className={`tarjeta-estante estante-${e.clave}`}
                    aria-label={`${e.rotulo}: ${cargando ? "contando" : contar(n, "archivo", "archivos")}`}
                  >
                    <span className="glifo-tipo" style={{ width: 44, height: 44 }} aria-hidden="true">
                      <Icono nombre="estante" tamano={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-[16px] font-bold leading-tight">
                        {e.rotulo}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted">{e.detalle}</span>
                    </span>
                    <span className="text-right" aria-hidden="true">
                      <span className="cifra block">{cargando ? "–" : n}</span>
                      <span className="text-[11px] text-muted">{n === 1 ? "archivo" : "archivos"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {!cargando && !error && conteo.sinEstante > 0 && (
            <p className="mt-3 text-sm text-muted">
              {contar(conteo.sinEstante, "archivo todavía no tiene", "archivos todavía no tienen")} estante: siguen en
              sus carpetas, en <Link to="/colecciones" className="auth-link">Colecciones</Link>.
            </p>
          )}
        </section>

        <RecentUploadsPanel user={user} onPreviewClick={setPreviewFile} />
      </div>

      {previewFile && <FilePreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />}
    </PaginaBiblioteca>
  );
}

export default EstantesPage;
