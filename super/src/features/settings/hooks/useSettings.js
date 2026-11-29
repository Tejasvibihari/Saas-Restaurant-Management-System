import { useCallback, useEffect, useRef, useState } from "react";
import axiosClient, { isAxiosError } from "../../../lib/axiosClient";

const ENDPOINT = "/api/v1/super-admin/settings";
const SAVED_FLASH_MS = 3000;

function messageOf(error, fallback) {
  if (!isAxiosError(error)) return error?.message || fallback;
  if (!error.response) {
    return "Unable to reach the server. Check your connection and try again.";
  }
  const apiMessage = error.response.data?.message;
  if (typeof apiMessage === "string") return apiMessage;
  if (error.response.status === 401 || error.response.status === 403) {
    return "Your session has expired or you don't have access. Please sign in again.";
  }
  return fallback;
}

/**
 * Talks to the platform-settings API.
 *
 *   GET   /super-admin/settings  -> { settings }   (404 when never created)
 *   POST  /super-admin/settings  -> { settings }   (creates the defaults)
 *   PATCH /super-admin/settings  -> { settings }   (partial update)
 *
 * status: "loading" | "ready" | "missing" | "error"
 * save.status: "idle" | "saving" | "saved" | "error"
 */
export default function useSettings() {
  const [settings, setSettings] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [save, setSave] = useState({ status: "idle", error: "" });
  const flashTimer = useRef(0);
  const controller = useRef(null);

  const fetchSettings = useCallback(async () => {
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;

    try {
      const { data } = await axiosClient.get(ENDPOINT, { signal: ctrl.signal });
      setSettings(data.settings);
      setStatus("ready");
    } catch (err) {
      if (ctrl.signal.aborted) return;
      if (isAxiosError(err) && err.response?.status === 404) {
        setStatus("missing");
        return;
      }
      setError(messageOf(err, "Could not load the platform settings."));
      setStatus("error");
    }
  }, []);

  // Retry / refresh: show the skeleton again, then fetch.
  const load = useCallback(async () => {
    setStatus("loading");
    setError("");
    await fetchSettings();
  }, [fetchSettings]);

  // First load (status already starts as "loading").
  // oxlint-disable-next-line react/set-state-in-effect -- state is set after the request resolves
  useEffect(() => {
    fetchSettings();
    return () => {
      controller.current?.abort();
      clearTimeout(flashTimer.current);
    };
  }, [fetchSettings]);

  /** First-time setup: creates the document with every default value. */
  const createDefaults = useCallback(async () => {
    setError("");
    try {
      const { data } = await axiosClient.post(ENDPOINT, {});
      setSettings(data.settings);
      setStatus("ready");
    } catch (err) {
      // 409 = someone else created it a moment ago: just load it.
      if (isAxiosError(err) && err.response?.status === 409) {
        await load();
        return;
      }
      setError(messageOf(err, "Could not create the platform settings."));
      setStatus("error");
    }
  }, [load]);

  /** Sends a partial update. Resolves true on success. */
  const saveSettings = useCallback(async (patch) => {
    clearTimeout(flashTimer.current);
    setSave({ status: "saving", error: "" });
    try {
      const { data } = await axiosClient.patch(ENDPOINT, patch);
      setSettings(data.settings);
      setSave({ status: "saved", error: "" });
      flashTimer.current = setTimeout(
        () => setSave({ status: "idle", error: "" }),
        SAVED_FLASH_MS,
      );
      return true;
    } catch (err) {
      setSave({
        status: "error",
        error: messageOf(err, "Could not save your changes. Please try again."),
      });
      return false;
    }
  }, []);

  return { settings, status, error, save, saveSettings, reload: load, createDefaults };
}
