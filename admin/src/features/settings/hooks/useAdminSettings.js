import { useCallback, useEffect, useState } from "react";
import useTheme from "../../../hooks/useTheme";
import { setWaveConfig } from "../../../lib/gradientBurst";
import { readStorage, writeStorage } from "../../../lib/storage";
import { DEFAULTS, toDraft } from "./settingsModel";

const STORAGE_KEY = "admin_settings_v1";

function loadStoredSettings() {
  const raw = readStorage(STORAGE_KEY, null);
  if (!raw) return { ...structuredClone(DEFAULTS), updatedAt: null };
  try {
    const parsed = JSON.parse(raw);
    return { ...toDraft(parsed), updatedAt: parsed.updatedAt ?? null };
  } catch {
    return { ...structuredClone(DEFAULTS), updatedAt: null };
  }
}

function applyAppearanceToDocument(appearance) {
  if (!appearance) return;
  const root = document.documentElement;
  if (appearance.primaryColor) {
    root.style.setProperty("--color-accent", appearance.primaryColor);
  }
  setWaveConfig({
    waveEnabled: appearance.waveEnabled,
    waveOpacity: appearance.waveOpacity,
    waveMode: appearance.waveMode,
    waveColor: appearance.waveColor,
    waveGradient: appearance.waveGradient,
  });
}

/**
 * Manages AdminSetting state (backed by localStorage until API auth is wired)
 * and applies appearance tokens (primaryColor, wave config, theme) live.
 */
export default function useAdminSettings() {
  const { setTheme } = useTheme();
  const [settings, setSettings] = useState(loadStoredSettings);
  const [save, setSave] = useState({ status: "idle", error: null });

  useEffect(() => {
    applyAppearanceToDocument(settings.appearance);
  }, [settings.appearance]);

  const saveSettings = useCallback(
    async (patch) => {
      setSave({ status: "saving", error: null });
      try {
        const next = {
          ...toDraft({
            ...settings,
            ...patch,
            appearance: { ...settings.appearance, ...patch.appearance },
            general: { ...settings.general, ...patch.general },
            notifications: {
              ...settings.notifications,
              ...patch.notifications,
              events: {
                ...settings.notifications?.events,
                ...patch.notifications?.events,
              },
            },
            operations: { ...settings.operations, ...patch.operations },
            security: { ...settings.security, ...patch.security },
            billing: { ...settings.billing, ...patch.billing },
          }),
          updatedAt: new Date().toISOString(),
        };

        writeStorage(STORAGE_KEY, JSON.stringify(next));
        setSettings(next);

        if (patch.appearance?.theme && patch.appearance.theme !== "system") {
          setTheme(patch.appearance.theme);
        }

        setSave({ status: "saved", error: null });
      } catch (err) {
        setSave({ status: "error", error: err?.message || "Couldn't save settings." });
      }
    },
    [settings, setTheme],
  );

  const resetDefaults = useCallback(() => {
    const next = { ...structuredClone(DEFAULTS), updatedAt: new Date().toISOString() };
    writeStorage(STORAGE_KEY, JSON.stringify(next));
    setSettings(next);
    setSave({ status: "saved", error: null });
  }, []);

  return {
    settings,
    save,
    saveSettings,
    resetDefaults,
  };
}
