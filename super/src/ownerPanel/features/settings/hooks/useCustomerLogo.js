import { useCallback, useEffect, useState } from "react";
import apiClient from "../../../lib/apiClient";
import { CUSTOMER_LOGO_KEYS } from "../customerLogo";

const SETTINGS_URL = "/api/v1/admin/settings";

/** Loads and edits the restaurant's customer logo outside the settings page. */
export default function useCustomerLogo() {
  const [saved, setSaved] = useState(null);
  const [changes, setChanges] = useState({});
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiClient.get(SETTINGS_URL);
      setSaved(data?.settings?.appearance ?? {});
    } catch (err) {
      setError(err?.message || "Couldn't load the restaurant logos.");
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch settings on mount
    load();
  }, [load]);

  const changedKeys = CUSTOMER_LOGO_KEYS.filter(
    (key) => key in changes && (changes[key] || "") !== (saved?.[key] || ""),
  );

  const save = async () => {
    if (changedKeys.length === 0) return;
    const appearance = Object.fromEntries(changedKeys.map((key) => [key, changes[key]]));
    const data = await apiClient.patch(SETTINGS_URL, { appearance });
    const next = data?.settings?.appearance ?? {};
    setSaved(next);
    setChanges({});
    // The admin layout shows one of these logos in its sidebar.
    window.dispatchEvent(new CustomEvent("admin:appearance-updated", { detail: next }));
  };

  return {
    appearance: saved ? { ...saved, ...changes } : null,
    modified: changedKeys.length > 0,
    error,
    reload: load,
    change: (patch) => setChanges((prev) => ({ ...prev, ...patch })),
    discard: () => setChanges({}),
    save,
  };
}
