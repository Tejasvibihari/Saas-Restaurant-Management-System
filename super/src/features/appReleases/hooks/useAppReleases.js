import { useCallback, useEffect, useRef, useState } from "react";
import axiosClient from "../../../lib/axiosClient";
import apiMessage from "../../../lib/apiMessage";

export const ENDPOINT = "/api/v1/super-admin/app-releases";

/** Newest version first, grouped by app then platform. */
function sorted(list) {
  return [...list].sort(
    (a, b) =>
      a.app.localeCompare(b.app) ||
      a.platform.localeCompare(b.platform) ||
      b.versionSort - a.versionSort,
  );
}

/**
 * Talks to the app releases API.
 *
 *   GET    /super-admin/app-releases       -> { count, releases }
 *   POST   /super-admin/app-releases       -> { release }
 *   PATCH  /super-admin/app-releases/:id   -> { release }
 *   DELETE /super-admin/app-releases/:id   -> { message }
 *
 * create / update / remove throw an Error whose message is safe to show.
 */
export default function useAppReleases() {
  const [releases, setReleases] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const controller = useRef(null);

  const fetchAll = useCallback(async () => {
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;

    try {
      const { data } = await axiosClient.get(ENDPOINT, { signal: ctrl.signal });
      setReleases(sorted(data.releases ?? []));
      setStatus("ready");
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setError(apiMessage(err, "Could not load the app releases."));
      setStatus("error");
    }
  }, []);

  const reload = useCallback(async () => {
    setStatus("loading");
    setError("");
    await fetchAll();
  }, [fetchAll]);

  // oxlint-disable-next-line react/set-state-in-effect -- state is set after the request resolves
  useEffect(() => {
    fetchAll();
    return () => controller.current?.abort();
  }, [fetchAll]);

  const create = useCallback(async (payload) => {
    try {
      const { data } = await axiosClient.post(ENDPOINT, payload);
      setReleases((list) => sorted([...list, data.release]));
      return data.release;
    } catch (err) {
      throw new Error(apiMessage(err, "Could not publish the release."));
    }
  }, []);

  const update = useCallback(async (id, payload) => {
    try {
      const { data } = await axiosClient.patch(`${ENDPOINT}/${id}`, payload);
      setReleases((list) => sorted(list.map((r) => (r._id === id ? data.release : r))));
      return data.release;
    } catch (err) {
      throw new Error(apiMessage(err, "Could not save the release."));
    }
  }, []);

  const remove = useCallback(async (id) => {
    try {
      await axiosClient.delete(`${ENDPOINT}/${id}`);
      setReleases((list) => list.filter((r) => r._id !== id));
    } catch (err) {
      throw new Error(apiMessage(err, "Could not delete the release."));
    }
  }, []);

  return { releases, status, error, reload, create, update, remove };
}
