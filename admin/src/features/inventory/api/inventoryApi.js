import apiClient from "../../../lib/apiClient";

const BASE = "/api/v1/admin/inventory";

function qs(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    // "all" means "no filter" for list filters, but scope=all is a real choice (every branch).
    if (value !== undefined && value !== null && value !== "" && (value !== "all" || key === "scope")) {
      search.set(key, String(value));
    }
  }
  const str = search.toString();
  return str ? `?${str}` : "";
}

const inventoryApi = {
  overview: (params) => apiClient.get(`${BASE}${qs(params)}`),
  transactions: (params) => apiClient.get(`${BASE}/transactions${qs(params)}`),
  shoppingList: (params) => apiClient.get(`${BASE}/shopping-list${qs(params)}`),
  recipeCosts: (params) => apiClient.get(`${BASE}/recipe-costs${qs(params)}`),
  linkSuggestions: (params) => apiClient.get(`${BASE}/link-suggestions${qs(params)}`),

  createItem: (body) => apiClient.post(BASE, body),
  bulkCreate: (body) => apiClient.post(`${BASE}/bulk`, body),
  updateItem: (id, body) => apiClient.patch(`${BASE}/${id}`, body),
  deleteItem: (id) => apiClient.delete(`${BASE}/${id}`),
  adjust: (id, body) => apiClient.post(`${BASE}/${id}/adjust`, body),
  bulkRestock: (body) => apiClient.post(`${BASE}/bulk-restock`, body),
  stockCount: (body) => apiClient.post(`${BASE}/stock-count`, body),

  getLinks: (id) => apiClient.get(`${BASE}/${id}/links`),
  setLinks: (id, links) => apiClient.put(`${BASE}/${id}/links`, { links }),
  applyAutoLinks: (links) => apiClient.post(`${BASE}/auto-link`, { links }),

  expenses: (params) => apiClient.get(`${BASE}/expenses${qs(params)}`),
  createExpense: (body) => apiClient.post(`${BASE}/expenses`, body),
  settleExpense: (id, body = {}) => apiClient.patch(`${BASE}/expenses/${id}/settle`, body),
  dashboard: (params) => apiClient.get(`${BASE}/dashboard${qs(params)}`),
  staffCashSummary: (params) => apiClient.get(`${BASE}/staff-cash-summary${qs(params)}`),
  settleSalary: (body) => apiClient.post(`${BASE}/expenses/settle-salary`, body),
  undoSalary: (body) => apiClient.post(`${BASE}/expenses/undo-salary`, body),
  deleteExpense: (id) => apiClient.delete(`${BASE}/expenses/${id}`),
};

export default inventoryApi;
