import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { format } from "date-fns";
import { useAuth } from "../contexts/AuthContext";
import PaginaBiblioteca from "../components/PaginaBiblioteca";
import VistaPreviaArchivo from "../components/VistaPreviaArchivo";
import CompartirArchivo from "../components/CompartirArchivo";
import GlifoTipo from "../components/GlifoTipo";
import Icono from "../components/Icono";
import EditItemModal from "../components/Modals/EditItemModal";
import CommentsModal from "../components/Modals/CommentsModal";
import { StatusBadge } from "../components/LibraryFileCard";
import fileService from "../services/fileService";
import groupService from "../services/groupService";
import useFavorites from "../hooks/useFavorites";
import { tieneVistaPrevia } from "../utils/filePreview";
import { esEnlace, formatearTamano, nombreDeTipo } from "../utils/tipoDeArchivo";
import { rotuloEstante, rotuloTipoMaterial } from "../utils/clasificacion";

function Dato({ etiqueta, children }) {
  return (
    <div className="border-b border-line py-2.5 last:border-b-0">
      <dt className="rotulo">{etiqueta}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children}</dd>
    </div>
  );
}

/**
 * Enlace directo a un archivo: /file/<id>. Vista previa si el tipo la tiene,
 * abrir o descargar, sus datos (estante, tipo, tema, carpeta) y «Compartir».
 * Sin sesión, ProtectedRoute lleva al login con ?redirect=/file/<id> (o se
 * entra desde Preinforme, que vuelve aquí por /sso). Si el archivo existe pero
 * esta cuenta no lo ve, se dice eso, no «no existe».
 */
