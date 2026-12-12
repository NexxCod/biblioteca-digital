import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import groupService from "../services/groupService";
import tagService from "../services/tagService";
import useFolderData from "../hooks/useFolderData";
import useDebouncedValue from "../hooks/useDebouncedValue";
import LibraryHeader from "../components/LibraryHeader";
import MobileTopBar from "../components/Mobile/MobileTopBar";
import MobileDrawer from "../components/Mobile/MobileDrawer";
import MobileFAB from "../components/Mobile/MobileFAB";
import LibraryFolderGrid from "../components/LibraryFolderGrid";
import LibraryFileGrid from "../components/LibraryFileGrid";
import LibraryFilterPanel from "../components/LibraryFilterPanel";
import CreateFolderModal from "../components/Modals/CreateFolderModal";
import UploadFileModal from "../components/Modals/UploadFileModal";
import AddLinkModal from "../components/Modals/AddLinkModal";
import ConfirmDeleteModal from "../components/Modals/ConfirmDeleteModal";
import EditItemModal from "../components/Modals/EditItemModal";
import MoveItemsModal from "../components/Modals/MoveItemsModal";
import FilePreviewModal from "../components/Modals/FilePreviewModal";
import CommentsModal from "../components/Modals/CommentsModal";
import FileVersionsModal from "../components/Modals/FileVersionsModal";
import SubscribeFolderModal from "../components/Modals/SubscribeFolderModal";
import AnnouncementBanner from "../components/AnnouncementBanner";
import RecentUploadsPanel from "../components/RecentUploadsPanel";
import Breadcrumbs from "../components/Breadcrumbs";
import LibraryFileList from "../components/LibraryFileList";
import fileService from "../services/fileService";
import subscriptionService from "../services/subscriptionService";
import useFavorites from "../hooks/useFavorites";
import usePersistedState from "../hooks/usePersistedState";

const SearchIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M8.5 3a5.5 5.5 0 1 0 3.5 9.74l3.63 3.63a1 1 0 0 0 1.41-1.41l-3.63-3.63A5.5 5.5 0 0 0 8.5 3Z" clipRule="evenodd" />
  </svg>
);

const StatPill = ({ label, value }) => (
  <div className="rounded-full bg-white px-3 py-2 text-sm shadow-sm">
    <span className="font-semibold text-[var(--text-main)]">{value}</span>
    <span className="ml-1 text-[var(--text-muted)]">{label}</span>
  </div>
);

const countActiveFilters = ({ searchTerm, filterFileType, filterTags, sortBy, sortOrder }) => {
  let count = 0;
  if (searchTerm) count += 1;
  if (filterFileType) count += 1;
  if (filterTags.length) count += 1;
  if (sortBy !== "createdAt") count += 1;
  if (sortOrder !== "desc") count += 1;
  return count;
};

