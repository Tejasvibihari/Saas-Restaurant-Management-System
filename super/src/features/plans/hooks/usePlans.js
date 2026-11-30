import { useCallback, useEffect, useRef, useState } from "react";
import apiMessage from "../../../lib/apiMessage";
import axiosClient from "../../../lib/axiosClient";
import { comparePlans, ENDPOINT } from "../constants";

const sorted = (list) => [...list].sort(comparePlans);

/**
 * Talks to the plans API:
 *
 *   GET    /api/v1/super-admin/plans       -> { count, plans }
 *   GET    /api/v1/super-admin/plans/:id   -> { plan, entitlements }
 *   POST   /api/v1/super-admin/plans       -> { plan, entitlements }
 *   PATCH  /api/v1/super-admin/plans/:id   -> { plan, entitlements }
 *   DELETE /api/v1/super-admin/plans/:id   -> { message }
 */
export default function usePlans() {
  const [plans, setPlans] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const controller = useRef(null);

  const fetchAll = useCallback(async () => {
    controller.current?.abort();
    const ctrl = new AbortController();
    controller.current = ctrl;

    try {
      const { data } = await axiosClient.get(ENDPOINT, { signal: ctrl.signal });
      setPlans(sorted(data.plans ?? []));
      setStatus("ready");
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setError(apiMessage(err, "Could not load the plans."));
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

  const getById = useCallback(async (id) => {
    try {
      const { data } = await axiosClient.get(`${ENDPOINT}/${id}`);
      return data;
    } catch (err) {
      throw new Error(apiMessage(err, "Could not load plan details."));
    }
  }, []);

  const create = useCallback(async (payload) => {
    try {
      const { data } = await axiosClient.post(ENDPOINT, payload);
      setPlans((list) => sorted([...list, data.plan]));
      return data.plan;
    } catch (err) {
      throw new Error(apiMessage(err, "Could not create the plan."));
    }
  }, []);

  const update = useCallback(async (id, payload) => {
    try {
      const { data } = await axiosClient.patch(`${ENDPOINT}/${id}`, payload);
      setPlans((list) => sorted(list.map((p) => (p._id === id ? data.plan : p))));
      return data.plan;
    } catch (err) {
      throw new Error(apiMessage(err, "Could not save the plan."));
    }
  }, []);

  const remove = useCallback(async (id) => {
    try {
      await axiosClient.delete(`${ENDPOINT}/${id}`);
      setPlans((list) => list.filter((p) => p._id !== id));
    } catch (err) {
      throw new Error(apiMessage(err, "Could not delete the plan."));
    }
  }, []);

  return { plans, status, error, reload, getById, create, update, remove };
}