function FilePage() {
  const { fileId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { favoriteIds, toggle: toggleFavorite } = useFavorites(Boolean(user));
  const [file, setFile] = useState(null);
  const [estado, setEstado] = useState("cargando"); // cargando | listo | prohibido | no-existe | error
  const [editando, setEditando] = useState(false);
  const [comentando, setComentando] = useState(false);
  const [grupos, setGrupos] = useState([]);
  const registrado = useRef(null);

  const cargar = useCallback(async () => {
    setEstado("cargando");
    try {
      const data = await fileService.getFile(fileId);
      setFile(data);
      setEstado("listo");
    } catch (err) {
      const codigo = err?.code || err?.response?.status;
      if (codigo === "FILE_FORBIDDEN" || err?.status === 403) setEstado("prohibido");
      else if (/no encontrado|inválido/i.test(err?.message || "")) setEstado("no-existe");
      else setEstado("error");
    }
  }, [fileId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Abrir la página cuenta como una apertura (una vez por archivo).
  useEffect(() => {
    if (estado !== "listo" || !file || registrado.current === file._id) return;
    registrado.current = file._id;
    fileService.trackAccess(file._id, "view");
  }, [estado, file]);

  useEffect(() => {
    if (!editando) return;
    if (user?.role === "admin") {
      groupService
        .listGroups()
        .then((g) => setGrupos(g || []))
        .catch(() => setGrupos([]));
    } else {
      setGrupos(user?.groups || []);
    }
  }, [editando, user]);

  const volver = () => (window.history.length > 1 ? navigate(-1) : navigate("/"));

  if (estado !== "listo" || !file) {
    const mensajes = {
      cargando: null,
      prohibido: {
        titulo: "No tienes acceso a este archivo",
        texto:
          "El archivo existe, pero está compartido con un grupo al que tu cuenta no pertenece. Pide acceso a quien te envió el enlace o a la jefatura.",
      },
      "no-existe": {
        titulo: "Este archivo ya no está",
        texto: "Puede que lo hayan borrado o que el enlace esté incompleto. Búscalo por su nombre en la biblioteca.",
      },
      error: {
        titulo: "No se pudo abrir el archivo",
        texto: "Revisa tu conexión e inténtalo de nuevo.",
      },
    };
    const m = mensajes[estado];
    return (
      <PaginaBiblioteca tituloMovil="Archivo" rotuloMovil="Biblioteca" alVolver={volver}>
        {estado === "cargando" ? (
          <div aria-busy="true">
            <div className="esqueleto mb-3 h-8 w-2/3" />
            <div className="esqueleto h-[420px]" />
            <span className="solo-lector" role="status">Cargando el archivo…</span>
          </div>
        ) : (
          <div className="empty-state !py-12" role={estado === "error" ? "alert" : undefined}>
            <p className="es-title">{m.titulo}</p>
            <p className="es-hint">{m.texto}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {estado === "error" && (
                <button type="button" onClick={cargar} className="app-button-secondary">
                  <Icono nombre="recargar" />
                  Reintentar
                </button>
              )}
              <Link to="/" className="app-button-ghost">
                <Icono nombre="inicio" />
                Ir al inicio
              </Link>
            </div>
          </div>
        )}
      </PaginaBiblioteca>
    );
  }

  const isLink = esEnlace(file);
  const esAutor = user && file.uploadedBy && String(file.uploadedBy._id) === String(user._id);
  const puedeEditar = user?.role === "admin" || esAutor;
  const esFavorito = favoriteIds?.has?.(file._id);
  const ruta = file.folderPath || [];
  const carpeta = ruta[ruta.length - 1] || file.folder;
  const hayVistaPrevia = tieneVistaPrevia(file);

  const alAbrir = () => fileService.trackAccess(file._id, isLink ? "open_link" : "download");

  return (
    <PaginaBiblioteca tituloMovil={file.filename} rotuloMovil="Archivo" alVolver={volver}>
      <div className="mb-4 md:mb-5">
        <nav aria-label="Ubicación" className="-mx-1.5 overflow-x-auto">
          <ol className="flex items-center gap-0.5 whitespace-nowrap text-[13px]">
            <li>
              <Link
                to="/"
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-1.5 text-muted no-underline hover:bg-surface-2 hover:text-ink"
              >
                <Icono nombre="inicio" tamano={14} />
                Inicio
              </Link>
            </li>
            {file.estante && (
              <>
                <li aria-hidden="true" className="text-muted">
                  <Icono nombre="chevron-der" tamano={14} />
                </li>
                <li>
                  <Link
                    to={`/estante/${file.estante}`}
                    className="inline-flex min-h-[32px] items-center rounded-md px-1.5 text-muted no-underline hover:bg-surface-2 hover:text-ink"
                  >
                    {rotuloEstante(file.estante)}
                  </Link>
                </li>
              </>
            )}
          </ol>
        </nav>

        <div className="mt-1 flex items-start gap-3">
          <GlifoTipo fileType={file.fileType} tamano={44} />
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-[22px] font-bold leading-tight text-ink md:text-[27px]">
              {file.filename}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {file.estante && (
                <span className={`badge tipo estante-${file.estante}`}>{rotuloEstante(file.estante)}</span>
              )}
              {file.tipoMaterial && (
                <span className="badge badge-muted">{rotuloTipoMaterial(file.tipoMaterial)}</span>
              )}
              {file.tema && <span className="badge badge-info">{file.tema}</span>}
              <span>{[nombreDeTipo(file.fileType), isLink ? "" : formatearTamano(file.size)].filter(Boolean).join(" · ")}</span>
              <StatusBadge status={file.status} rejectionReason={file.rejectionReason} />
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {file.secureUrl && (
            <a
              href={file.secureUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={alAbrir}
              className="app-button-primary col-span-2 sm:col-span-1"
            >
              <Icono nombre={isLink ? "abrir" : "descargar"} tamano={18} />
              {isLink ? "Abrir enlace" : "Descargar"}
            </a>
          )}
          <CompartirArchivo file={file} variante="principal" />
          <button
            type="button"
            onClick={() => toggleFavorite(file._id)}
            aria-pressed={Boolean(esFavorito)}
            className="app-button-secondary"
          >
            <Icono nombre="estrella" relleno={Boolean(esFavorito)} className={esFavorito ? "text-star" : ""} />
            {esFavorito ? "En favoritos" : "Favorito"}
          </button>
          {!isLink && (
            <button type="button" onClick={() => setComentando(true)} className="app-button-secondary">
              <Icono nombre="comentario" />
              Comentarios
            </button>
          )}
          {puedeEditar && (
            <button type="button" onClick={() => setEditando(true)} className="app-button-secondary">
              <Icono nombre="lapiz" />
              Editar datos
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-label="Vista previa" className="card p-3 sm:p-4">
          {hayVistaPrevia ? (
            <VistaPreviaArchivo file={file} alto="70vh" />
          ) : (
            <div className="empty-state !py-12">
              <GlifoTipo fileType={file.fileType} tamano={52} />
              <p className="es-title mt-3">Sin vista previa</p>
              <p className="es-hint">
                {isLink
                  ? "Es un enlace a otra página. Ábrelo con «Abrir enlace»."
                  : "Este tipo de archivo no se puede mostrar aquí. Descárgalo para abrirlo en tu equipo."}
              </p>
            </div>
          )}
        </section>

        <aside aria-label="Datos del archivo" className="card px-4 py-2">
          <dl>
            <Dato etiqueta="Estante">
              {file.estante ? (
                <Link to={`/estante/${file.estante}`} className="auth-link">
                  {rotuloEstante(file.estante)}
                </Link>
              ) : (
                <span className="text-muted">Sin estante (por ordenar)</span>
              )}
            </Dato>
            <Dato etiqueta="Tipo">
              {file.tipoMaterial ? (
                rotuloTipoMaterial(file.tipoMaterial)
              ) : (
                <span className="text-muted">Sin tipo (por ordenar)</span>
              )}
            </Dato>
            <Dato etiqueta="Tema">{file.tema || <span className="text-muted">Sin tema</span>}</Dato>
            <Dato etiqueta="Carpeta">
              {carpeta?._id ? (
                <Link to={`/folder/${carpeta._id}`} className="auth-link">
                  {ruta.length ? ruta.map((c) => c.name).join(" / ") : carpeta.name}
                </Link>
              ) : (
                <span className="text-muted">—</span>
              )}
            </Dato>
            {file.description && <Dato etiqueta="Descripción">{file.description}</Dato>}
            {file.tags?.length > 0 && (
              <Dato etiqueta="Etiquetas">
                <span className="flex flex-wrap gap-1.5">
                  {file.tags.map((t) => (
                    <span key={t._id || t.name} className="badge badge-muted">
                      {t.name}
                    </span>
                  ))}
                </span>
              </Dato>
            )}
            <Dato etiqueta="Subido">
              {file.uploadedBy?.username || "Autor desconocido"}
              {file.createdAt ? ` · ${format(new Date(file.createdAt), "dd/MM/yyyy")}` : ""}
            </Dato>
          </dl>
        </aside>
      </div>

      {editando && (
        <EditItemModal
          isOpen={editando}
          onClose={() => setEditando(false)}
          itemToEdit={{ ...file, type: "file" }}
          groupsToShow={grupos}
          onItemUpdated={cargar}
        />
      )}
      {comentando && <CommentsModal file={file} onClose={() => setComentando(false)} />}
    </PaginaBiblioteca>
  );
}

export default FilePage;
