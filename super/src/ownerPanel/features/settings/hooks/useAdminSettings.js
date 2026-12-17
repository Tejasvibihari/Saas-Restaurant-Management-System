import { useCallback, useEffect, useState } from "react";
import apiClient from "../../../lib/apiClient";
import { toDraft } from "./settingsModel";

/**
 * Loads and updates the restaurant owner's AdminSetting through the act-as
 * bridge. Unlike the owner's own version, it never applies the owner's theme,
 * accent color or favicon to the super panel.
 *
 * @param {(restaurant: object) => void} [onRestaurantChange] called after a save
 */
export default function useAdminSettings(onRestaurantChange) {
  const [settings, setSettings] = useState(null);
  const [platformChannels, setPlatformChannels] = useState(null);
  const [whatsappTemplate, setWhatsappTemplate] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [save, setSave] = useState({ status: "idle", error: null });

  const hydrateFromResponse = useCallback(
    (data) => {
      const normalized = {
        ...toDraft({
          ...(data?.settings ?? {}),
          restaurant: data?.restaurant ?? {},
        }),
        updatedAt: data?.settings?.updatedAt ?? null,
      };
      setSettings(normalized);
      if (data?.platformChannels) setPlatformChannels(data.platformChannels);
      if (data?.whatsappTemplate) setWhatsappTemplate(data.whatsappTemplate);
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
        hydrateFromResponse(data);
        if (patch.restaurant && data?.restaurant) onRestaurantChange?.(data.restaurant);
        setSave({ status: "saved", error: null });
      } catch (err) {
        setSave({
          status: "error",
          error: err?.message || "Couldn't save settings.",
        });
      }
    },
    [hydrateFromResponse, onRestaurantChange],
  );

  const resetDefaults = useCallback(async () => {
    setSave({ status: "saving", error: null });
    try {
      const data = await apiClient.post("/api/v1/admin/settings/reset");
      hydrateFromResponse(data);
      setSave({ status: "saved", error: null });
    } catch (err) {
      setSave({
        status: "error",
        error: err?.message || "Couldn't reset settings.",
      });
      throw err; // shown in the confirm dialog
    }
  }, [hydrateFromResponse]);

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
