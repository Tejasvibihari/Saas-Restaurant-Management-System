import { useEffect } from "react";
import apiClient from "../../lib/apiClient";
import { itemKey, printKot, readLedger, writeLedger } from "./kotPrint";
import { KOT_MODES, useKotSettings } from "./kotSettings";
import { emitKotStatus as emit } from "./kotStatus";

const POLL_MS = 5000;
/** Orders older than this when auto-print starts are treated as already handled. */
const BACKLOG_MS = 2 * 60 * 1000;
/**
 * Timer inside a Web Worker: Chrome heavily throttles normal timers in
 * background/minimised tabs (down to once a minute), but not worker timers.
 */
function startTicker(onTick) {
  try {
    const src = `setInterval(() => postMessage(0), ${POLL_MS});`;
    const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    const worker = new Worker(url);
    worker.onmessage = onTick;
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = setInterval(onTick, POLL_MS);
    return () => clearInterval(id);
  }
}

/**
 * Headless component mounted in the admin layout. When this device's KOT mode
 * is "auto", it watches active orders and prints:
 *   - a full KOT for every new order
 *   - an "ADD-ON KOT" with only the new items when items are added to an order
 * Every order/item prints once (a record is kept in this browser), and only
 * one tab per browser prints, so several open tabs never double print.
 */
export default function KotAutoPrinter() {
  const { mode, branchId, printAddOns } = useKotSettings();

  useEffect(() => {
    if (mode !== KOT_MODES.auto) {
      emit({ state: mode === KOT_MODES.off ? "off" : "manual", error: "" });
      return undefined;
    }

    let stopped = false;
    let stopTicker = null;
    let releaseLock = null;
    const startedAt = Date.now();
    let busy = false;

    const check = async () => {
      if (busy || stopped) return;
      busy = true;
      try {
        const qs = new URLSearchParams({ status: "active" });
        if (branchId) qs.set("branchId", branchId);
        const data = await apiClient.get(`/api/v1/admin/orders?${qs}`);
        const orders = Array.isArray(data?.orders) ? data.orders : [];
        const ledger = readLedger();
        const jobs = [];

        // Oldest first so the kitchen gets tickets in order.
        for (const order of [...orders].reverse()) {
          if (order.status === "cancelled") continue;
          const id = String(order.id || order._id);
          const items = order.items ?? [];
          const keys = items.map(itemKey);
          const entry = ledger[id];

          if (!entry) {
            const created = new Date(order.createdAt).getTime();
            const isBacklog = Number.isFinite(created) && created < startedAt - BACKLOG_MS;
            ledger[id] = { items: keys, at: Date.now() };
            if (!isBacklog && items.length) jobs.push(() => printKot(order, items, { kind: "new" }));
            continue;
          }

          const known = new Set(entry.items);
          const added = items.filter((it, i) => !known.has(keys[i]));
          if (added.length) {
            entry.items = keys;
            entry.at = Date.now();
            if (printAddOns) jobs.push(() => printKot(order, added, { kind: "addon" }));
          }
        }

        // Save first, so a refresh mid-print can never print the same ticket twice.
        writeLedger(ledger);
        for (const job of jobs) await job();
        emit({
          state: "active",
          error: "",
          lastCheck: Date.now(),
          ...(jobs.length ? { lastPrint: Date.now() } : {}),
        });
      } catch (err) {
        emit({ state: "active", error: err?.message || "Couldn't check for new orders.", lastCheck: Date.now() });
      } finally {
        busy = false;
      }
    };

    const run = () => {
      emit({ state: "active", error: "" });
      check();
      stopTicker = startTicker(check);
    };

    // One printing tab per browser: the others wait and take over if it closes.
    if (navigator.locks?.request) {
      emit({ state: "waiting", error: "" });
      navigator.locks.request("rms-kot-auto-printer", () => {
        if (stopped) return undefined;
        run();
        return new Promise((resolve) => {
          releaseLock = resolve;
        });
      });
    } else {
      run();
    }

    return () => {
      stopped = true;
      stopTicker?.();
      releaseLock?.();
    };
  }, [mode, branchId, printAddOns]);

  return null;
}
