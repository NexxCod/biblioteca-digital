import api from "./api";

const listByFile = async (fileId) => {
  const r = await api.get(`/comments/file/${fileId}`);
  return r.data;
};

const create = async (fileId, content) => {
  const r = await api.post(`/comments/file/${fileId}`, { content });
  return r.data;
};

const remove = async (id) => {
  await api.delete(`/comments/${id}`);
};

export default { listByFile, create, remove };
