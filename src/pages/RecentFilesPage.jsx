import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import LibraryFileGrid from "../components/LibraryFileGrid";
import LibraryFileList from "../components/LibraryFileList";
import FilePreviewModal from "../components/Modals/FilePreviewModal";
import CommentsModal from "../components/Modals/CommentsModal";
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
      setError(err?.response?.data?.message || err?.message || "Error.");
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
        <p className="text-sm">Cargando...</p>
      </div>
    );
  }

  const openSearchPalette = () => {
    if (typeof window !== "undefined" && typeof window.__openSearch === "function") {
      window.__openSearch();
    }
  };

  return (
    <div className="page-shell pb-16 md:pb-12">
      <MobileTopBar
        user={user}
        currentFolderName="Recientes"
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

      <div className="space-y-5">
        <section className="glass-panel hidden rounded-[26px] px-4 py-4 sm:px-5 md:block">
          <div className="flex items-center justify-between">
            <div>
              <button
                type="button"
                onClick={() => navigate("/")}
                className="app-button-ghost mb-2"
              >
                ← Biblioteca
              </button>
              <h1 className="text-xl font-semibold text-[var(--text-main)]">
                {favoritesView ? "Mis favoritos" : "Recientes"}
              </h1>
              <p className="text-sm text-[var(--text-muted)]">
                {favoritesView
                  ? "Archivos que marcaste con estrella."
                  : "Últimos archivos que abriste o previsualizaste."}
              </p>
            </div>
            <div className="inline-flex overflow-hidden rounded-full border border-[var(--line-soft)] bg-white text-xs">
              <button
                type="button"
                onClick={() => setFavoritesView(false)}
                className={`px-3 py-1.5 font-semibold ${
                  !favoritesView
                    ? "bg-[var(--brand)] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Recientes
              </button>
              <button
                type="button"
                onClick={() => setFavoritesView(true)}
                className={`px-3 py-1.5 font-semibold ${
                  favoritesView
                    ? "bg-[var(--brand)] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Favoritos
              </button>
            </div>
          </div>
        </section>

        {/* Toggle visible en mobile (en desktop ya va dentro del glass-panel) */}
        <div className="flex items-center justify-between md:hidden">
          <p className="text-xs text-[var(--text-muted)]">
            {favoritesView
              ? "Archivos marcados con estrella."
              : "Últimos archivos que abriste."}
          </p>
          <div className="inline-flex overflow-hidden rounded-full border border-[var(--line-soft)] bg-white text-xs">
            <button
              type="button"
              onClick={() => setFavoritesView(false)}
              className={`px-3 py-1.5 font-semibold ${
                !favoritesView
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Recientes
            </button>
            <button
              type="button"
              onClick={() => setFavoritesView(true)}
              className={`px-3 py-1.5 font-semibold ${
                favoritesView
                  ? "bg-[var(--brand)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Favoritos
            </button>
          </div>
        </div>

        {error && <p className="status-error">{error}</p>}

        <section className="soft-panel rounded-[24px] p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-end">
            <div className="inline-flex overflow-hidden rounded-full border border-[var(--line-soft)] bg-white text-xs">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`px-3 py-1.5 font-semibold ${
                  viewMode === "grid"
                    ? "bg-[var(--brand)] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Grilla
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`px-3 py-1.5 font-semibold ${
                  viewMode === "list"
                    ? "bg-[var(--brand)] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Lista
              </button>
            </div>
          </div>

          {viewMode === "list" ? (
            <LibraryFileList
              files={files}
              isLoading={isLoading}
              showEmptyMessage={!isLoading && files.length === 0}
              emptyMessage={
                favoritesView
                  ? "Aún no tienes favoritos. Marca con ⭐ los archivos que más usas."
                  : "Aún no has abierto ningún archivo."
              }
              onPreviewClick={setPreviewFile}
              onCommentsClick={setCommentsFile}
              onFavoriteToggle={toggleFavorite}
              favoriteIds={favoriteIds}
            />
          ) : (
            <LibraryFileGrid
              files={files}
              isLoading={isLoading}
              showEmptyMessage={!isLoading && files.length === 0}
              emptyMessage={
                favoritesView
                  ? "Aún no tienes favoritos. Marca con ⭐ los archivos que más usas."
                  : "Aún no has abierto ningún archivo."
              }
              user={user}
              onPreviewClick={setPreviewFile}
              onCommentsClick={setCommentsFile}
              onFavoriteToggle={toggleFavorite}
              favoriteIds={favoriteIds}
            />
          )}
        </section>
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
