import api from "./api";

const fetchAdminSettings = async () => {
  const response = await api.get("/admin/settings");
  return response.data;
};

const fetchPublicSettings = async () => {
  const response = await api.get("/admin/settings/public");
  return response.data;
};

const updateAdminSettings = async (payload) => {
  const response = await api.patch("/admin/settings", payload);
  return response.data;
};

const appSettingsService = {
  fetchAdminSettings,
  fetchPublicSettings,
  updateAdminSettings,
};

export default appSettingsService;