function LibraryHomePage() {
  const FILES_PAGE_SIZE = 24;
  const { user, logout, isLoading: isAuthLoading } = useAuth();
  const { folderId: folderIdFromUrl } = useParams();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState("");
  const [filterFileType, setFilterFileType] = useState("");
  const [filterTags, setFilterTags] = useState([]);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const debouncedSearchTerm = useDebouncedValue(searchTerm, 350);

  const {
    currentFolder,
    subfolders,
    files,
    pagination,
    isLoading: isLoadingContent,
    error: contentError,
    refreshData,
    isGlobalFilesView,
  } = useFolderData(folderIdFromUrl, {
    searchTerm: debouncedSearchTerm,
    fileType: filterFileType,
    tags: filterTags,
    sortBy,
    sortOrder,
    page: currentPage,
    limit: FILES_PAGE_SIZE,
  });

  const [availableGroups, setAvailableGroups] = useState([]);
  const [availableTags, setAvailableTags] = useState([]);
  const [isCreateFolderModalOpen, setIsCreateFolderModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isAddLinkModalOpen, setIsAddLinkModalOpen] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [itemToEdit, setItemToEdit] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedFileIds, setSelectedFileIds] = useState(() => new Set());
  const [selectedFolderIds, setSelectedFolderIds] = useState(() => new Set());
  const [moveModalItems, setMoveModalItems] = useState(null);
  const [isZipDownloading, setIsZipDownloading] = useState(false);
  const [zipError, setZipError] = useState("");
  const [pendingCount, setPendingCount] = useState(0);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [commentsFile, setCommentsFile] = useState(null);
  const [versionsFile, setVersionsFile] = useState(null);
  // Map<folderId, { includeSubfolders }>
  const [subscriptions, setSubscriptions] = useState(() => new Map());
  const [subscribeTarget, setSubscribeTarget] = useState(null);
  const [viewMode, setViewMode] = usePersistedState("library:viewMode", "grid");
  const { favoriteIds, toggle: toggleFavorite } = useFavorites(Boolean(user));

  useEffect(() => {
    const fetchRelevantGroups = async () => {
      if (user?.role === "admin") {
        try {
          const groupsData = await groupService.listGroups();
          setAvailableGroups(groupsData || []);
        } catch (_error) {
          setAvailableGroups([]);
        }
      } else if (user) {
        setAvailableGroups(user.groups || []);
      } else {
        setAvailableGroups([]);
      }
    };

    if (!isAuthLoading) {
      fetchRelevantGroups();
    }
  }, [user, isAuthLoading]);

  useEffect(() => {
    const fetchAllTags = async () => {
      if (!user || isAuthLoading || !isFilterPanelOpen || availableTags.length > 0) {
        return;
      }

      try {
        const tagsData = await tagService.listTags({ lite: true });
        setAvailableTags(tagsData || []);
      } catch (_error) {
        setAvailableTags([]);
      }
    };

    fetchAllTags();
  }, [user, isAuthLoading, isFilterPanelOpen, availableTags.length]);

  const resetFilters = useCallback(() => {
    setSearchTerm("");
    setFilterFileType("");
    setFilterTags([]);
    setSortBy("createdAt");
    setSortOrder("desc");
    setCurrentPage(1);
  }, []);

  const handleFolderClick = useCallback(
    (folder) => {
      resetFilters();
      navigate(`/folder/${folder._id}`);
    },
    [navigate, resetFilters]
  );

  const handleBackClick = useCallback(() => {
    const parentId = currentFolder?.parentFolder || null;
    resetFilters();
    if (parentId) {
      navigate(`/folder/${parentId}`);
      return;
    }
    navigate("/");
  }, [currentFolder, navigate, resetFilters]);

  const openConfirmModal = useCallback((item, type) => {
    setItemToDelete({ ...item, type });
    setIsConfirmModalOpen(true);
  }, []);

  const openEditModal = useCallback((item, type) => {
    setItemToEdit({ ...item, type });
    setIsEditModalOpen(true);
  }, []);

  const toggleFileSelected = useCallback((id) => {
    setSelectedFileIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleFolderSelected = useCallback((id) => {
    setSelectedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedFileIds(new Set());
    setSelectedFolderIds(new Set());
  }, []);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    clearSelection();
    setZipError("");
  }, [clearSelection]);

  // «Seleccionar todo»: marca (o desmarca) los archivos visibles en esta
  // página. Lo ya marcado en otras páginas o carpetas se conserva.
  const toggleSelectAllFiles = useCallback(() => {
    const pageIds = (files || []).map((file) => file._id);
    setSelectedFileIds((prev) => {
      const next = new Set(prev);
      const allSelected = pageIds.length > 0 && pageIds.every((id) => next.has(id));
      pageIds.forEach((id) => (allSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  }, [files]);

  // Descarga los archivos seleccionados en un solo .zip. Las carpetas no se
  // incluyen; los enlaces van listados en LEEME.txt dentro del zip.
  const handleDownloadZip = useCallback(async () => {
    const ids = [...selectedFileIds];
    if (!ids.length || isZipDownloading) return;
    setIsZipDownloading(true);
    setZipError("");
    try {
      const blob = await fileService.downloadZip(ids);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `biblioteca-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
    } catch (error) {
      const fromServer =
        typeof error?.code === "string" && /^(ZIP_|RATE_LIMITED)/.test(error.code);
      setZipError(
        fromServer && error.message
          ? error.message
          : "No se pudo descargar el .zip. Revisa tu conexión e inténtalo de nuevo."
      );
    } finally {
      setIsZipDownloading(false);
    }
  }, [selectedFileIds, isZipDownloading]);

  const openMoveModalForFolder = useCallback((folder) => {
    setMoveModalItems([{ _id: folder._id, type: "folder", name: folder.name }]);
  }, []);

  const openMoveModalForSelection = useCallback(() => {
    const items = [
      ...[...selectedFileIds].map((id) => {
        const f = files.find((file) => file._id === id);
        return { _id: id, type: "file", name: f?.filename || "" };
      }),
      ...[...selectedFolderIds].map((id) => {
        const f = subfolders.find((folder) => folder._id === id);
        return { _id: id, type: "folder", name: f?.name || "" };
      }),
    ];
    if (!items.length) return;
    setMoveModalItems(items);
  }, [selectedFileIds, selectedFolderIds, files, subfolders]);

  // Cargar suscripciones de carpeta para mostrar estado en cards
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    subscriptionService
      .listMine()
      .then((subs) => {
        if (cancelled) return;
        const map = new Map();
        for (const s of subs || []) {
          const id = String(s.folder?._id || s.folder);
          if (!id) continue;
          map.set(id, { includeSubfolders: Boolean(s.includeSubfolders) });
        }
        setSubscriptions(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Sólo abre el modal: la mutación real ocurre en sus callbacks.
  const handleSubscribeClick = useCallback((folder) => {
    setSubscribeTarget(folder);
  }, []);

  const performSubscribe = useCallback(async (folderId, includeSubfolders) => {
    await subscriptionService.subscribe(folderId, includeSubfolders);
    setSubscriptions((prev) => {
      const next = new Map(prev);
      next.set(String(folderId), { includeSubfolders });
      return next;
    });
  }, []);

  const performUnsubscribe = useCallback(async (folderId) => {
    await subscriptionService.unsubscribe(folderId);
    setSubscriptions((prev) => {
      const next = new Map(prev);
      next.delete(String(folderId));
      return next;
    });
  }, []);

  useEffect(() => {
    if (user?.role !== "admin") return;
    let cancelled = false;
    fileService
      .listPendingFiles()
      .then((data) => {
        if (!cancelled) setPendingCount((data.items || []).length);
      })
      .catch(() => {
        if (!cancelled) setPendingCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [user, folderIdFromUrl]);

  const handleFilterChange = useCallback((filterName, value) => {
    switch (filterName) {
      case "searchTerm":
        setSearchTerm(value);
        break;
      case "fileType":
        setFilterFileType(value);
        break;
      case "tags":
        setFilterTags(value);
        break;
      case "sortBy":
        setSortBy(value);
        break;
      case "sortOrder":
        setSortOrder(value);
        break;
      default:
        break;
    }
    setCurrentPage(1);
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [folderIdFromUrl]);

  useEffect(() => {
    if (pagination.totalPages > 0 && currentPage > pagination.totalPages) {
      setCurrentPage(pagination.totalPages);
    }
  }, [currentPage, pagination.totalPages]);

  if (isAuthLoading && !user) {
    return (
      <div className="page-shell flex min-h-screen items-center justify-center">
        <div className="glass-panel rounded-[28px] px-8 py-6 text-center">
          Cargando biblioteca...
        </div>
      </div>
    );
  }

  const mainTitle = currentFolder ? currentFolder.name : "Biblioteca digital";
  const canGoBack = Boolean(folderIdFromUrl);
  const groupsForForms = user?.role === "admin" ? availableGroups : user?.groups || [];
  const showEmptyFolderMessage =
    !isLoadingContent &&
    !contentError &&
    subfolders.length === 0 &&
    files.length === 0;
  const shouldShowFilesSection =
    !contentError && (Boolean(folderIdFromUrl || currentFolder) || isGlobalFilesView);
  const shouldShowFileGridEmptyMessage =
    !isLoadingContent &&
    !contentError &&
    (!files || files.length === 0) &&
    (folderIdFromUrl || currentFolder || isGlobalFilesView);
  const showPagination =
    !contentError &&
    (folderIdFromUrl || currentFolder || isGlobalFilesView) &&
    pagination.totalPages > 1;
  const hasActiveFilters =
    Boolean(searchTerm || filterFileType || filterTags.length || sortBy !== "createdAt" || sortOrder !== "desc");
  const activeFilterCount = countActiveFilters({
    searchTerm,
    filterFileType,
    filterTags,
    sortBy,
    sortOrder,
  });

  const pageFileIds = (files || []).map((file) => file._id);
  const selectedOnPage = pageFileIds.filter((id) => selectedFileIds.has(id)).length;
  const allPageFilesSelected =
    pageFileIds.length > 0 && selectedOnPage === pageFileIds.length;

  const openSearchPalette = () => {
    if (typeof window !== "undefined" && typeof window.__openSearch === "function") {
      window.__openSearch();
    }
  };

  return (
    <div className="page-shell pb-24 md:pb-12">
      <MobileTopBar
        user={user}
        currentFolderName={currentFolder ? mainTitle : ""}
        canGoBack={canGoBack}
        onBack={handleBackClick}
        onOpenDrawer={() => setMobileDrawerOpen(true)}
        onOpenSearch={openSearchPalette}
      />
      <MobileDrawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        user={user}
        onLogout={logout}
      />
      <MobileFAB
        canCreateFolders={user?.role !== "usuario"}
        inFolder={Boolean(currentFolder)}
        onCreateFolder={() => setIsCreateFolderModalOpen(true)}
        onUpload={() => setIsUploadModalOpen(true)}
        onAddLink={() => setIsAddLinkModalOpen(true)}
      />

      <div className="space-y-4 md:space-y-6">
        <LibraryHeader
          canGoBack={canGoBack}
          handleBackClick={handleBackClick}
          currentFolderName={mainTitle}
          user={user}
          currentFolder={currentFolder}
          openCreateFolderModal={() => setIsCreateFolderModalOpen(true)}
          openUploadModal={() => setIsUploadModalOpen(true)}
          openAddLinkModal={() => setIsAddLinkModalOpen(true)}
          logout={logout}
        />

        <AnnouncementBanner />

        {!folderIdFromUrl && (
          <RecentUploadsPanel user={user} onPreviewClick={setPreviewFile} />
        )}

        {folderIdFromUrl && <Breadcrumbs folderId={folderIdFromUrl} />}

        <section className="glass-panel rounded-[20px] px-3 py-3 sm:rounded-[26px] sm:px-4 sm:py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="hidden flex-wrap gap-2 sm:flex">
              <StatPill label="carpetas" value={subfolders.length} />
              <StatPill label="recursos" value={pagination.totalItems || files.length} />
              <StatPill label={activeFilterCount === 1 ? "filtro" : "filtros"} value={activeFilterCount} />
            </div>

            <div className="flex w-full flex-col gap-2 sm:flex-row lg:max-w-[520px]">
              <label className="relative flex-1">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-soft)]">
                  <SearchIcon />
                </span>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(event) => handleFilterChange("searchTerm", event.target.value)}
                  placeholder={
                    currentFolder
                      ? "Filtrar en esta carpeta..."
                      : "Filtrar en toda la biblioteca..."
                  }
                  className="app-input app-input-with-icon"
                />
                {!searchTerm && (
                  <span className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 text-[10px] uppercase tracking-wide text-[var(--text-soft)] sm:block">
                    ⌘K · buscar global
                  </span>
                )}
              </label>
              <button
                type="button"
                onClick={() => setIsFilterPanelOpen((prev) => !prev)}
                className="app-button-secondary whitespace-nowrap !min-h-[44px]"
              >
                {isFilterPanelOpen ? "Ocultar filtros" : "Filtros"}
              </button>
            </div>
          </div>
        </section>

        {contentError && <div className="status-error">{contentError}</div>}

        {user && user.role !== "usuario" && (
          <section
            aria-label="Selección de archivos"
            className="rounded-[20px] bg-white/70 px-4 py-2 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-[var(--text-main)]">
                  <input
                    type="checkbox"
                    checked={selectionMode}
                    onChange={(e) => {
                      if (!e.target.checked) exitSelectionMode();
                      else setSelectionMode(true);
                    }}
                  />
                  Modo selección
                </label>
                {selectionMode && pageFileIds.length > 0 && (
                  <label className="flex items-center gap-2 text-sm text-[var(--text-main)]">
                    <input
                      type="checkbox"
                      checked={allPageFilesSelected}
                      ref={(el) => {
                        if (el) {
                          el.indeterminate = selectedOnPage > 0 && !allPageFilesSelected;
                        }
                      }}
                      onChange={toggleSelectAllFiles}
                    />
                    Seleccionar todo
                  </label>
                )}
                {selectionMode && (
                  <span
                    className="text-xs text-[var(--text-muted)]"
                    aria-live="polite"
                  >
                    {selectedFileIds.size + selectedFolderIds.size} seleccionados
                  </span>
                )}
              </div>
              {selectionMode && (selectedFileIds.size + selectedFolderIds.size > 0) && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="app-button-ghost"
                  >
                    Limpiar
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    disabled={selectedFileIds.size === 0 || isZipDownloading}
                    aria-busy={isZipDownloading}
                    className={`app-button-secondary ${
                      selectedFileIds.size === 0 || isZipDownloading
                        ? "cursor-not-allowed opacity-50"
                        : ""
                    }`}
                  >
                    {isZipDownloading
                      ? "Preparando .zip..."
                      : "Descargar seleccionados (.zip)"}
                  </button>
                  <button
                    type="button"
                    onClick={openMoveModalForSelection}
                    className="app-button-primary"
                  >
                    Mover seleccionados
                  </button>
                </div>
              )}
            </div>
            {selectionMode && selectedFolderIds.size > 0 && (
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Las carpetas no se incluyen en el .zip: solo los archivos seleccionados.
              </p>
            )}
            {zipError && (
              <div className="status-error mt-2" role="alert">
                {zipError}
              </div>
            )}
          </section>
        )}

        {user?.role === "admin" && pendingCount > 0 && (
          <button
            type="button"
            onClick={() => navigate("/admin/pending")}
            className="w-full rounded-[20px] bg-yellow-50 px-4 py-3 text-left text-sm font-semibold text-yellow-900 shadow-sm hover:bg-yellow-100"
          >
            ⚠ Hay {pendingCount} archivo{pendingCount === 1 ? "" : "s"} pendiente
            {pendingCount === 1 ? "" : "s"} de aprobación. Ir al panel →
          </button>
        )}

        {isFilterPanelOpen && (
          <LibraryFilterPanel
            filters={{
              searchTerm,
              fileType: filterFileType,
              tags: filterTags,
              sortBy,
              sortOrder,
            }}
            onFilterChange={handleFilterChange}
            availableTags={availableTags}
            onReset={resetFilters}
          />
        )}

        <section className="soft-panel rounded-[30px] p-5 sm:p-6">
          <div className="mb-5 flex flex-col gap-3 border-b border-[var(--line-soft)] pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-lg font-semibold text-[var(--text-main)]">
                {currentFolder ? "Subcarpetas de trabajo" : "Estructura principal"}
              </h3>
            </div>
            <div className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[var(--text-muted)] shadow-sm">
              {subfolders.length} carpeta{subfolders.length === 1 ? "" : "s"}
            </div>
          </div>

          <LibraryFolderGrid
            folders={subfolders}
            isLoading={isLoadingContent && !currentFolder}
            onFolderClick={handleFolderClick}
            onDeleteClick={openConfirmModal}
            onEditClick={openEditModal}
            onMoveClick={openMoveModalForFolder}
            onSubscribeClick={handleSubscribeClick}
            subscribedIds={new Set(subscriptions.keys())}
            user={user}
            selectable={selectionMode}
            selectedIds={selectedFolderIds}
            onToggleSelected={toggleFolderSelected}
          />

          {showEmptyFolderMessage && !isLoadingContent && (
            <div className="rounded-[24px] border border-dashed border-[var(--line-soft)] bg-white/55 px-6 py-10 text-center text-[var(--text-muted)]">
              {folderIdFromUrl || currentFolder
                ? "Esta carpeta aún no tiene subcarpetas ni archivos."
                : "Todavía no hay carpetas raíz creadas."}
            </div>
          )}
        </section>

        {shouldShowFilesSection && (
          <section className="soft-panel rounded-[30px] p-5 sm:p-6">
            <div className="mb-5 flex flex-col gap-3 border-b border-[var(--line-soft)] pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-[var(--text-main)]">
                  {isGlobalFilesView ? "Resultados en toda la biblioteca" : "Archivos y enlaces"}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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
                <div className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[var(--text-muted)] shadow-sm">
                  Página {pagination.page} de {pagination.totalPages || 1}
                </div>
              </div>
            </div>

            {viewMode === "list" ? (
              <LibraryFileList
                files={files}
                isLoading={isLoadingContent && !files.length}
                showEmptyMessage={shouldShowFileGridEmptyMessage}
                emptyMessage={
                  isGlobalFilesView
                    ? "No hay documentos que coincidan en toda la biblioteca."
                    : "Esta carpeta aún no tiene archivos o enlaces."
                }
                onPreviewClick={setPreviewFile}
                onCommentsClick={setCommentsFile}
                onFavoriteToggle={toggleFavorite}
                favoriteIds={favoriteIds}
                selectable={selectionMode}
                selectedIds={selectedFileIds}
                onToggleSelected={toggleFileSelected}
              />
            ) : (
              <LibraryFileGrid
                files={files}
                isLoading={isLoadingContent && !files.length}
                showEmptyMessage={shouldShowFileGridEmptyMessage}
                emptyMessage={
                  isGlobalFilesView
                    ? "No hay documentos que coincidan en toda la biblioteca."
                    : "Esta carpeta aún no tiene archivos o enlaces."
                }
                onDeleteClick={openConfirmModal}
                onEditClick={openEditModal}
                user={user}
                selectable={selectionMode}
                selectedIds={selectedFileIds}
                onToggleSelected={toggleFileSelected}
                onPreviewClick={setPreviewFile}
                onCommentsClick={setCommentsFile}
                onVersionsClick={setVersionsFile}
                onFavoriteToggle={toggleFavorite}
                favoriteIds={favoriteIds}
              />
            )}

            {showPagination && (
              <div className="mt-6 flex flex-col gap-3 border-t border-[var(--line-soft)] pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-[var(--text-muted)]">
                  {pagination.totalItems} elementos totales en esta vista.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                    disabled={!pagination.hasPrevPage || isLoadingContent}
                    className={`app-button-ghost ${!pagination.hasPrevPage || isLoadingContent ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((prev) =>
                        pagination.hasNextPage ? prev + 1 : prev
                      )
                    }
                    disabled={!pagination.hasNextPage || isLoadingContent}
                    className={`app-button-secondary ${!pagination.hasNextPage || isLoadingContent ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {isCreateFolderModalOpen && (
        <CreateFolderModal
          isOpen={isCreateFolderModalOpen}
          onClose={() => setIsCreateFolderModalOpen(false)}
          parentFolderId={folderIdFromUrl || null}
          groupsToShow={groupsForForms}
          onFolderCreated={refreshData}
        />
      )}

      {isUploadModalOpen && (
        <UploadFileModal
          isOpen={isUploadModalOpen}
          onClose={() => setIsUploadModalOpen(false)}
          targetFolderId={folderIdFromUrl || currentFolder?._id}
          groupsToShow={groupsForForms}
          onFileUploaded={refreshData}
        />
      )}

      {isAddLinkModalOpen && (
        <AddLinkModal
          isOpen={isAddLinkModalOpen}
          onClose={() => setIsAddLinkModalOpen(false)}
          targetFolderId={folderIdFromUrl || currentFolder?._id}
          groupsToShow={groupsForForms}
          onLinkAdded={refreshData}
        />
      )}

      {isConfirmModalOpen && itemToDelete && (
        <ConfirmDeleteModal
          isOpen={isConfirmModalOpen}
          onClose={() => {
            setIsConfirmModalOpen(false);
            setTimeout(() => setItemToDelete(null), 250);
          }}
          itemToDelete={itemToDelete}
          onItemDeleted={refreshData}
        />
      )}

      {isEditModalOpen && itemToEdit && (
        <EditItemModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          itemToEdit={itemToEdit}
          groupsToShow={groupsForForms}
          onItemUpdated={refreshData}
        />
      )}

      {moveModalItems && (
        <MoveItemsModal
          isOpen={Boolean(moveModalItems)}
          onClose={() => setMoveModalItems(null)}
          items={moveModalItems}
          onMoved={() => {
            setMoveModalItems(null);
            exitSelectionMode();
            refreshData();
          }}
        />
      )}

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

      {versionsFile && (
        <FileVersionsModal
          file={versionsFile}
          onClose={() => setVersionsFile(null)}
          onReplaced={() => {
            refreshData();
          }}
        />
      )}

      {subscribeTarget && (
        <SubscribeFolderModal
          folder={subscribeTarget}
          currentSubscription={
            subscriptions.get(String(subscribeTarget._id)) || null
          }
          onSubscribe={performSubscribe}
          onUnsubscribe={performUnsubscribe}
          onClose={() => setSubscribeTarget(null)}
        />
      )}
    </div>
  );
}

export default LibraryHomePage;
