import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import notificationService from "../services/notificationService";

const POLL_INTERVAL_MS = 60 * 1000;

const ICONS = {
  file_approved: "✓",
  file_rejected: "✕",
  comment_new: "💬",
  subscribed_folder_new_file: "📁",
  announcement: "📢",
};

const COLORS = {
  file_approved: "text-emerald-700",
  file_rejected: "text-red-700",
  comment_new: "text-blue-700",
  subscribed_folder_new_file: "text-amber-700",
  announcement: "text-purple-700",
};

function NotificationsBell() {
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
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/70 text-[var(--text-main)] shadow-sm hover:bg-white"
        aria-label="Notificaciones"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
          <path d="M10 2a6 6 0 0 0-6 6v3.6L2.7 13a1 1 0 0 0 .7 1.7h13.2a1 1 0 0 0 .7-1.7L16 11.6V8a6 6 0 0 0-6-6Z" />
          <path d="M8 16a2 2 0 0 0 4 0H8Z" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white shadow-md">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[360px] max-w-[92vw] rounded-[16px] border border-white/60 bg-white/95 shadow-2xl backdrop-blur-sm">
          <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-4 py-2.5">
            <p className="text-sm font-semibold text-[var(--text-main)]">Notificaciones</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                Marcar todo como leído
              </button>
            )}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {loading && (
              <p className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                Cargando...
              </p>
            )}
            {!loading && items.length === 0 && (
              <p className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                No tienes notificaciones aún.
              </p>
            )}
            {items.map((item) => (
              <button
                key={item._id}
                type="button"
                onClick={() => handleItemClick(item)}
                className={`flex w-full items-start gap-3 border-b border-[var(--line-soft)] px-4 py-3 text-left transition-colors hover:bg-white ${
                  !item.readAt ? "bg-blue-50/60" : ""
                }`}
              >
                <span className={`text-base ${COLORS[item.type] || ""}`}>
                  {ICONS[item.type] || "•"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--text-main)] line-clamp-2">
                    {item.title}
                  </p>
                  {item.body && (
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] line-clamp-2">
                      {item.body}
                    </p>
                  )}
                  <p className="mt-1 text-[10px] uppercase tracking-wide text-[var(--text-soft)]">
                    {format(new Date(item.createdAt), "dd/MM HH:mm")}
                  </p>
                </div>
                {!item.readAt && (
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--brand)]" />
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
