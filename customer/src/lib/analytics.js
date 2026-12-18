import apiClient from "./apiClient";

const VISITOR_KEY = "rms_visitor_id";
let visitorId = "";

/** Random id for this browser, used only to count unique visitors. */
function getVisitorId() {
  if (visitorId) return visitorId;
  try {
    visitorId = localStorage.getItem(VISITOR_KEY) || "";
  } catch {
    // Storage is blocked: the id lasts for this page only.
  }
  if (!visitorId) {
    visitorId = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    try {
      localStorage.setItem(VISITOR_KEY, visitorId);
    } catch {
      // See above.
    }
  }
  return visitorId;
}

/** Records a QR menu interaction. Never blocks or breaks the menu if it fails. */
export function trackEvent(token, type, menuItemId) {
  if (!token) return;
  apiClient
    .post(
      "/api/v1/public/analytics/events",
      { token, visitorId: getVisitorId(), type, ...(menuItemId ? { menuItemId } : {}) },
      { keepalive: true },
    )
    .catch(() => {});
}

let scanTracked = false;

/**
 * Counts one scan per page opening. Scanning a QR code is always a fresh
 * navigation, so refreshing the page or coming back to it is not a new scan.
 */
export function trackScan(token) {
  if (scanTracked) return;
  scanTracked = true;
  const [navigation] = performance.getEntriesByType?.("navigation") ?? [];
  if (navigation && navigation.type !== "navigate") return;
  trackEvent(token, "scan");
}
