const API_BASE = (import.meta.env.VITE_API_URL || "").trim().replace(/\/$/, "");

export function resolveMediaUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/uploads/") || trimmed.startsWith("/food/")) {
    return API_BASE ? `${API_BASE}${trimmed}` : trimmed;
  }
  return trimmed;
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

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
      ...options,
    });
  } catch {
    const err = new Error(networkErrorMessage(options.body));
    err.status = 0;
    throw err;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(
      data?.message ||
        (res.status === 413 ? TOO_LARGE_MESSAGE : `Request failed (${res.status})`),
    );
    err.status = res.status;
    throw err;
  }
  return data;
}

const apiClient = {
  get: (path) => request(path, { method: "GET" }),
  post: (path, body, options) =>
    request(path, { ...options, method: "POST", body: JSON.stringify(body ?? {}) }),
};

export default apiClient;
