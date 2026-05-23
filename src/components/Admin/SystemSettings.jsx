import React, { useCallback, useEffect, useState } from "react";
import appSettingsService from "../../services/appSettingsService";

const parseExtensionList = (raw) =>
  String(raw || "")
    .split(/[\s,]+/)
    .map((e) => e.trim().toLowerCase().replace(/^\./, ""))
    .filter(Boolean);

function SystemSettings() {
  const [settings, setSettings] = useState(null);
  const [maxFileSizeMb, setMaxFileSizeMb] = useState(1024);
  const [directThresholdMb, setDirectThresholdMb] = useState(50);
  const [approvedRaw, setApprovedRaw] = useState("");
  const [blockedRaw, setBlockedRaw] = useState("");
  const [notifyDefault, setNotifyDefault] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data = await appSettingsService.fetchAdminSettings();
      setSettings(data);
      setMaxFileSizeMb(data.maxFileSizeMb || 1024);
      setDirectThresholdMb(data.directUploadThresholdMb || 50);
      setApprovedRaw((data.approvedExtensions || []).join(", "));
      setBlockedRaw((data.blockedExtensions || []).join(", "));
      setNotifyDefault(Boolean(data.notifyDefaultEnabled));
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Error obteniendo configuración."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setError("");
    setSuccess("");
    try {
      const updated = await appSettingsService.updateAdminSettings({
        maxFileSizeMb: Number(maxFileSizeMb),
        directUploadThresholdMb: Number(directThresholdMb),
        approvedExtensions: parseExtensionList(approvedRaw),
        blockedExtensions: parseExtensionList(blockedRaw),
        notifyDefaultEnabled: notifyDefault,
      });
      setSettings(updated);
      setApprovedRaw((updated.approvedExtensions || []).join(", "));
      setBlockedRaw((updated.blockedExtensions || []).join(", "));
      setSuccess("Configuración actualizada.");
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Error guardando configuración."
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading && !settings) {
    return <p className="text-sm text-[var(--text-muted)]">Cargando configuración...</p>;
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <h3 className="text-lg font-semibold text-[var(--text-main)]">
          Configuración del sistema
        </h3>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Reglas de subida y aprobación. Los cambios afectan a todas las nuevas
          subidas.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label">Tamaño máximo por archivo (MB)</label>
          <input
            type="number"
            min={1}
            max={10240}
            value={maxFileSizeMb}
            onChange={(e) => setMaxFileSizeMb(e.target.value)}
            className="app-input"
          />
        </div>
        <div>
          <label className="field-label">
            Umbral de subida directa a Drive (MB)
          </label>
          <input
            type="number"
            min={1}
            max={10240}
            value={directThresholdMb}
            onChange={(e) => setDirectThresholdMb(e.target.value)}
            className="app-input"
          />
          <p className="mt-1 text-xs text-[var(--text-soft)]">
            Archivos mayores a este umbral suben directo a Google Drive sin
            pasar por el servidor.
          </p>
        </div>
      </div>

      <div>
        <label className="field-label">
          Extensiones aprobadas (visibles inmediatamente)
        </label>
        <textarea
          value={approvedRaw}
          onChange={(e) => setApprovedRaw(e.target.value)}
          rows={3}
          className="app-textarea"
          placeholder="pdf, doc, docx, jpg, png, mp4..."
        />
      </div>

      <div>
        <label className="field-label">
          Extensiones bloqueadas (subida rechazada)
        </label>
        <textarea
          value={blockedRaw}
          onChange={(e) => setBlockedRaw(e.target.value)}
          rows={2}
          className="app-textarea"
          placeholder="exe, msi, bat, scr..."
        />
        <p className="mt-1 text-xs text-[var(--text-soft)]">
          Las extensiones que no estén ni aprobadas ni bloqueadas quedan en
          estado <em>pendiente de aprobación</em>.
        </p>
      </div>

      <label className="flex items-center gap-2 text-sm text-[var(--text-main)]">
        <input
          type="checkbox"
          checked={notifyDefault}
          onChange={(e) => setNotifyDefault(e.target.checked)}
        />
        Activar el checkbox de "notificar por correo" por defecto al subir
      </label>

      {error && <p className="status-error">{error}</p>}
      {success && (
        <p className="rounded-[16px] bg-green-50 px-3 py-2 text-sm text-green-700">
          {success}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={load}
          disabled={isSaving}
          className="app-button-ghost"
        >
          Restablecer
        </button>
        <button type="submit" disabled={isSaving} className="app-button-primary">
          {isSaving ? "Guardando..." : "Guardar"}
        </button>
      </div>
    </form>
  );
}

export default SystemSettings;
