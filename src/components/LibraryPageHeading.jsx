import React from "react";
import Breadcrumbs from "./Breadcrumbs";
import Icono from "./Icono";

/**
 * La cabecera de la página: dónde estoy (migas), cómo se llama, qué hay, y
 * LA acción. En una carpeta la acción es «Subir archivos» (el único botón
 * relleno); «Añadir enlace» y «Nueva carpeta» quedan como secundarios. En el
 * inicio no se sube nada: ahí solo «Nueva carpeta», para quien puede.
 *
 * En el teléfono el nombre ya está en la barra de arriba: aquí quedan las
 * migas y «Subir archivos» a todo el ancho (lo demás, en el botón «+»).
 */
function LibraryPageHeading({
  folderId,
  title,
  resumen,
  inFolder,
  canCreateFolders,
  onUpload,
  onAddLink,
  onCreateFolder,
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:mb-6 md:flex-row md:items-end md:justify-between md:gap-6">
      <div className="min-w-0">
        {folderId ? <Breadcrumbs folderId={folderId} /> : <p className="rotulo">Colecciones · todas las carpetas</p>}
        <h1 className="mt-1 hidden truncate text-[27px] font-bold leading-tight text-ink md:block">
          {title}
        </h1>
        {resumen && <p className="mt-0.5 text-sm text-muted">{resumen}</p>}
      </div>

      {(inFolder || canCreateFolders) && (
        <div
          className={`flex-wrap items-center gap-2 md:flex md:shrink-0 md:justify-end ${inFolder ? "flex" : "hidden"}`}
        >
          {inFolder && (
            <button type="button" onClick={onUpload} className="app-button-primary w-full md:w-auto">
              <Icono nombre="subir" tamano={18} />
              Subir archivos
            </button>
          )}
          {inFolder && (
            <button type="button" onClick={onAddLink} className="app-button-secondary hidden md:inline-flex">
              <Icono nombre="enlace" />
              Añadir enlace
            </button>
          )}
          {canCreateFolders && (
            <button
              type="button"
              onClick={onCreateFolder}
              className="app-button-secondary hidden md:inline-flex"
            >
              <Icono nombre="carpeta-mas" />
              Nueva carpeta
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default LibraryPageHeading;
