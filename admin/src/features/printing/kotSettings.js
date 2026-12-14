import { useEffect, useState } from "react";
import { readStorage, writeStorage } from "../../lib/storage";

/**
 * KOT (kitchen order ticket) printer settings. Saved per DEVICE (browser),
 * not per account: only the counter PC that has the printer should print,
 * while staff phones logged into the same account stay on "off".
 */
const KEY = "rms-kot-settings";
const EVENT = "rms:kot-settings";

export const KOT_MODES = {
  auto: "auto", // print every new order (and added items) automatically
  manual: "manual", // show a "Print KOT" button on each order
  off: "off", // no printer on this device
};

export const DEFAULT_KOT_SETTINGS = {
  mode: KOT_MODES.off,
  paper: "80", // "80" | "58" mm
  copies: 1, // 1–3
  branchId: "", // "" = every branch this login can see
  printAddOns: true, // print a short "ADD-ON KOT" when items are added to a running order
};

export function getKotSettings() {
  try {
    const saved = JSON.parse(readStorage(KEY) || "{}");
    const merged = { ...DEFAULT_KOT_SETTINGS, ...saved };
    if (!Object.values(KOT_MODES).includes(merged.mode)) merged.mode = KOT_MODES.off;
    if (!["80", "58"].includes(String(merged.paper))) merged.paper = "80";
    merged.copies = Math.min(3, Math.max(1, Number(merged.copies) || 1));
    return merged;
  } catch {
    return { ...DEFAULT_KOT_SETTINGS };
  }
}

export function saveKotSettings(patch) {
  const next = { ...getKotSettings(), ...patch };
  writeStorage(KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  return next;
}

/** Live settings: updates when changed in this tab or another tab. */
export function useKotSettings() {
  const [settings, setSettings] = useState(getKotSettings);
  useEffect(() => {
    const refresh = () => setSettings(getKotSettings());
    const onStorage = (e) => e.key === KEY && refresh();
    window.addEventListener(EVENT, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return settings;
}
