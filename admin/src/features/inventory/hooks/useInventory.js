import { useCallback, useEffect, useRef, useState } from "react";
import inventoryApi from "../api/inventoryApi";

/**
 * Loads the stock overview for one branch and keeps it fresh.
 * Search / filters are applied on the client so typing feels instant.
 */
export default function useInventory({ isOwner }) {
  const [branchId, setBranchId] = useState("");
  const [overview, setOverview] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null); // { tone, text }
  const noticeTimer = useRef(null);

  const branchParam = isOwner && branchId ? { branchId } : {};

  const reload = useCallback(async () => {
    try {
      const data = await inventoryApi.overview(isOwner && branchId ? { branchId } : {});
      setOverview(data);
      setStatus("ready");
      setError("");
    } catch (err) {
      setError(err?.message || "Couldn't load stock.");
      setStatus((s) => (s === "ready" ? "ready" : "error"));
    }
  }, [branchId, isOwner]);

  useEffect(() => {
    setStatus("loading");
    reload();
  }, [reload]);

  // Orders deduct stock in the background – refresh quietly every minute while the tab is open.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, 60_000);
    return () => clearInterval(id);
  }, [reload]);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const flash = useCallback((text, tone = "success") => {
    clearTimeout(noticeTimer.current);
    setNotice({ text, tone });
    noticeTimer.current = setTimeout(() => setNotice(null), 5000);
  }, []);

  /** Turns the menuSync result from the server into a short human message. */
  const describeMenuSync = useCallback((menuSync) => {
    if (!menuSync) return "";
    const parts = [];
    if (menuSync.hidden?.length) {
      parts.push(`${menuSync.hidden.map((h) => h.dish).join(", ")} hidden from menu (out of stock)`);
    }
    if (menuSync.shown?.length) {
      parts.push(`${menuSync.shown.map((h) => h.dish).join(", ")} back on the menu`);
    }
    return parts.join(" · ");
  }, []);

  return {
    branchId: branchId || overview?.branch?.id || "",
    branchParam,
    setBranchId,
    overview,
    status,
    error,
    notice,
    flash,
    clearNotice: () => setNotice(null),
    describeMenuSync,
    reload,
  };
}
