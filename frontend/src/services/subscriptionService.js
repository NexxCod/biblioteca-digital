import api from "./api";

const listMine = async () => {
  const r = await api.get("/subscriptions/me");
  return r.data;
};

const check = async (folderId) => {
  const r = await api.get(`/subscriptions/folder/${folderId}`);
  return r.data;
};

const subscribe = async (folderId, includeSubfolders = false) => {
  const r = await api.post(`/subscriptions/folder/${folderId}`, {
    includeSubfolders,
  });
  return r.data;
};

const unsubscribe = async (folderId) => {
  await api.delete(`/subscriptions/folder/${folderId}`);
};

export default { listMine, check, subscribe, unsubscribe };
