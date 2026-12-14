/**
 * Drop-in replacement for the admin panel's apiClient, used by the owner
 * screens copied into the super panel (src/ownerPanel/**).
 *
 * Every `/api/v1/admin/<path>` call is sent to
 * `/api/v1/super-admin/users/<actingAdminId>/act/<path>`, authenticated with
 * the super admin's cookie. The server runs the exact same admin route for
 * that restaurant owner, so behaviour (AI import, image storage, …) is identical.
 */
const RAW_BASE_URL = import.meta.env.VITE_API_URL ?? "";

function resolveBaseUrl() {
  if (!RAW_BASE_URL) return "";
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    const isRemoteHost = host !== "localhost" && host !== "127.0.0.1";
    const pointsToLocal = RAW_BASE_URL.includes("localhost") || RAW_BASE_URL.includes("127.0.0.1");
    if (isRemoteHost && pointsToLocal) return "";
  }
  return RAW_BASE_URL;
}

export const BASE_URL = resolveBaseUrl();

let actingAdminId = "";

/** Set by <OwnerPanelProvider> to the restaurant owner being managed. */
export function setActingAdminId(id) {
  actingAdminId = id ? String(id) : "";
}

export function resolveMediaUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/uploads/") || trimmed.startsWith("/food/")) {
    return BASE_URL ? `${BASE_URL.replace(/\/$/, "")}${trimmed}` : trimmed;
  }
  return trimmed;
}

// Kept for API compatibility with the admin client; the super admin uses a cookie.
export function getAuthToken() {
  return "";
}
export function setAuthToken() {}

export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const ADMIN_PREFIX = "/api/v1/admin/";

function mapPath(path) {
  if (!path.startsWith(ADMIN_PREFIX)) return path;
  if (!actingAdminId) throw new ApiError(0, "No restaurant selected.");
  return `/api/v1/super-admin/users/${encodeURIComponent(actingAdminId)}/act/${path.slice(ADMIN_PREFIX.length)}`;
}

async function request(path, { method = "GET", body, headers } = {}) {
  const init = {
    method,
    credentials: "include",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  let response;
  try {
    response = await fetch(`${BASE_URL}${mapPath(path)}`, init);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(0, "Unable to reach the server. Check your connection and try again.");
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const message = (typeof data?.message === "string" && data.message) || `Request failed (${response.status}).`;
    throw new ApiError(response.status, message, data);
  }
  return data;
}

const apiClient = {
  get: (path, options) => request(path, { ...options, method: "GET" }),
  post: (path, body, options) => request(path, { ...options, method: "POST", body }),
  patch: (path, body, options) => request(path, { ...options, method: "PATCH", body }),
  put: (path, body, options) => request(path, { ...options, method: "PUT", body }),
  delete: (path, options) => request(path, { ...options, method: "DELETE" }),
};

export default apiClient;
