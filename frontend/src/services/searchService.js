import api from "./api";

const search = async (q, signal) => {
  if (!q || !q.trim()) return { files: [], folders: [], tags: [] };
  const r = await api.get(`/search?q=${encodeURIComponent(q)}`, { signal });
  return r.data;
};

export default { search };
