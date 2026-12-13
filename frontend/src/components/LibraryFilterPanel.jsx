import React from "react";
import Icono from "./Icono";

const activeFilterCount = (filters) => {
  let count = 0;

  if (filters.searchTerm) count += 1;
  if (filters.fileType) count += 1;
  if (filters.tags?.length) count += 1;
  if (filters.sortBy !== "createdAt") count += 1;
  if (filters.sortOrder !== "desc") count += 1;

  return count;
};

function LibraryFilterPanel({ filters, onFilterChange, availableTags, onReset }) {
  const count = activeFilterCount(filters);

  const handleInputChange = (event) => {
    onFilterChange(event.target.name, event.target.value);
  };

  const handleTagsChange = (event) => {
    const selectedOptions = Array.from(event.target.selectedOptions).map(
      (option) => option.value
    );
    onFilterChange("tags", selectedOptions);
  };

  return (
    <section id="filter-panel" className="card" aria-labelledby="filtros-titulo">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="filtros-titulo" className="card-title flex items-center gap-2">
          <Icono nombre="filtros" className="text-accent" />
          Filtros
          {count > 0 && (
            <span className="badge badge-info">
              {count} {count === 1 ? "activo" : "activos"}
            </span>
          )}
        </h2>
        <button
          type="button"
          onClick={onReset}
          disabled={count === 0}
          className="app-button-ghost btn-sm"
        >
          <Icono nombre="cerrar" />
          Quitar filtros
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,0.8fr))_minmax(0,1fr)]">
        <div>
          <label htmlFor="searchTerm" className="field-label">
            Nombre o descripción
          </label>
          <input
            type="text"
            id="searchTerm"
            name="searchTerm"
            value={filters.searchTerm}
            onChange={handleInputChange}
            placeholder="Ej.: ASPECTS, protocolo, glioma"
            className="app-input"
          />
        </div>

        <div>
          <label htmlFor="fileType" className="field-label">
            Tipo
          </label>
          <select
            id="fileType"
            name="fileType"
            value={filters.fileType}
            onChange={handleInputChange}
            className="app-select"
          >
            <option value="">Todos</option>
            <option value="pdf">PDF</option>
            <option value="word">Word</option>
            <option value="excel">Excel</option>
            <option value="pptx">PowerPoint</option>
            <option value="image">Imagen</option>
            <option value="video_link">Enlace a video</option>
            <option value="generic_link">Enlace</option>
            <option value="video">Video</option>
            <option value="audio">Audio</option>
            <option value="other">Otro</option>
          </select>
        </div>

        <div>
          <label htmlFor="sortBy" className="field-label">
            Ordenar por
          </label>
          <select
            id="sortBy"
            name="sortBy"
            value={filters.sortBy}
            onChange={handleInputChange}
            className="app-select"
          >
            <option value="createdAt">Fecha de subida</option>
            <option value="filename">Nombre</option>
          </select>
        </div>

        <div>
          <label htmlFor="sortOrder" className="field-label">
            Orden
          </label>
          <select
            id="sortOrder"
            name="sortOrder"
            value={filters.sortOrder}
            onChange={handleInputChange}
            className="app-select"
          >
            <option value="desc">{filters.sortBy === "filename" ? "Z → A" : "Más recientes primero"}</option>
            <option value="asc">{filters.sortBy === "filename" ? "A → Z" : "Más antiguos primero"}</option>
          </select>
        </div>

        {availableTags && availableTags.length > 0 ? (
          <div>
            <label htmlFor="tags" className="field-label">
              Etiquetas
            </label>
            <select
              id="tags"
              name="tags"
              multiple
              value={filters.tags}
              onChange={handleTagsChange}
              className="app-select min-h-[120px]"
              aria-describedby="tags-ayuda"
            >
              {availableTags.map((tag) => (
                <option key={tag._id} value={tag._id}>
                  {tag.name}
                </option>
              ))}
            </select>
            <p id="tags-ayuda" className="mt-1 text-xs text-muted">
              Ctrl (o ⌘) + clic para marcar varias.
            </p>
          </div>
        ) : (
          <div className="empty-state !p-4 text-left text-sm">
            Todavía no hay etiquetas para filtrar.
          </div>
        )}
      </div>
    </section>
  );
}

export default LibraryFilterPanel;
