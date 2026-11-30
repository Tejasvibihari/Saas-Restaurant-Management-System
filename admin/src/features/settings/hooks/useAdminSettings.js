import { useCallback, useEffect, useState } from "react";
import useTheme from "../../../hooks/useTheme";
import apiClient from "../../../lib/apiClient";
import { applyAppearance } from "../applyAppearance";
import { toDraft } from "./settingsModel";

/**
 * Loads and updates AdminSetting from `/api/v1/admin/settings` (MongoDB).
 */
export default function useAdminSettings() {
  const { setTheme } = useTheme();
  const [settings, setSettings] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [save, setSave] = useState({ status: "idle", error: null });

  const load = useCallback(async () => {
    setStatus("loading");
    setError("");
    try {
      const data = await apiClient.get("/api/v1/admin/settings");
      const normalized = {
        ...toDraft(data?.settings),
        updatedAt: data?.settings?.updatedAt ?? null,
      };
      setSettings(normalized);
      setStatus("ready");
      applyAppearance(normalized.appearance);
    } catch (err) {
      setError(err?.message || "Couldn't load settings.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch settings on mount
    load();
  }, [load]);

  const saveSettings = useCallback(
    async (patch) => {
      setSave({ status: "saving", error: null });
      try {
        const data = await apiClient.patch("/api/v1/admin/settings", patch);
        const normalized = {
          ...toDraft(data?.settings),
          updatedAt: data?.settings?.updatedAt ?? null,
        };
        setSettings(normalized);
        applyAppearance(
          normalized.appearance,
          patch.appearance?.theme ? setTheme : undefined,
        );
        setSave({ status: "saved", error: null });
      } catch (err) {
        setSave({
          status: "error",
          error: err?.message || "Couldn't save settings.",
        });
      }
    },
    [setTheme],
  );

  const resetDefaults = useCallback(async () => {
    setSave({ status: "saving", error: null });
    try {
      const data = await apiClient.post("/api/v1/admin/settings/reset");
      const normalized = {
        ...toDraft(data?.settings),
        updatedAt: data?.settings?.updatedAt ?? null,
      };
      setSettings(normalized);
      applyAppearance(normalized.appearance, setTheme);
      setSave({ status: "saved", error: null });
    } catch (err) {
      setSave({
        status: "error",
        error: err?.message || "Couldn't reset settings.",
      });
    }
  }, [setTheme]);

  return {
    settings,
    status,
    error,
    save,
    reload: load,
    saveSettings,
    resetDefaults,
  };
}
