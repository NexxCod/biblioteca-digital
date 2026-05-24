import api from "./api";

const previewRecipients = async (payload) => {
  const response = await api.post("/admin/communications/preview", payload);
  return response.data;
};

const sendCommunication = async (payload) => {
  const response = await api.post("/admin/communications", payload);
  return response.data;
};

const listCommunications = async (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, value);
    }
  });
  const response = await api.get(`/admin/communications?${search.toString()}`);
  return response.data;
};

const getCommunication = async (id) => {
  const response = await api.get(`/admin/communications/${id}`);
  return response.data;
};

const fetchMySignature = async () => {
  const response = await api.get("/admin/me/signature");
  return response.data;
};

const updateMySignature = async (signature) => {
  const response = await api.put("/admin/me/signature", { signature });
  return response.data;
};

const cancelScheduled = async (id) => {
  const r = await api.patch(`/admin/communications/${id}/cancel`);
  return r.data;
};

const communicationService = {
  previewRecipients,
  sendCommunication,
  listCommunications,
  getCommunication,
  fetchMySignature,
  updateMySignature,
  cancelScheduled,
};

export default communicationService;
