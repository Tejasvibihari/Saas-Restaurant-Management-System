/** Live status of the auto-printer in this tab (shown on the KOT Printer page). */
export const KOT_STATUS_EVENT = "rms:kot-status";

let lastStatus = { state: "off" };

export function getKotStatus() {
  return lastStatus;
}

export function emitKotStatus(status) {
  lastStatus = { ...lastStatus, ...status };
  window.dispatchEvent(new CustomEvent(KOT_STATUS_EVENT, { detail: lastStatus }));
}
