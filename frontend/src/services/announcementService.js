import api from "./api";

const listActive = async () => {
  const r = await api.get("/announcements/active");
  return r.data;
};

const dismiss = async (id) => {
  await api.post(`/announcements/${id}/dismiss`);
};

// Admin
const listAll = async () => {
  const r = await api.get("/announcements");
  return r.data;
};

const create = async (payload) => {
  const r = await api.post("/announcements", payload);
  return r.data;
};

const update = async (id, payload) => {
  const r = await api.patch(`/announcements/${id}`, payload);
  return r.data;
};

const remove = async (id) => {
  await api.delete(`/announcements/${id}`);
};

export default { listActive, dismiss, listAll, create, update, remove };
