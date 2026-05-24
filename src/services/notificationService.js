import api from "./api";

const list = async (params = {}) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") s.set(k, v);
  });
  const r = await api.get(`/notifications?${s.toString()}`);
  return r.data;
};

const unreadCount = async () => {
  const r = await api.get("/notifications/unread-count");
  return r.data.unreadCount || 0;
};

const markRead = async (id) => {
  const r = await api.patch(`/notifications/${id}/read`);
  return r.data;
};

const markAllRead = async () => {
  await api.patch("/notifications/read-all");
};

const getPreferences = async () => {
  const r = await api.get("/notifications/preferences/me");
  return r.data;
};

const updatePreferences = async (payload) => {
  const r = await api.patch("/notifications/preferences/me", payload);
  return r.data;
};

export default {
  list,
  unreadCount,
  markRead,
  markAllRead,
  getPreferences,
  updatePreferences,
};
