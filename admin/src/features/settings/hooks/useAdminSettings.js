import { useCallback, useEffect, useState } from "react";
import useTheme from "../../../hooks/useTheme";
import apiClient from "../../../lib/apiClient";
import useAuth from "../../auth/hooks/useAuth";
import { applyAppearance } from "../applyAppearance";
import { toDraft } from "./settingsModel";

/**
 * Loads and updates AdminSetting from `/api/v1/admin/settings` (MongoDB).
 */
export default function useAdminSettings() {
  const { setTheme } = useTheme();
  const { user, applyUser } = useAuth();
  const [settings, setSettings] = useState(null);
  const [platformChannels, setPlatformChannels] = useState(null);
  const [whatsappTemplate, setWhatsappTemplate] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [save, setSave] = useState({ status: "idle", error: null });

  const hydrateFromResponse = useCallback(
    (data, themeSetter) => {
      const normalized = {
        ...toDraft({
          ...(data?.settings ?? {}),
          restaurant: data?.restaurant ?? {},
        }),
        updatedAt: data?.settings?.updatedAt ?? null,
      };
      setSettings(normalized);
      if (data?.restaurant && user) {
        applyUser({ ...user, restaurant: data.restaurant });
      }
      if (data?.platformChannels) setPlatformChannels(data.platformChannels);
      if (data?.whatsappTemplate) setWhatsappTemplate(data.whatsappTemplate);
      applyAppearance(normalized.appearance, themeSetter);
      window.dispatchEvent(
        new CustomEvent("admin:notifications-updated", {
          detail: {
            notifications: normalized.notifications,
            platformChannels: data?.platformChannels ?? null,
          },
        }),
      );
      return normalized;
    },
    [],
  );

  const load = useCallback(async () => {
    setStatus("loading");
    setError("");
    try {
      const data = await apiClient.get("/api/v1/admin/settings");
      hydrateFromResponse(data);
      setStatus("ready");
    } catch (err) {
      setError(err?.message || "Couldn't load settings.");
      setStatus("error");
    }
  }, [hydrateFromResponse]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch settings on mount
    load();
  }, [load]);

  const saveSettings = useCallback(
    async (patch) => {
      setSave({ status: "saving", error: null });
      try {
        const data = await apiClient.patch("/api/v1/admin/settings", patch);
        hydrateFromResponse(data, patch.appearance?.theme ? setTheme : undefined);
        setSave({ status: "saved", error: null });
      } catch (err) {
        setSave({
          status: "error",
          error: err?.message || "Couldn't save settings.",
        });
      }
    },
    [hydrateFromResponse, setTheme],
  );

  const resetDefaults = useCallback(async () => {
    setSave({ status: "saving", error: null });
    try {
      const data = await apiClient.post("/api/v1/admin/settings/reset");
      hydrateFromResponse(data, setTheme);
      setSave({ status: "saved", error: null });
    } catch (err) {
      setSave({
        status: "error",
        error: err?.message || "Couldn't reset settings.",
      });
    }
  }, [hydrateFromResponse, setTheme]);

  return {
    settings,
    platformChannels,
    whatsappTemplate,
    status,
    error,
    save,
    reload: load,
    saveSettings,
    resetDefaults,
  };
}
