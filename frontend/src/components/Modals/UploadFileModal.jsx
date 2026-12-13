import React, { useEffect, useMemo, useRef, useState } from "react";
import Modal from "../Modal";
import Icono from "../Icono";
import fileService from "../../services/fileService";
import driveUploadService from "../../services/driveUploadService";
import appSettingsService from "../../services/appSettingsService";
import { olvidarConteosPorEstante } from "../../hooks/useConteosPorEstante";
import {
  ESTANTES,
  TIPOS_MATERIAL,
  TEMA_MAX,
  esEstante,
  esTipoMaterial,
  rotuloTipoMaterial,
} from "../../utils/clasificacion";

const STATUS = {
  PENDING: "pending",
  UPLOADING: "uploading",
  SUCCESS: "success",
  REJECTED_PENDING: "needs_approval",
  ERROR: "error",
};

const DEFAULT_DIRECT_UPLOAD_THRESHOLD_MB = 50;

const generateQueueId = () =>
  `${Date.now()}-${Math.round(Math.random() * 1e6)}`;

const bumpFilename = (name) => {
  const m = name.match(/^(.+?)(?:\s*\((\d+)\))?(\.[^.]+)?$/);
  if (!m) return `${name} (2)`;
  const base = m[1];
  const n = m[2] ? parseInt(m[2], 10) + 1 : 2;
  const ext = m[3] || "";
  return `${base} (${n})${ext}`;
};

const formatBytes = (bytes) => {
  if (!bytes) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
};

// Una entrada de la cola por archivo: los que pasan del tamaño máximo entran
// ya marcados con su error, para que se vea por qué no se suben.
function crearItems(filesList, { maxFileSizeMb, notifyDefaultEnabled }) {
  const maxBytes = (maxFileSizeMb || 1024) * 1024 * 1024;
  return Array.from(filesList || []).map((file) =>
    file.size > maxBytes
      ? {
          id: generateQueueId(),
          file,
          status: STATUS.ERROR,
          errorMessage: `Excede el tamaño máximo (${maxFileSizeMb} MB).`,
          progress: 0,
          description: "",
          tags: "",
          groupId: "",
          notifyOnReady: false,
        }
      : {
          id: generateQueueId(),
          file,
          status: STATUS.PENDING,
          progress: 0,
          errorMessage: "",
          description: "",
          tags: "",
          groupId: "",
          notifyOnReady: Boolean(notifyDefaultEnabled),
          // Tipo de material elegido por la persona (null = el propuesto).
          tipoElegido: null,
          // Resolución de conflicto si ya existe un archivo con el mismo
          // nombre en la carpeta destino (subido por el mismo usuario).
          conflict: null, // { existingFile } cuando se detecta
          resolution: "upload", // "upload" | "replace" | "duplicate" | "rename"
          renameTo: "",
        }
  );
}

