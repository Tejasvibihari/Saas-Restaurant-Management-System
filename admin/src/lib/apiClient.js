const RAW_BASE_URL = import.meta.env.VITE_API_URL ?? "";
const TOKEN_KEY = "rms_admin_token";

function resolveBaseUrl() {
  if (!RAW_BASE_URL) return "";
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    const isRemoteHost = host !== "localhost" && host !== "127.0.0.1";
    const pointsToLocal =
      RAW_BASE_URL.includes("localhost") || RAW_BASE_URL.includes("127.0.0.1");
    // When accessing via port-forwarding / devtunnels, route through Vite's same-origin /api proxy
    if (isRemoteHost && pointsToLocal) {
      return "";
    }
  }
  return RAW_BASE_URL;
}

export const BASE_URL = resolveBaseUrl();

export function resolveMediaUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/uploads/") || trimmed.startsWith("/food/")) {
    return BASE_URL ? `${BASE_URL.replace(/\/$/, "")}${trimmed}` : trimmed;
  }
  return trimmed;
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

// A proxy can refuse a big upload before the API sees it. That reply has no CORS headers, so the
// browser reports a plain network failure; for a large body, say what most likely went wrong.
const LARGE_BODY_CHARS = 1_000_000;
const TOO_LARGE_MESSAGE =
  "The file is too large to upload. Please choose a smaller file and try again.";

function networkErrorMessage(body) {
  return typeof body === "string" && body.length >= LARGE_BODY_CHARS
    ? "Upload failed. The file may be too large, or the connection dropped. Try a smaller file."
    : "Unable to reach the server. Check your connection and try again.";
}

async function request(path, { method = "GET", body, headers } = {}) {
  const token = getAuthToken();
  const init = {
    method,
    credentials: "include",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, init);
  } catch {
    throw new ApiError(
      0,
      networkErrorMessage(init.body),
    );
  }

  // The API renews a session token that is more than a day old.
  const renewed = response.headers.get("x-session-token");
  if (renewed) setAuthToken(renewed);

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    if (response.status === 401 && token) {
      setAuthToken("");
      window.dispatchEvent(new CustomEvent("rms:session-expired"));
    }
    const message =
      (typeof data?.message === "string" && data.message) ||
      (response.status === 413 ? TOO_LARGE_MESSAGE : `Request failed (${response.status}).`);
    throw new ApiError(response.status, message, data);
  }

  if (data?.token && path.includes("/auth/")) {
    setAuthToken(data.token);
  } else if (path.endsWith("/auth/logout")) {
    setAuthToken("");
  }

  return data;
}

const apiClient = {
  get: (path, options) => request(path, { ...options, method: "GET" }),
  post: (path, body, options) =>
    request(path, { ...options, method: "POST", body }),
  patch: (path, body, options) =>
    request(path, { ...options, method: "PATCH", body }),
  put: (path, body, options) =>
    request(path, { ...options, method: "PUT", body }),
  delete: (path, options) => request(path, { ...options, method: "DELETE" }),
};

export default apiClient;
