import React, { useState, useEffect, useCallback, useRef } from "react";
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
import LibraryPageHeading from "../components/LibraryPageHeading";
import PestanasInicio from "../components/PestanasInicio";
import Icono from "../components/Icono";
import LibraryFileList from "../components/LibraryFileList";
import fileService from "../services/fileService";
import subscriptionService from "../services/subscriptionService";
import useFavorites from "../hooks/useFavorites";
import usePersistedState from "../hooks/usePersistedState";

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
        } catch {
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
      } catch {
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
    navigate("/colecciones");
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

  // Soltar archivos sobre la carpeta: los soltados viajan a «Subir archivos».
  const [archivosSoltados, setArchivosSoltados] = useState(null);
  const [arrastrando, setArrastrando] = useState(false);
  const profundidadArrastre = useRef(0);
  const puedeSoltar = Boolean(currentFolder) && !isUploadModalOpen;

  const abrirSubida = useCallback((archivos = null) => {
    setArchivosSoltados(archivos);
    setIsUploadModalOpen(true);
  }, []);

  useEffect(() => {
    if (pagination.totalPages > 0 && currentPage > pagination.totalPages) {
      setCurrentPage(pagination.totalPages);
    }
  }, [currentPage, pagination.totalPages]);

  if (isAuthLoading && !user) {
    return (
      <div className="page-shell flex min-h-screen items-center justify-center">
        <p className="flex items-center gap-2 text-muted" role="status">
          <span className="spinner" aria-hidden="true" />
          Cargando la biblioteca…
        </p>
      </div>
    );
  }

  const mainTitle = currentFolder ? currentFolder.name : "Colecciones";
  const canGoBack = Boolean(folderIdFromUrl);
  const canCreateFolders = user?.role !== "usuario";
  const enCarpeta = Boolean(currentFolder);
  const groupsForForms = user?.role === "admin" ? availableGroups : user?.groups || [];
  const activeFilterCount = countActiveFilters({
    searchTerm,
    filterFileType,
    filterTags,
    sortBy,
    sortOrder,
  });
  const totalArchivos = pagination.totalItems || files.length;
  const carpetaVacia =
    !isLoadingContent &&
    !contentError &&
    subfolders.length === 0 &&
    files.length === 0 &&
    activeFilterCount === 0;
  const shouldShowFilesSection =
    !contentError &&
    !carpetaVacia &&
    (Boolean(folderIdFromUrl || currentFolder) || isGlobalFilesView);
  const shouldShowFileGridEmptyMessage =
    !isLoadingContent &&
    !contentError &&
    (!files || files.length === 0) &&
    (folderIdFromUrl || currentFolder || isGlobalFilesView);
  const showPagination =
    !contentError &&
    (folderIdFromUrl || currentFolder || isGlobalFilesView) &&
    pagination.totalPages > 1;
  const mostrarCarpetas =
    !contentError && (subfolders.length > 0 || (isLoadingContent && !currentFolder));

  const pageFileIds = (files || []).map((file) => file._id);
  const selectedOnPage = pageFileIds.filter((id) => selectedFileIds.has(id)).length;
  const allPageFilesSelected =
    pageFileIds.length > 0 && selectedOnPage === pageFileIds.length;
  const totalSeleccionados = selectedFileIds.size + selectedFolderIds.size;

  const openSearchPalette = () => {
    if (typeof window !== "undefined" && typeof window.__openSearch === "function") {
      window.__openSearch();
    }
  };

  // Lo que hay aquí, dicho en una línea bajo el título.
  const contar = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  let resumen = "";
  if (!isLoadingContent && !contentError) {
    if (enCarpeta) {
      resumen = carpetaVacia
        ? "Carpeta vacía"
        : [
            subfolders.length ? contar(subfolders.length, "carpeta", "carpetas") : "",
            contar(totalArchivos, "archivo o enlace", "archivos y enlaces"),
          ]
            .filter(Boolean)
            .join(" · ");
    } else if (isGlobalFilesView) {
      resumen = `${contar(totalArchivos, "resultado", "resultados")} en toda la biblioteca`;
    } else {
      resumen = `${contar(subfolders.length, "carpeta", "carpetas")}: cursos y colecciones. Entra a una para ver o subir archivos.`;
    }
  }

  const textoVacioArchivos = isGlobalFilesView
    ? "Nada en la biblioteca coincide con estos filtros."
    : activeFilterCount > 0
    ? "Ningún archivo de esta carpeta coincide con los filtros."
    : "Esta carpeta aún no tiene archivos ni enlaces.";
  const accionVacioArchivos =
    activeFilterCount > 0 ? (
      <button type="button" onClick={resetFilters} className="app-button-secondary">
        <Icono nombre="cerrar" />
        Quitar filtros
      </button>
    ) : null;

  // Arrastrar archivos desde el computador hasta la carpeta abre «Subir
  // archivos» con ellos en la cola. Solo dentro de una carpeta (en el
  // inicio no hay dónde dejarlos) y con la ventana de subida cerrada (ella
  // tiene su propia zona).
  const traeArchivos = (event) =>
    Array.from(event.dataTransfer?.types || []).includes("Files");
  const alEntrarArrastre = (event) => {
    if (!puedeSoltar || !traeArchivos(event)) return;
    event.preventDefault();
    profundidadArrastre.current += 1;
    setArrastrando(true);
  };
  const alArrastrarEncima = (event) => {
    if (!puedeSoltar || !traeArchivos(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };
  const alSalirArrastre = (event) => {
    if (!puedeSoltar || !traeArchivos(event)) return;
    profundidadArrastre.current = Math.max(0, profundidadArrastre.current - 1);
    if (profundidadArrastre.current === 0) setArrastrando(false);
  };
  const alSoltar = (event) => {
    if (!puedeSoltar || !traeArchivos(event)) return;
    event.preventDefault();
    profundidadArrastre.current = 0;
    setArrastrando(false);
    const soltados = Array.from(event.dataTransfer.files || []);
    if (soltados.length) abrirSubida(soltados);
  };

  return (
    <div
      className="min-h-screen"
      onDragEnter={alEntrarArrastre}
      onDragOver={alArrastrarEncima}
      onDragLeave={alSalirArrastre}
      onDrop={alSoltar}
    >
      <LibraryHeader user={user} logout={logout} />

      <div className="page-shell md:pt-7">
        <MobileTopBar
          user={user}
          currentFolderName={currentFolder ? mainTitle : folderIdFromUrl ? "" : "Colecciones"}
          rotulo={currentFolder || folderIdFromUrl ? undefined : "Biblioteca"}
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
          canCreateFolders={canCreateFolders}
          inFolder={enCarpeta}
          onCreateFolder={() => setIsCreateFolderModalOpen(true)}
          onUpload={() => abrirSubida()}
          onAddLink={() => setIsAddLinkModalOpen(true)}
        />

        <main id="contenido">
          <LibraryPageHeading
            folderId={folderIdFromUrl}
            title={mainTitle}
            resumen={resumen}
            inFolder={enCarpeta}
            canCreateFolders={canCreateFolders}
            onUpload={() => abrirSubida()}
            onAddLink={() => setIsAddLinkModalOpen(true)}
            onCreateFolder={() => setIsCreateFolderModalOpen(true)}
          />

          {!folderIdFromUrl && <PestanasInicio />}

          <div className="space-y-4">
            <AnnouncementBanner />

            {user?.role === "admin" && pendingCount > 0 && (
              <div className="notice flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm font-semibold text-warn-ink">
                  <Icono nombre="aviso" />
                  {pendingCount === 1
                    ? "Hay 1 archivo esperando tu aprobación."
                    : `Hay ${pendingCount} archivos esperando tu aprobación.`}
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/admin/pending")}
                  className="app-button-secondary btn-sm"
                >
                  Revisar
                </button>
              </div>
            )}

            {!folderIdFromUrl && (
              <RecentUploadsPanel user={user} onPreviewClick={setPreviewFile} />
            )}

            {/* La barra de la vista: filtrar lo que se ve, más filtros, cómo
                se muestra y la selección. Buscar en TODA la biblioteca es
                Ctrl K (arriba). */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="relative min-w-0 flex-1">
                <span className="solo-lector">
                  {currentFolder ? "Filtrar en esta carpeta" : "Filtrar en toda la biblioteca"}
                </span>
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
                  <Icono nombre="filtros" />
                </span>
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => handleFilterChange("searchTerm", event.target.value)}
                  placeholder={
                    currentFolder ? "Filtrar en esta carpeta…" : "Filtrar en toda la biblioteca…"
                  }
                  className="app-input app-input-with-icon"
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFilterPanelOpen((prev) => !prev)}
                  aria-expanded={isFilterPanelOpen}
                  aria-controls="filter-panel"
                  className="app-button-secondary"
                >
                  <Icono nombre="filtros" />
                  Filtros
                  {activeFilterCount > 0 && (
                    <span className="badge badge-info !py-0">{activeFilterCount}</span>
                  )}
                </button>
                {shouldShowFilesSection && (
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
                )}
                {user && user.role !== "usuario" && (
                  <button
                    type="button"
                    onClick={() => (selectionMode ? exitSelectionMode() : setSelectionMode(true))}
                    aria-pressed={selectionMode}
                    className={`app-button-secondary ${selectionMode ? "!border-accent !text-accent-ink" : ""}`}
                  >
                    <Icono nombre="seleccionar" />
                    {selectionMode ? "Terminar selección" : "Seleccionar"}
                  </button>
                )}
              </div>
            </div>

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

            {selectionMode && (
              <section
                aria-label="Selección"
                className="sticky top-[60px] z-20 rounded-card border border-accent/50 bg-accent-soft px-4 py-3 shadow-card md:top-[70px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4">
                    {pageFileIds.length > 0 && (
                      <label className="flex min-h-[40px] items-center gap-2 text-sm font-semibold text-ink">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-[var(--accent)]"
                          checked={allPageFilesSelected}
                          ref={(el) => {
                            if (el) {
                              el.indeterminate = selectedOnPage > 0 && !allPageFilesSelected;
                            }
                          }}
                          onChange={toggleSelectAllFiles}
                        />
                        Todos los archivos de esta página
                      </label>
                    )}
                    <span className="text-sm text-accent-ink" aria-live="polite">
                      {totalSeleccionados === 0
                        ? "Marca archivos o carpetas."
                        : contar(totalSeleccionados, "seleccionado", "seleccionados")}
                    </span>
                  </div>
                  {totalSeleccionados > 0 && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={clearSelection} className="app-button-ghost">
                        Desmarcar
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadZip}
                        disabled={selectedFileIds.size === 0 || isZipDownloading}
                        aria-busy={isZipDownloading}
                        className="app-button-secondary"
                      >
                        {isZipDownloading ? (
                          <span className="spinner" aria-hidden="true" />
                        ) : (
                          <Icono nombre="descargar" />
                        )}
                        {isZipDownloading ? "Preparando el .zip…" : "Descargar (.zip)"}
                      </button>
                      <button
                        type="button"
                        onClick={openMoveModalForSelection}
                        className="app-button-secondary"
                      >
                        <Icono nombre="mover" />
                        Mover
                      </button>
                    </div>
                  )}
                </div>
                {selectedFolderIds.size > 0 && (
                  <p className="mt-1 text-xs text-accent-ink">
                    Las carpetas no van en el .zip: solo los archivos marcados.
                  </p>
                )}
                {zipError && (
                  <div className="status-error mt-2" role="alert">
                    {zipError}
                  </div>
                )}
              </section>
            )}

            {contentError && (
              <div className="status-error flex flex-wrap items-center justify-between gap-3" role="alert">
                <span>
                  {contentError} Revisa tu conexión e inténtalo de nuevo.
                </span>
                <button type="button" onClick={refreshData} className="app-button-secondary btn-sm">
                  <Icono nombre="recargar" />
                  Reintentar
                </button>
              </div>
            )}

            {carpetaVacia && (
              enCarpeta ? (
                <div className="empty-state !py-12">
                  <span className="glifo-tipo tipo-carpeta mx-auto mb-3" style={{ width: 52, height: 52 }} aria-hidden="true">
                    <Icono nombre="subir" tamano={24} />
                  </span>
                  <p className="es-title">Esta carpeta está vacía</p>
                  <p className="es-hint">
                    Sube el primer archivo: arrástralo desde tu computador hasta esta página o usa
                    «Subir archivos». También puedes añadir un enlace a un video o a una página.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button type="button" onClick={() => abrirSubida()} className="app-button-secondary">
                      <Icono nombre="subir" />
                      Subir archivos
                    </button>
                    <button type="button" onClick={() => setIsAddLinkModalOpen(true)} className="app-button-ghost">
                      <Icono nombre="enlace" />
                      Añadir enlace
                    </button>
                  </div>
                </div>
              ) : !folderIdFromUrl ? (
                <div className="empty-state !py-12">
                  <p className="es-title">Todavía no hay carpetas</p>
                  <p className="es-hint">
                    {canCreateFolders
                      ? "Crea la primera carpeta para empezar a ordenar el material."
                      : "Cuando alguien comparta una carpeta contigo, aparecerá aquí."}
                  </p>
                  {canCreateFolders && (
                    <button
                      type="button"
                      onClick={() => setIsCreateFolderModalOpen(true)}
                      className="app-button-secondary mt-4"
                    >
                      <Icono nombre="carpeta-mas" />
                      Nueva carpeta
                    </button>
                  )}
                </div>
              ) : null
            )}

            {mostrarCarpetas && (
              <section aria-labelledby="carpetas-titulo">
                <div className="mb-2.5 flex items-baseline justify-between gap-3">
                  <h2 id="carpetas-titulo" className="section-title">
                    {currentFolder ? "Subcarpetas" : "Carpetas"}
                  </h2>
                  {subfolders.length > 0 && (
                    <span className="text-xs text-muted">{subfolders.length}</span>
                  )}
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
              </section>
            )}

            {shouldShowFilesSection && (
              <section aria-labelledby="archivos-titulo" className="pt-1">
                <div className="mb-2.5 flex items-baseline justify-between gap-3">
                  <h2 id="archivos-titulo" className="section-title">
                    {isGlobalFilesView ? "Resultados en toda la biblioteca" : "Archivos y enlaces"}
                  </h2>
                  {pagination.totalPages > 1 && (
                    <span className="text-xs text-muted">
                      Página {pagination.page} de {pagination.totalPages}
                    </span>
                  )}
                </div>

                {viewMode === "list" ? (
                  <LibraryFileList
                    files={files}
                    isLoading={isLoadingContent && !files.length}
                    showEmptyMessage={shouldShowFileGridEmptyMessage}
                    emptyMessage={textoVacioArchivos}
                    emptyAction={accionVacioArchivos}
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
                    emptyMessage={textoVacioArchivos}
                    emptyAction={accionVacioArchivos}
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
                  <nav
                    aria-label="Páginas"
                    className="mt-5 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-sm text-muted">
                      {contar(pagination.totalItems, "elemento", "elementos")} en total · página{" "}
                      {pagination.page} de {pagination.totalPages}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                        disabled={!pagination.hasPrevPage || isLoadingContent}
                        className="app-button-secondary"
                      >
                        <Icono nombre="atras" />
                        Anterior
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentPage((prev) => (pagination.hasNextPage ? prev + 1 : prev))
                        }
                        disabled={!pagination.hasNextPage || isLoadingContent}
                        className="app-button-secondary"
                      >
                        Siguiente
                        <Icono nombre="chevron-der" />
                      </button>
                    </div>
                  </nav>
                )}
              </section>
            )}
          </div>
        </main>
      </div>

      {arrastrando && (
        <div className="zona-soltar" aria-hidden="true">
          <div>
            <span className="glifo-tipo tipo-carpeta mx-auto mb-3" style={{ width: 52, height: 52 }}>
              <Icono nombre="subir" tamano={24} />
            </span>
            <p className="font-display text-lg font-bold text-ink">Suelta para subir</p>
            <p className="mt-1 text-sm text-muted">a «{mainTitle}»</p>
          </div>
        </div>
      )}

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
          onClose={() => {
            setIsUploadModalOpen(false);
            setArchivosSoltados(null);
          }}
          targetFolderId={folderIdFromUrl || currentFolder?._id}
          groupsToShow={groupsForForms}
          onFileUploaded={refreshData}
          initialFiles={archivosSoltados}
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