function UploadFileModal({
  isOpen,
  onClose,
  targetFolderId,
  groupsToShow,
  onFileUploaded,
  // Archivos soltados sobre la página de la carpeta: entran a la cola al
  // abrir, ya con el tamaño máximo vigente, como si se hubieran elegido aquí.
  initialFiles = null,
  // Estante, tipo y tema ya puestos (desde un estante, o /subir?estante=&tema=).
  estanteInicial = "",
  tipoInicial = "",
  temaInicial = "",
  // En /subir el formulario va en la página, sin ventana encima.
  enPagina = false,
}) {
  const [queue, setQueue] = useState([]);
  const [sharedMode, setSharedMode] = useState(true);
  const [sharedDescription, setSharedDescription] = useState("");
  const [sharedTags, setSharedTags] = useState("");
  const [sharedGroupId, setSharedGroupId] = useState("");
  const [sharedNotify, setSharedNotify] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [globalError, setGlobalError] = useState("");
  // Estante elegido por la persona (null = el puesto de antes o el propuesto).
  const [estanteElegido, setEstanteElegido] = useState(null);
  const [tema, setTema] = useState(temaInicial || "");
  // Estante y tipo propuestos por el backend para cada archivo de la cola
  // (POST /api/files/sugerencia, el mismo sugeridor del panel «Orden»):
  // { [itemId]: { estante, tipoMaterial, motivo: { estante, tipoMaterial } } }.
  // Si la petición falla no hay propuesta: la persona elige.
  const [sugerencias, setSugerencias] = useState({});
  const pedidas = useRef(new Set());
  const [settings, setSettings] = useState({
    directUploadThresholdMb: DEFAULT_DIRECT_UPLOAD_THRESHOLD_MB,
    maxFileSizeMb: 1024,
    notifyDefaultEnabled: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setQueue([]);
    setSharedMode(true);
    setSharedDescription("");
    setSharedTags("");
    setSharedGroupId("");
    setGlobalError("");
    setIsProcessing(false);
    setEstanteElegido(null);
    setTema(temaInicial || "");

    appSettingsService
      .fetchPublicSettings()
      .then((data) => {
        if (cancelled) return;
        setSettings({
          directUploadThresholdMb:
            data.directUploadThresholdMb || DEFAULT_DIRECT_UPLOAD_THRESHOLD_MB,
          maxFileSizeMb: data.maxFileSizeMb || 1024,
          notifyDefaultEnabled: Boolean(data.notifyDefaultEnabled),
        });
        setSharedNotify(Boolean(data.notifyDefaultEnabled));
        return {
          maxFileSizeMb: data.maxFileSizeMb || 1024,
          notifyDefaultEnabled: Boolean(data.notifyDefaultEnabled),
        };
      })
      .catch(() => {
        if (cancelled) return null;
        setSharedNotify(false);
        return { maxFileSizeMb: 1024, notifyDefaultEnabled: false };
      })
      .then((limites) => {
        if (cancelled || !limites || !initialFiles?.length) return;
        setQueue(crearItems(initialFiles, limites));
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialFiles, temaInicial]);

  // Al abrir o cambiar de carpeta, las propuestas se piden de nuevo.
  useEffect(() => {
    pedidas.current = new Set();
    setSugerencias({});
  }, [isOpen, targetFolderId]);

  useEffect(() => {
    if (!isOpen) return;
    for (const it of queue) {
      if (it.status !== STATUS.PENDING || pedidas.current.has(it.id)) continue;
      pedidas.current.add(it.id);
      const destino = pedidas.current;
      fileService
        .sugerirClasificacion({
          nombre: it.file.name,
          mime: it.file.type,
          carpetaId: targetFolderId || undefined,
        })
        .then((s) => {
          if (pedidas.current === destino) setSugerencias((prev) => ({ ...prev, [it.id]: s }));
        })
        .catch(() => {
          if (pedidas.current === destino) setSugerencias((prev) => ({ ...prev, [it.id]: null }));
        });
    }
  }, [isOpen, queue, targetFolderId]);

  // Lo propuesto (por el backend): el estante sale de la carpeta (o del
  // nombre del primer archivo), el tipo de cada archivo de su nombre y
  // extensión. La persona lo cambia con un toque.
  const primerPendiente = queue.find((it) => it.status === STATUS.PENDING) || null;
  const sugerenciaPrimero = primerPendiente ? sugerencias[primerPendiente.id] : null;
  const estanteSugerido =
    esEstante(estanteInicial) || !esEstante(sugerenciaPrimero?.estante)
      ? null
      : { valor: sugerenciaPrimero.estante, motivo: sugerenciaPrimero.motivo?.estante || "" };
  const estante =
    estanteElegido ?? (esEstante(estanteInicial) ? estanteInicial : estanteSugerido?.valor || "");
  const tipoDe = (item) => {
    if (item.tipoElegido !== null && item.tipoElegido !== undefined) return item.tipoElegido;
    if (esTipoMaterial(tipoInicial)) return tipoInicial;
    const propuesto = sugerencias[item.id]?.tipoMaterial;
    return esTipoMaterial(propuesto) ? propuesto : "";
  };
  const motivoTipo = (item) => {
    if (item.tipoElegido !== null && item.tipoElegido !== undefined) return "";
    if (esTipoMaterial(tipoInicial)) return "";
    return sugerencias[item.id]?.motivo?.tipoMaterial || "";
  };
  const pendientes = queue.filter((it) => it.status === STATUS.PENDING);
  const tiposPendientes = new Set(pendientes.map(tipoDe));
  const tipoComun = tiposPendientes.size === 1 ? [...tiposPendientes][0] : null;
  const elegirTipoParaTodos = (valor) =>
    setQueue((prev) =>
      prev.map((it) => (it.status === STATUS.PENDING ? { ...it, tipoElegido: valor } : it))
    );
  const faltaEstante = !targetFolderId && !estante;

  // Detecta colisiones de nombre apenas se añaden archivos a la cola
  useEffect(() => {
    if (!targetFolderId) return;
    const toCheck = queue.filter(
      (it) => it.status === STATUS.PENDING && it.conflict === null
    );
    if (!toCheck.length) return;
    let cancelled = false;
    (async () => {
      for (const it of toCheck) {
        try {
          const res = await fileService.checkName(targetFolderId, it.file.name);
          if (cancelled) return;
          if (res?.exists && res.file) {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === it.id
                  ? { ...q, conflict: { existingFile: res.file } }
                  : q
              )
            );
          } else {
            // marca como verificado (sin conflicto)
            setQueue((prev) =>
              prev.map((q) =>
                q.id === it.id ? { ...q, conflict: { existingFile: null } } : q
              )
            );
          }
        } catch {
          // si falla la verificación, no bloqueamos
          setQueue((prev) =>
            prev.map((q) =>
              q.id === it.id ? { ...q, conflict: { existingFile: null } } : q
            )
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queue, targetFolderId]);

  const directUploadThresholdBytes = useMemo(
    () => (settings.directUploadThresholdMb || 50) * 1024 * 1024,
    [settings.directUploadThresholdMb]
  );

  const addFilesToQueue = (filesList) => {
    const files = Array.from(filesList || []);
    if (!files.length) return;
    setGlobalError("");
    setQueue((prev) => [...prev, ...crearItems(files, settings)]);
  };

  const updateItem = (id, patch) =>
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );

  const removeItem = (id) =>
    setQueue((prev) => prev.filter((item) => item.id !== id));

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    addFilesToQueue(e.dataTransfer.files);
  };

  const uploadOne = async (item) => {
    const clasificacion = {
      estante: estante || "",
      tipoMaterial: tipoDe(item) || "",
      tema: tema.trim(),
    };
    const metadata = sharedMode
      ? {
          description: sharedDescription,
          tags: sharedTags,
          groupId: sharedGroupId,
          notifyOnReady: sharedNotify,
        }
      : {
          description: item.description,
          tags: item.tags,
          groupId: item.groupId,
          notifyOnReady: item.notifyOnReady,
        };

    updateItem(item.id, {
      status: STATUS.UPLOADING,
      progress: 0,
      errorMessage: "",
    });

    // Resolución de conflicto de nombre
    const resolution = item.resolution || "upload";
    const existingFile = item.conflict?.existingFile;

    // Si el usuario eligió reemplazar (nueva versión), llamamos al endpoint
    // de versiones del archivo existente y salimos.
    if (resolution === "replace" && existingFile?._id) {
      try {
        const result = await fileService.uploadNewVersion(
          existingFile._id,
          item.file,
          "",
          (percent) => updateItem(item.id, { progress: percent })
        );
        updateItem(item.id, {
          status: STATUS.SUCCESS,
          progress: 100,
          result,
        });
        return { ok: true, result };
      } catch (error) {
        const message =
          error?.response?.data?.message ||
          error?.message ||
          "Error al reemplazar.";
        updateItem(item.id, {
          status: STATUS.ERROR,
          errorMessage: message,
        });
        return { ok: false, error };
      }
    }

    // Resolución "rename" o "duplicate": cambiamos el filename efectivo.
    let effectiveName = item.file.name;
    if (resolution === "rename" && item.renameTo) {
      effectiveName = item.renameTo.trim();
    } else if (resolution === "duplicate") {
      effectiveName = bumpFilename(item.file.name);
    }
    const namedFile =
      effectiveName !== item.file.name
        ? new File([item.file], effectiveName, { type: item.file.type })
        : item.file;

    try {
      const useDirect = namedFile.size > directUploadThresholdBytes;
      let result;

      if (useDirect) {
        const session = await driveUploadService.startDirectUploadSession({
          filename: namedFile.name,
          mimeType: namedFile.type || "application/octet-stream",
          size: namedFile.size,
          description: metadata.description,
          // Sin carpeta, el backend lo deja en «Estantes/<rótulo>».
          ...(targetFolderId ? { folderId: targetFolderId } : {}),
          assignedGroupId: metadata.groupId || null,
          notifyOnReady: Boolean(metadata.notifyOnReady),
          ...(clasificacion.estante ? { estante: clasificacion.estante } : {}),
          ...(clasificacion.tipoMaterial ? { tipoMaterial: clasificacion.tipoMaterial } : {}),
          ...(clasificacion.tema ? { tema: clasificacion.tema } : {}),
        });

        const driveResponse = await driveUploadService.uploadFileToGoogle(
          session.uploadUrl,
          namedFile,
          (percent) => updateItem(item.id, { progress: percent })
        );

        if (!driveResponse?.id) {
          throw new Error("Google no devolvió el id del archivo subido.");
        }

        result = await driveUploadService.finalizeDirectUpload({
          uploadToken: session.uploadToken,
          driveFile: { id: driveResponse.id },
          tags: metadata.tags,
          description: metadata.description,
        });
      } else {
        const formData = new FormData();
        formData.append("file", namedFile);
        formData.append("description", metadata.description || "");
        formData.append("tags", metadata.tags || "");
        if (targetFolderId) formData.append("folderId", targetFolderId);
        if (clasificacion.estante) formData.append("estante", clasificacion.estante);
        if (clasificacion.tipoMaterial) {
          formData.append("tipoMaterial", clasificacion.tipoMaterial);
        }
        if (clasificacion.tema) formData.append("tema", clasificacion.tema);
        formData.append("assignedGroupId", metadata.groupId || "");
        formData.append(
          "notifyOnReady",
          metadata.notifyOnReady ? "true" : "false"
        );
        result = await fileService.uploadFile(formData, (percent) =>
          updateItem(item.id, { progress: percent })
        );
      }

      updateItem(item.id, {
        status:
          result?.status === "pending" ? STATUS.REJECTED_PENDING : STATUS.SUCCESS,
        progress: 100,
        result,
      });
      return { ok: true, result };
    } catch (error) {
      const message =
        error?.response?.data?.message || error?.message || "Error al subir.";
      updateItem(item.id, {
        status: STATUS.ERROR,
        errorMessage: message,
      });
      return { ok: false, error };
    }
  };

  const startAllUploads = async () => {
    if (faltaEstante) {
      setGlobalError("Elige el estante donde va el material.");
      return;
    }
    const pending = queue.filter((item) => item.status === STATUS.PENDING);
    if (!pending.length) {
      setGlobalError("No hay archivos para subir.");
      return;
    }

    setIsProcessing(true);
    setGlobalError("");

    // Concurrencia controlada: 3 a la vez
    const concurrency = 3;
    let cursor = 0;
    let anyOk = false;

    const worker = async () => {
      while (cursor < pending.length) {
        const idx = cursor++;
        const item = pending[idx];
        const { ok } = await uploadOne(item);
        if (ok) anyOk = true;
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, pending.length) }, () =>
        worker()
      )
    );

    setIsProcessing(false);
    if (anyOk) olvidarConteosPorEstante();
    if (anyOk && onFileUploaded) onFileUploaded();
  };

  const closeIfIdle = () => {
    if (isProcessing) return;
    onClose();
  };

  if (!isOpen) return null;

  const allDone =
    queue.length > 0 && queue.every((i) => i.status !== STATUS.PENDING);
  const hasErrors = queue.some((i) => i.status === STATUS.ERROR);
  const hasPending = queue.some(
    (i) => i.status === STATUS.REJECTED_PENDING
  );
  const motivoEstante =
    estanteElegido === null && !esEstante(estanteInicial) ? estanteSugerido?.motivo : "";

  const cuerpo = (
      <div className="space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-card border-2 border-dashed px-5 py-6 text-center transition-colors ${
            isDragging
              ? "border-accent bg-accent-soft"
              : "border-line bg-surface-2"
          }`}
        >
          <p className="hidden text-sm text-muted md:block">
            Arrastra archivos aquí o
          </p>
          <div className="mt-2 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
            <label className="app-button-secondary cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]">
              <Icono nombre="archivo" />
              Elegir archivos
              <input
                type="file"
                multiple
                className="solo-lector"
                onChange={(e) => {
                  addFilesToQueue(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            {/* En el teléfono: la cámara directo (una foto de un caso, de
                una pizarra). En escritorio `capture` no hace nada: se oculta. */}
            <label className="app-button-secondary cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)] md:hidden">
              <Icono nombre="camara" />
              Tomar una foto
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="solo-lector"
                onChange={(e) => {
                  addFilesToQueue(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <p className="mt-3 text-xs text-muted">
            Tamaño máximo por archivo: {settings.maxFileSizeMb} MB. Los de más de{" "}
            {settings.directUploadThresholdMb} MB se suben directo a Google Drive.
          </p>
        </div>

        {/* Dos toques: estante y tipo. Lo demás es opcional. */}
        <fieldset className="space-y-2">
          <legend className="field-label">
            Estante {targetFolderId ? <span className="font-normal text-muted">(recomendado)</span> : null}
          </legend>
          <div className="chips" role="radiogroup" aria-label="Estante">
            {ESTANTES.map((e) => (
              <button
                key={e.clave}
                type="button"
                role="radio"
                aria-checked={estante === e.clave}
                onClick={() => setEstanteElegido(estante === e.clave && targetFolderId ? "" : e.clave)}
                className="chip"
              >
                {e.rotulo}
              </button>
            ))}
          </div>
          {motivoEstante && (
            <p className="text-xs text-muted">
              <Icono nombre="info" tamano={13} className="mr-1 inline align-[-2px]" />
              Propuesto: {motivoEstante} Cámbialo si no corresponde.
            </p>
          )}
          {!targetFolderId && (
            <p className="text-xs text-muted">
              {estante
                ? "Quedará en la carpeta del estante. Después puedes moverlo a una colección."
                : "Elige dónde va. Es lo único obligatorio."}
            </p>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="field-label">
            Tipo de material{" "}
            {pendientes.length > 1 && <span className="font-normal text-muted">(para todos)</span>}
          </legend>
          <div className="chips" role="radiogroup" aria-label="Tipo de material">
            {TIPOS_MATERIAL.map((t) => (
              <button
                key={t.clave}
                type="button"
                role="radio"
                aria-checked={tipoComun === t.clave}
                onClick={() => elegirTipoParaTodos(tipoComun === t.clave ? "" : t.clave)}
                disabled={pendientes.length === 0}
                className="chip"
              >
                {t.rotulo}
              </button>
            ))}
          </div>
          {pendientes.length === 0 ? (
            <p className="text-xs text-muted">Elige primero los archivos: te proponemos el tipo de cada uno.</p>
          ) : (
            pendientes.length === 1 &&
            motivoTipo(pendientes[0]) && (
              <p className="text-xs text-muted">Propuesto: {motivoTipo(pendientes[0])}</p>
            )
          )}
          {pendientes.length > 1 && tipoComun === null && (
            <p className="text-xs text-muted">Cada archivo tiene su tipo propuesto; ajústalo en la lista.</p>
          )}
        </fieldset>

        <div>
          <label className="field-label" htmlFor="subida-tema">
            Tema <span className="font-normal text-muted">(opcional)</span>
          </label>
          <input
            id="subida-tema"
            type="text"
            value={tema}
            maxLength={TEMA_MAX}
            onChange={(e) => setTema(e.target.value)}
            className="app-input"
            placeholder="p. ej. Absceso cerebral"
            aria-describedby="subida-tema-ayuda"
          />
          <p id="subida-tema-ayuda" className="mt-1 text-xs text-muted">
            Un diagnóstico o tema corto. Ayuda a encontrarlo desde el Atlas de Preinforme.
          </p>
        </div>

        {queue.length > 0 && (
          <details className="rounded-card border border-line bg-card px-4 py-3">
            <summary className="flex min-h-[40px] cursor-pointer items-center text-sm font-semibold text-ink">
              Más datos (opcional): descripción, etiquetas, grupo y aviso
            </summary>
            <div className="mt-3 space-y-3">
              <label className="flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={sharedMode}
                  onChange={(e) => setSharedMode(e.target.checked)}
                />
                Aplicar la misma descripción, etiquetas y grupo a todos
              </label>
              {sharedMode && (
                <>
                  <div>
                    <label className="field-label" htmlFor="subida-descripcion">Descripción</label>
                    <textarea
                      id="subida-descripcion"
                      value={sharedDescription}
                      onChange={(e) => setSharedDescription(e.target.value)}
                      rows={2}
                      className="app-textarea"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="field-label" htmlFor="subida-etiquetas">Etiquetas (separadas por coma)</label>
                      <input
                        id="subida-etiquetas"
                        type="text"
                        value={sharedTags}
                        onChange={(e) => setSharedTags(e.target.value)}
                        className="app-input"
                        placeholder="ej: anatomía, examen"
                      />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="subida-grupo">Grupo</label>
                      <select
                        id="subida-grupo"
                        value={sharedGroupId}
                        onChange={(e) => setSharedGroupId(e.target.value)}
                        className="app-select"
                      >
                        <option value="">Público (según permisos)</option>
                        {groupsToShow?.map((g) => (
                          <option key={g._id} value={g._id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={sharedNotify}
                      onChange={(e) => setSharedNotify(e.target.checked)}
                    />
                    Notificar por correo a los usuarios con acceso
                  </label>
                </>
              )}
            </div>
          </details>
        )}

        {queue.length > 0 && (
          <p className="text-xs text-muted">
            {queue.length} archivo{queue.length === 1 ? "" : "s"} en la lista
          </p>
        )}

        <div className={`space-y-2 ${enPagina ? "" : "max-h-[300px] overflow-y-auto"}`}>
          {queue.map((item) => (
            <QueueItem
              key={item.id}
              item={item}
              sharedMode={sharedMode}
              groupsToShow={groupsToShow}
              tipo={tipoDe(item)}
              tipoPropuesto={Boolean(motivoTipo(item))}
              onUpdate={(patch) => updateItem(item.id, patch)}
              onRemove={() => removeItem(item.id)}
              onRetry={() => uploadOne(item)}
              isProcessing={isProcessing}
            />
          ))}
        </div>

        {globalError && <p className="status-error" role="alert">{globalError}</p>}

        <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted" aria-live="polite">
            {hasPending &&
              "Algunos archivos quedaron pendientes de aprobación por su tipo."}
            {hasErrors && " Revisa los errores y reintenta."}
            {!hasPending && !hasErrors && faltaEstante && pendientes.length > 0 &&
              "Falta elegir el estante."}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={closeIfIdle}
              disabled={isProcessing}
              className="app-button-ghost flex-1 sm:flex-none"
            >
              {allDone ? (enPagina ? "Listo" : "Cerrar") : "Cancelar"}
            </button>
            <button
              type="button"
              onClick={startAllUploads}
              disabled={
                isProcessing ||
                !queue.some((i) => i.status === STATUS.PENDING) ||
                faltaEstante
              }
              className="app-button-primary flex-1 sm:flex-none"
            >
              <Icono nombre="subir" />
              {isProcessing ? "Subiendo…" : pendientes.length > 1 ? `Subir ${pendientes.length}` : "Subir"}
            </button>
          </div>
        </div>
      </div>
  );

  if (enPagina) return cuerpo;

  return (
    <Modal isOpen={isOpen} onClose={closeIfIdle} title="Subir material">
      {cuerpo}
    </Modal>
  );
}

function QueueItem({
  item,
  sharedMode,
  groupsToShow,
  tipo,
  tipoPropuesto,
  onUpdate,
  onRemove,
  onRetry,
  isProcessing,
}) {
  const labelByStatus = {
    [STATUS.PENDING]: "En cola",
    [STATUS.UPLOADING]: `Subiendo ${item.progress}%`,
    [STATUS.SUCCESS]: "Listo",
    [STATUS.REJECTED_PENDING]: "Pendiente de aprobación",
    [STATUS.ERROR]: "Error",
  };
  const colorByStatus = {
    [STATUS.PENDING]: "bg-surface-2 text-ink",
    [STATUS.UPLOADING]: "bg-info-bg text-info-ink",
    [STATUS.SUCCESS]: "bg-ok-bg text-ok-ink",
    [STATUS.REJECTED_PENDING]: "bg-warn-bg text-warn-ink",
    [STATUS.ERROR]: "bg-danger-bg text-danger-ink",
  };

  return (
    <div className="rounded-card bg-card px-3 py-3 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">
            {item.file.name}
          </p>
          <p className="text-xs text-muted">
            {formatBytes(item.file.size)}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${
            colorByStatus[item.status]
          }`}
        >
          {labelByStatus[item.status]}
        </span>
        {(item.status === STATUS.ERROR ||
          item.status === STATUS.PENDING) &&
          !isProcessing && (
            <button
              type="button"
              onClick={onRemove}
              className="text-xs text-muted hover:text-danger"
            >
              Quitar
            </button>
          )}
        {item.status === STATUS.ERROR && !isProcessing && (
          <button
            type="button"
            onClick={onRetry}
            className="text-xs text-info-ink hover:underline"
          >
            Reintentar
          </button>
        )}
      </div>

      {item.status === STATUS.UPLOADING && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-1.5 rounded-full bg-accent transition-all"
            style={{ width: `${item.progress}%` }}
          />
        </div>
      )}

      {item.status === STATUS.ERROR && (
        <p className="mt-1 text-xs text-danger">{item.errorMessage}</p>
      )}

      {item.status === STATUS.PENDING && (
        <label className="mt-2 flex items-center gap-2 text-xs text-muted">
          <span>Tipo:</span>
          <select
            value={tipo || ""}
            onChange={(e) => onUpdate({ tipoElegido: e.target.value })}
            className="app-select !min-h-[36px] !w-auto !py-1 text-sm"
            aria-label={`Tipo de material de ${item.file.name}`}
          >
            <option value="">Sin tipo</option>
            {TIPOS_MATERIAL.map((t) => (
              <option key={t.clave} value={t.clave}>
                {t.rotulo}
              </option>
            ))}
          </select>
          {tipo && tipoPropuesto && (
            <span className="badge badge-muted">propuesto: {rotuloTipoMaterial(tipo)}</span>
          )}
        </label>
      )}

      {item.status === STATUS.PENDING && item.conflict?.existingFile && (
        <ConflictPicker item={item} onUpdate={onUpdate} />
      )}

      {!sharedMode && item.status === STATUS.PENDING && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={item.description}
            onChange={(e) => onUpdate({ description: e.target.value })}
            placeholder="Descripción"
            className="app-input"
          />
          <input
            type="text"
            value={item.tags}
            onChange={(e) => onUpdate({ tags: e.target.value })}
            placeholder="Etiquetas (coma)"
            className="app-input"
          />
          <select
            value={item.groupId}
            onChange={(e) => onUpdate({ groupId: e.target.value })}
            className="app-select sm:col-span-1"
          >
            <option value="">Público</option>
            {groupsToShow?.map((g) => (
              <option key={g._id} value={g._id}>
                {g.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={item.notifyOnReady}
              onChange={(e) =>
                onUpdate({ notifyOnReady: e.target.checked })
              }
            />
            Notificar
          </label>
        </div>
      )}
    </div>
  );
}

function ConflictPicker({ item, onUpdate }) {
  const resolution = item.resolution || "upload";
  const existing = item.conflict.existingFile;

  const options = [
    {
      value: "replace",
      label: "Reemplazar (nueva versión)",
      hint: "Mantiene el archivo actual como versión anterior y deja el tuyo como activo.",
    },
    {
      value: "duplicate",
      label: "Subir como copia",
      hint: `Se guardará como "${bumpFilename(item.file.name)}".`,
    },
    {
      value: "rename",
      label: "Renombrar antes de subir",
      hint: "Elegir un nuevo nombre.",
    },
  ];

  return (
    <div className="mt-3 rounded-card border border-warn bg-warn-bg px-3 py-2.5">
      <p className="text-xs font-semibold text-warn-ink">
        Ya existe un archivo tuyo con este nombre en esta carpeta
      </p>
      <p className="mt-0.5 text-[11px] text-warn-ink">
        {existing.filename}
        {existing.size
          ? ` · ${(existing.size / 1024 / 1024).toFixed(1)} MB`
          : ""}
      </p>
      <div className="mt-2 space-y-1">
        {options.map((opt) => {
          const selected = resolution === opt.value;
          return (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-xs ${
                selected ? "bg-card" : "hover:bg-surface-2"
              }`}
            >
              <input
                type="radio"
                checked={selected}
                onChange={() => onUpdate({ resolution: opt.value })}
                className="mt-0.5"
              />
              <span>
                <span className="font-medium text-ink">
                  {opt.label}
                </span>
                <span className="ml-1 text-muted">
                  · {opt.hint}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {resolution === "rename" && (
        <input
          type="text"
          value={item.renameTo || ""}
          onChange={(e) => onUpdate({ renameTo: e.target.value })}
          placeholder={`Nuevo nombre (ej: ${bumpFilename(item.file.name)})`}
          className="app-input mt-2 text-xs"
        />
      )}
    </div>
  );
}

export default UploadFileModal;
