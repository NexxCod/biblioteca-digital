import api from "./api";

const list = async () => {
  const r = await api.get("/favorites");
  return r.data;
};

const getIds = async () => {
  const r = await api.get("/favorites/ids");
  return r.data.ids || [];
};

const toggle = async (fileId) => {
  const r = await api.post(`/favorites/${fileId}/toggle`);
  return r.data;
};

export default { list, getIds, toggle };
