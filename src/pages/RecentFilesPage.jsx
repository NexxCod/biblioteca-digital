import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import LibraryFileGrid from "../components/LibraryFileGrid";
import LibraryFileList from "../components/LibraryFileList";
import FilePreviewModal from "../components/Modals/FilePreviewModal";
import CommentsModal from "../components/Modals/CommentsModal";
import LibraryHeader from "../components/LibraryHeader";
import Icono from "../components/Icono";
import MobileTopBar from "../components/Mobile/MobileTopBar";
import MobileDrawer from "../components/Mobile/MobileDrawer";
import favoritesService from "../services/favoritesService";
import fileService from "../services/fileService";
import useFavorites from "../hooks/useFavorites";
import usePersistedState from "../hooks/usePersistedState";

function RecentFilesPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [files, setFiles] = useState([]);
  const [favoritesView, setFavoritesView] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [previewFile, setPreviewFile] = useState(null);
  const [commentsFile, setCommentsFile] = useState(null);
  const [viewMode, setViewMode] = usePersistedState("library:viewMode", "grid");
  const { favoriteIds, toggle: toggleFavorite } = useFavorites(Boolean(user));

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data = favoritesView
        ? await favoritesService.list()
        : await fileService.listRecent();
      setFiles(data || []);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          (favoritesView
            ? "No se pudieron cargar tus favoritos. Revisa tu conexión e inténtalo de nuevo."
            : "No se pudieron cargar tus recientes. Revisa tu conexión e inténtalo de nuevo.")
      );
    } finally {
      setIsLoading(false);
    }
  }, [favoritesView]);

  useEffect(() => {
    load();
  }, [load]);

  if (!user) {
    return (
      <div className="page-shell flex min-h-screen items-center justify-center">
        <p className="flex items-center gap-2 text-muted" role="status">
          <span className="spinner" aria-hidden="true" />
          Cargando…
        </p>
      </div>
    );
  }

  const openSearchPalette = () => {
    if (typeof window !== "undefined" && typeof window.__openSearch === "function") {
      window.__openSearch();
    }
  };

  const titulo = favoritesView ? "Mis favoritos" : "Abiertos hace poco";
  const textoVacio = favoritesView
    ? "Aún no tienes favoritos. Marca con la estrella los archivos que más usas y quedarán aquí, a un clic."
    : "Aún no has abierto ningún archivo. Lo que abras o mires en vista previa quedará aquí.";

  return (
    <div className="min-h-screen">
      <LibraryHeader user={user} logout={logout} />

      <div className="page-shell md:pt-7">
        <MobileTopBar
          user={user}
          currentFolderName={favoritesView ? "Favoritos" : "Recientes"}
          rotulo="Biblioteca"
          canGoBack
          onBack={() => navigate("/")}
          onOpenDrawer={() => setMobileDrawerOpen(true)}
          onOpenSearch={openSearchPalette}
        />
        <MobileDrawer
          open={mobileDrawerOpen}
          onClose={() => setMobileDrawerOpen(false)}
          user={user}
          onLogout={logout}
        />

        <main id="contenido">
          <div className="mb-5 flex flex-col gap-3 md:mb-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="rotulo">Recientes y favoritos</p>
              <h1 className="mt-1 hidden text-[27px] font-bold leading-tight text-ink md:block">{titulo}</h1>
              <p className="mt-0.5 text-sm text-muted">
                {favoritesView
                  ? "Los archivos que marcaste con estrella."
                  : "Los últimos archivos que abriste o miraste en vista previa."}
              </p>
            </div>
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="seg" role="group" aria-label="Qué mostrar">
              <button type="button" onClick={() => setFavoritesView(false)} aria-pressed={!favoritesView}>
                <Icono nombre="reloj" tamano={15} />
                Recientes
              </button>
              <button type="button" onClick={() => setFavoritesView(true)} aria-pressed={favoritesView}>
                <Icono nombre="estrella" tamano={15} />
                Favoritos
              </button>
            </div>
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
            <div className="status-error mb-4 flex flex-wrap items-center justify-between gap-3" role="alert">
              <span>{error}</span>
              <button type="button" onClick={load} className="app-button-secondary btn-sm">
                <Icono nombre="recargar" />
                Reintentar
              </button>
            </div>
          )}

          {viewMode === "list" ? (
            <LibraryFileList
              files={files}
              isLoading={isLoading}
              showEmptyMessage={!isLoading && !error && files.length === 0}
              emptyMessage={textoVacio}
              onPreviewClick={setPreviewFile}
              onCommentsClick={setCommentsFile}
              onFavoriteToggle={toggleFavorite}
              favoriteIds={favoriteIds}
            />
          ) : (
            <LibraryFileGrid
              files={files}
              isLoading={isLoading}
              showEmptyMessage={!isLoading && !error && files.length === 0}
              emptyMessage={textoVacio}
              user={user}
              onPreviewClick={setPreviewFile}
              onCommentsClick={setCommentsFile}
              onFavoriteToggle={toggleFavorite}
              favoriteIds={favoriteIds}
            />
          )}
        </main>
      </div>

      {previewFile && (
        <FilePreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
        />
      )}
      {commentsFile && (
        <CommentsModal
          file={commentsFile}
          onClose={() => setCommentsFile(null)}
        />
      )}
    </div>
  );
}

export default RecentFilesPage;
