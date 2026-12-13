import React, { useCallback, useEffect, useState } from "react";
import announcementService from "../services/announcementService";

const VARIANT_STYLES = {
  info: "bg-info-bg text-info-ink border-info",
  warning: "bg-warn-bg text-warn-ink border-warn",
  success: "bg-ok-bg text-ok-ink border-ok",
};

function AnnouncementBanner() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await announcementService.listActive();
      setItems(data || []);
    } catch (err) {
      setError(err?.message || "");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDismiss = async (id) => {
    try {
      await announcementService.dismiss(id);
      setItems((prev) => prev.filter((a) => a._id !== id));
    } catch {
      /* noop */
    }
  };

  if (!items.length) return null;
  if (error) return null;

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div
          key={item._id}
          className={`flex items-start gap-3 rounded-card border px-4 py-3 shadow-sm ${
            VARIANT_STYLES[item.variant] || VARIANT_STYLES.info
          }`}
        >
          <div className="flex-1">
            <p className="text-sm font-semibold">{item.title}</p>
            {item.body && (
              <div
                className="tiptap-content mt-1 text-sm"
                dangerouslySetInnerHTML={{ __html: item.body }}
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => handleDismiss(item._id)}
            className="shrink-0 rounded-full bg-card px-2 py-0.5 text-xs hover:bg-card"
            aria-label="Descartar"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export default AnnouncementBanner;
