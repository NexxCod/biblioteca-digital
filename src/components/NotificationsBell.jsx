import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import notificationService from "../services/notificationService";
import Icono from "./Icono";

const POLL_INTERVAL_MS = 60 * 1000;

const ICONS = {
  file_approved: "seleccionar",
  file_rejected: "cerrar",
  comment_new: "comentario",
  subscribed_folder_new_file: "carpeta",
  announcement: "info",
  // «Tus archivos se abrieron N veces el mes pasado» (lleva a Mis aportes).
  monthly_recognition: "ojo",
};

const COLORS = {
  file_approved: "text-ok-ink",
  file_rejected: "text-danger-ink",
  comment_new: "text-info-ink",
  subscribed_folder_new_file: "text-warn-ink",
  announcement: "text-violet-ink",
  monthly_recognition: "text-ok-ink",
};

function NotificationsBell({ plano = false }) {
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef(null);

  const fetchUnread = useCallback(async () => {
    try {
      const n = await notificationService.unreadCount();
      setUnread(n);
    } catch {
      /* noop */
    }
  }, []);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await notificationService.list({ limit: 15 });
      setItems(data.items || []);
      setUnread(data.unreadCount || 0);
    } catch {
      /* noop */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnread();
    const t = setInterval(fetchUnread, POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [fetchUnread]);

  useEffect(() => {
    if (open) loadList();
  }, [open, loadList]);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  const handleItemClick = async (item) => {
    if (!item.readAt) {
      try {
        await notificationService.markRead(item._id);
        setUnread((u) => Math.max(0, u - 1));
      } catch {
        /* noop */
      }
    }
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  const handleMarkAll = async () => {
    try {
      await notificationService.markAllRead();
      setUnread(0);
      setItems((prev) => prev.map((it) => ({ ...it, readAt: it.readAt || new Date() })));
    } catch {
      /* noop */
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className={`icon-btn relative ${plano ? "icon-btn-plain text-ink" : ""}`}
        aria-label={unread > 0 ? `Avisos: ${unread} sin leer` : "Avisos"}
        aria-expanded={open}
        title="Avisos"
      >
        <Icono nombre="campana" tamano={18} />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-danger-on ring-2 ring-card">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[360px] max-w-[92vw] rounded-card border border-line bg-card shadow-flotante">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p className="card-title">Avisos</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="text-xs font-semibold text-accent-ink hover:underline"
              >
                Marcar todo como leído
              </button>
            )}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {loading && (
              <p className="px-4 py-6 text-center text-xs text-muted">
                Cargando avisos…
              </p>
            )}
            {!loading && items.length === 0 && (
              <p className="px-4 py-6 text-center text-xs text-muted">
                No tienes avisos. Si sigues una carpeta, aquí verás lo que se suba a ella.
              </p>
            )}
            {items.map((item) => (
              <button
                key={item._id}
                type="button"
                onClick={() => handleItemClick(item)}
                className={`flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition-colors hover:bg-surface-2 ${
                  !item.readAt ? "bg-accent-soft" : ""
                }`}
              >
                <span className={`mt-0.5 ${COLORS[item.type] || "text-muted"}`}>
                  <Icono nombre={ICONS[item.type] || "info"} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink line-clamp-2">
                    {item.title}
                  </p>
                  {item.body && (
                    <p className="mt-0.5 text-xs text-muted line-clamp-2">
                      {item.body}
                    </p>
                  )}
                  <p className="mt-1 text-[10px] uppercase tracking-wide text-muted">
                    {format(new Date(item.createdAt), "dd/MM HH:mm")}
                  </p>
                </div>
                {!item.readAt && (
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationsBell;
