import React, { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { format } from "date-fns";
import RichTextEditor from "../RichTextEditor";
import communicationService from "../../services/communicationService";
import userService from "../../services/userService";
import groupService from "../../services/groupService";

const AUDIENCE_OPTIONS = [
  { value: "all", label: "Todos los usuarios verificados" },
  { value: "roles", label: "Por rol" },
  { value: "groups", label: "Por grupo" },
  { value: "users", label: "Usuarios específicos" },
];

const ROLE_OPTIONS = [
  { value: "admin", label: "Administradores" },
  { value: "docente", label: "Docentes" },
  { value: "residente", label: "Residentes" },
];

function CommunicationsPanel() {
  const [subject, setSubject] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [audience, setAudience] = useState("all");
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState([]);
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [userQuery, setUserQuery] = useState("");
  const [allUsers, setAllUsers] = useState([]);
  const [allGroups, setAllGroups] = useState([]);
  const [signature, setSignature] = useState("");
  const [signatureLoaded, setSignatureLoaded] = useState(false);
  const [recipientPreview, setRecipientPreview] = useState(null);
  const [isCalcPreview, setIsCalcPreview] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [viewItem, setViewItem] = useState(null);

  const loadAuxData = useCallback(async () => {
    try {
      const [users, groups, sig] = await Promise.all([
        userService.getAllUsers(),
        groupService.listGroups(),
        communicationService.fetchMySignature(),
      ]);
      setAllUsers(users || []);
      setAllGroups(groups || []);
      setSignature(sig?.signature || "");
      setSignatureLoaded(true);
    } catch (err) {
      console.error("Error cargando datos auxiliares:", err);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const data = await communicationService.listCommunications({ limit: 20 });
      setHistory(data.items || []);
    } catch (err) {
      console.error("Error cargando historial:", err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuxData();
    loadHistory();
  }, [loadAuxData, loadHistory]);

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    if (!q) return allUsers.slice(0, 50);
    return allUsers
      .filter(
        (u) =>
          u.username?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [userQuery, allUsers]);

  const calcRecipients = async () => {
    setIsCalcPreview(true);
    setError("");
    try {
      const data = await communicationService.previewRecipients({
        audience,
        roles: selectedRoles,
        groupIds: selectedGroupIds,
        userIds: selectedUserIds,
      });
      setRecipientPreview(data);
    } catch (err) {
      setError(err?.response?.data?.message || "Error calculando destinatarios.");
    } finally {
      setIsCalcPreview(false);
    }
  };

  useEffect(() => {
    setRecipientPreview(null);
  }, [audience, selectedRoles, selectedGroupIds, selectedUserIds]);

  const handleSend = async (sendTestToSelf = false) => {
    setError("");
    setSuccess("");
    if (!subject.trim()) {
      setError("El asunto es obligatorio.");
      return;
    }
    if (!bodyHtml.trim()) {
      setError("El cuerpo del mensaje es obligatorio.");
      return;
    }
    setIsSending(true);
    try {
      const result = await communicationService.sendCommunication({
        subject: subject.trim(),
        bodyHtml,
        audience,
        roles: selectedRoles,
        groupIds: selectedGroupIds,
        userIds: selectedUserIds,
        sendTestToSelf,
        scheduledFor: scheduledFor || null,
      });
      if (sendTestToSelf) {
        setSuccess("Correo de prueba enviado a tu cuenta.");
      } else if (result.status === "scheduled") {
        setSuccess(`Programado para ${new Date(result.scheduledFor).toLocaleString()}.`);
        setSubject("");
        setBodyHtml("");
        setScheduledFor("");
        setRecipientPreview(null);
        loadHistory();
      } else {
        setSuccess(
          `Enviado a ${result.recipientCount} destinatarios${
            result.errorCount ? ` (${result.errorCount} lotes con error)` : ""
          }.`
        );
        setSubject("");
        setBodyHtml("");
        setScheduledFor("");
        setRecipientPreview(null);
        loadHistory();
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Error enviando.");
    } finally {
      setIsSending(false);
    }
  };

  const saveSignature = async () => {
    setError("");
    setSuccess("");
    try {
      const result = await communicationService.updateMySignature(signature);
      setSignature(result.signature);
      setSuccess("Firma guardada.");
    } catch (err) {
      setError(err?.response?.data?.message || "Error guardando firma.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-[var(--text-main)]">
          Comunicaciones por correo
        </h3>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Envía mensajes a los usuarios. La firma de tu perfil se agrega al
          final automáticamente.
        </p>
      </div>

      <section className="space-y-4 rounded-[20px] bg-white/80 p-4 shadow-sm sm:p-5">
        <div>
          <label className="field-label">Asunto</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="app-input"
            placeholder="Ej: Recordatorio reunión de septiembre"
          />
        </div>

        <div>
          <label className="field-label">Cuerpo</label>
          <RichTextEditor
            value={bodyHtml}
            onChange={setBodyHtml}
            placeholder="Escribe el contenido del correo..."
            minHeight={220}
          />
        </div>

        <div>
          <label className="field-label">Audiencia</label>
          <div className="flex flex-wrap gap-2">
            {AUDIENCE_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  audience === opt.value
                    ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                    : "border-[var(--line-soft)] bg-white text-[var(--text-main)]"
                }`}
              >
                <input
                  type="radio"
                  name="audience"
                  value={opt.value}
                  checked={audience === opt.value}
                  onChange={() => setAudience(opt.value)}
                  className="sr-only"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>

        {audience === "roles" && (
          <div className="rounded-[14px] bg-[var(--surface-1)] p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-soft)]">
              Roles seleccionados
            </p>
            <div className="flex flex-wrap gap-2">
              {ROLE_OPTIONS.map((r) => {
                const checked = selectedRoles.includes(r.value);
                return (
                  <label
                    key={r.value}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${
                      checked
                        ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                        : "border-[var(--line-soft)] bg-white text-[var(--text-main)]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedRoles((prev) =>
                          prev.includes(r.value)
                            ? prev.filter((x) => x !== r.value)
                            : [...prev, r.value]
                        )
                      }
                      className="sr-only"
                    />
                    {r.label}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {audience === "groups" && (
          <div className="rounded-[14px] bg-[var(--surface-1)] p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-soft)]">
              Grupos seleccionados
            </p>
            <div className="flex flex-wrap gap-2">
              {allGroups.map((g) => {
                const checked = selectedGroupIds.includes(g._id);
                return (
                  <label
                    key={g._id}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm ${
                      checked
                        ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                        : "border-[var(--line-soft)] bg-white text-[var(--text-main)]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedGroupIds((prev) =>
                          prev.includes(g._id)
                            ? prev.filter((x) => x !== g._id)
                            : [...prev, g._id]
                        )
                      }
                      className="sr-only"
                    />
                    {g.name}
                  </label>
                );
              })}
              {!allGroups.length && (
                <p className="text-xs text-[var(--text-muted)]">
                  No hay grupos creados.
                </p>
              )}
            </div>
          </div>
        )}

        {audience === "users" && (
          <div className="rounded-[14px] bg-[var(--surface-1)] p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-soft)]">
                Usuarios ({selectedUserIds.length})
              </p>
              {selectedUserIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedUserIds([])}
                  className="text-xs text-[var(--text-muted)] hover:underline"
                >
                  Limpiar
                </button>
              )}
            </div>
            <input
              type="search"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Buscar por nombre o email"
              className="app-input mb-2"
            />
            <div className="max-h-[240px] space-y-1 overflow-y-auto">
              {filteredUsers.map((u) => {
                const checked = selectedUserIds.includes(u._id);
                return (
                  <label
                    key={u._id}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-white"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedUserIds((prev) =>
                          prev.includes(u._id)
                            ? prev.filter((x) => x !== u._id)
                            : [...prev, u._id]
                        )
                      }
                    />
                    <span className="font-medium text-[var(--text-main)]">
                      {u.username}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {u.email}
                    </span>
                    <span className="ml-auto text-[10px] uppercase text-[var(--text-soft)]">
                      {u.role}
                    </span>
                  </label>
                );
              })}
              {!filteredUsers.length && (
                <p className="text-xs text-[var(--text-muted)]">Sin resultados.</p>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line-soft)] pt-3">
          <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            Programar para:
            <input
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="app-input !min-h-[36px] !py-1 text-sm"
            />
            {scheduledFor && (
              <button
                type="button"
                onClick={() => setScheduledFor("")}
                className="text-xs text-[var(--text-muted)] hover:underline"
              >
                Limpiar
              </button>
            )}
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line-soft)] pt-3">
          <div className="text-sm">
            <button
              type="button"
              onClick={calcRecipients}
              disabled={isCalcPreview}
              className="app-button-ghost"
            >
              {isCalcPreview ? "Calculando..." : "Calcular destinatarios"}
            </button>
            {recipientPreview && (
              <span className="ml-3 text-[var(--text-muted)]">
                {recipientPreview.total} destinatarios
                {recipientPreview.sample?.length > 0 &&
                  ` (ej: ${recipientPreview.sample.slice(0, 3).join(", ")})`}
              </span>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleSend(true)}
              disabled={isSending}
              className="app-button-ghost"
            >
              Enviar prueba a mí
            </button>
            <button
              type="button"
              onClick={() => handleSend(false)}
              disabled={isSending}
              className="app-button-primary"
            >
              {isSending
                ? "Enviando..."
                : scheduledFor
                ? "Programar envío"
                : "Enviar"}
            </button>
          </div>
        </div>

        {error && <p className="status-error">{error}</p>}
        {success && (
          <p className="rounded-[12px] bg-green-50 px-3 py-2 text-sm text-green-700">
            {success}
          </p>
        )}
      </section>

      <section className="space-y-3 rounded-[20px] bg-white/80 p-4 shadow-sm sm:p-5">
        <h4 className="text-base font-semibold text-[var(--text-main)]">
          Mi firma
        </h4>
        <p className="text-xs text-[var(--text-muted)]">
          Se agregará al final de cada correo que envíes desde este panel.
        </p>
        {signatureLoaded ? (
          <>
            <RichTextEditor
              value={signature}
              onChange={setSignature}
              placeholder="Ej: Dr. Pérez · Coordinador de la biblioteca"
              minHeight={110}
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={saveSignature}
                className="app-button-secondary"
              >
                Guardar firma
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">Cargando firma...</p>
        )}
      </section>

      <section className="space-y-3 rounded-[20px] bg-white/80 p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between">
          <h4 className="text-base font-semibold text-[var(--text-main)]">
            Historial
          </h4>
          <button
            type="button"
            onClick={loadHistory}
            disabled={historyLoading}
            className="app-button-ghost"
          >
            {historyLoading ? "Actualizando..." : "Actualizar"}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-[var(--text-soft)]">
              <tr>
                <th className="px-2 py-2">Fecha</th>
                <th className="px-2 py-2">Asunto</th>
                <th className="px-2 py-2">Audiencia</th>
                <th className="px-2 py-2">Destinatarios</th>
                <th className="px-2 py-2">Autor</th>
                <th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {historyLoading && history.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-2 py-3 text-center text-[var(--text-muted)]">
                    Cargando...
                  </td>
                </tr>
              )}
              {!historyLoading && history.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-2 py-3 text-center text-[var(--text-muted)]">
                    Aún no se han enviado comunicaciones.
                  </td>
                </tr>
              )}
              {history.map((item) => {
                const isScheduled = item.status === "scheduled";
                const dateToShow = isScheduled ? item.scheduledFor : item.sentAt;
                return (
                  <tr key={item._id} className="border-t border-[var(--line-soft)]">
                    <td className="px-2 py-2 text-xs text-[var(--text-muted)]">
                      {dateToShow
                        ? format(new Date(dateToShow), "dd/MM/yyyy HH:mm")
                        : "—"}
                      {isScheduled && (
                        <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                          PROGRAMADO
                        </span>
                      )}
                      {item.status === "failed" && (
                        <span className="ml-1 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-semibold text-red-800">
                          ERROR
                        </span>
                      )}
                      {item.status === "cancelled" && (
                        <span className="ml-1 rounded-full bg-gray-200 px-1.5 py-0.5 text-[9px] font-semibold text-gray-700">
                          CANCELADO
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 font-medium text-[var(--text-main)]">
                      {item.subject}
                    </td>
                    <td className="px-2 py-2 text-xs text-[var(--text-muted)]">
                      {describeAudience(item)}
                    </td>
                    <td className="px-2 py-2 text-xs text-[var(--text-muted)]">
                      {isScheduled ? "—" : item.recipientCount}
                      {item.errorCount > 0 && (
                        <span className="ml-1 text-red-600">
                          ({item.errorCount} err)
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-xs text-[var(--text-muted)]">
                      {item.sender?.username || item.senderName}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        {isScheduled && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm("¿Cancelar envío programado?")) return;
                              try {
                                await communicationService.cancelScheduled(item._id);
                                loadHistory();
                              } catch (err) {
                                toast.error(err?.response?.data?.message || "Error.");
                              }
                            }}
                            className="text-xs text-red-600 hover:underline"
                          >
                            Cancelar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewItem(item)}
                          className="text-xs text-[var(--brand)] hover:underline"
                        >
                          Ver
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {viewItem && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
          onClick={() => setViewItem(null)}
        >
          <div
            className="glass-panel max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-[24px] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-[var(--text-soft)]">
                  {viewItem.sentAt
                    ? format(new Date(viewItem.sentAt), "dd/MM/yyyy HH:mm")
                    : viewItem.scheduledFor
                    ? `Programado: ${format(new Date(viewItem.scheduledFor), "dd/MM/yyyy HH:mm")}`
                    : "—"}{" "}
                  ·{" "}
                  {viewItem.sender?.username || viewItem.senderName}
                </p>
                <h3 className="mt-1 text-lg font-semibold text-[var(--text-main)]">
                  {viewItem.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewItem(null)}
                className="rounded-full bg-white p-1.5 text-[var(--text-muted)] shadow-sm"
              >
                ✕
              </button>
            </div>
            <div
              className="tiptap-content rounded-[12px] bg-white p-4 text-sm text-[var(--text-main)]"
              dangerouslySetInnerHTML={{ __html: viewItem.bodyHtml }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function describeAudience(item) {
  if (item.audience === "all") return "Todos";
  if (item.audience === "roles") return `Roles: ${(item.roles || []).join(", ")}`;
  if (item.audience === "groups")
    return `Grupos: ${(item.groupIds || []).map((g) => g.name).join(", ")}`;
  if (item.audience === "users")
    return `Usuarios (${(item.userIds || []).length})`;
  return item.audience;
}

export default CommunicationsPanel;
