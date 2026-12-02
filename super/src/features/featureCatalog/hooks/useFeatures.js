import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axiosClient from "../../../lib/axiosClient";
import apiMessage from "../../../lib/apiMessage";
import { compareFeatures, ENDPOINT } from "../constants";

const sorted = (list) => [...list].sort(compareFeatures);

/**
 * Talks to the features API.
 *
 *   GET    /super-admin/features       -> { count, features }
 *   POST   /super-admin/features       -> { feature }
 *   PATCH  /super-admin/features/:id   -> { feature }
 *   DELETE /super-admin/features/:id   -> { message }
 *
 * status: "loading" | "ready" | "error"
 *
 * create / update / remove resolve on success and THROW an Error whose
 * message is safe to show (the API's own message when it sent one), so a
 * form or <ConfirmDialog /> can display it as is.
 */
export default function useFeatures() {
  const [features, setFeatures] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const controller = useRef(null);

  const fetchAll = useCallback(async () => {
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;

    try {
      const { data } = await axiosClient.get(ENDPOINT, { signal: ctrl.signal });
      setFeatures(sorted(data.features ?? []));
      setStatus("ready");
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setError(apiMessage(err, "Could not load the features."));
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
      setFeatures((list) => sorted([...list, data.feature]));
      return data.feature;
    } catch (err) {
      throw new Error(apiMessage(err, "Could not create the feature."));
    }
  }, []);

  const update = useCallback(async (id, payload) => {
    try {
      const { data } = await axiosClient.patch(`${ENDPOINT}/${id}`, payload);
      setFeatures((list) => sorted(list.map((f) => (f._id === id ? data.feature : f))));
      return data.feature;
    } catch (err) {
      throw new Error(apiMessage(err, "Could not save the feature."));
    }
  }, []);

  const remove = useCallback(async (id) => {
    try {
      await axiosClient.delete(`${ENDPOINT}/${id}`);
      setFeatures((list) => list.filter((f) => f._id !== id));
    } catch (err) {
      throw new Error(apiMessage(err, "Could not delete the feature."));
    }
  }, []);

  const byKey = useMemo(() => new Map(features.map((f) => [f.key, f])), [features]);

  return { features, byKey, status, error, reload, create, update, remove };
}
