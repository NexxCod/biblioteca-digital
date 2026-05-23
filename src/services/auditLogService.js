import api from "./api";

const listAuditLogs = async (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, value);
    }
  });
  const response = await api.get(`/admin/audit-logs?${search.toString()}`);
  return response.data;
};

const auditLogService = { listAuditLogs };
export default auditLogService;
