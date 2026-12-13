import api from "./api";

const fetchOverview = async () => {
  const response = await api.get("/admin/stats/overview");
  return response.data;
};

const listAccessLog = async (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, value);
    }
  });
  const response = await api.get(
    `/admin/files/access-log?${search.toString()}`
  );
  return response.data;
};

const statsService = { fetchOverview, listAccessLog };
export default statsService;
