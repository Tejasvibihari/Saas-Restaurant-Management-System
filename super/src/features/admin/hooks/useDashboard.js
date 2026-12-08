import { useCallback, useEffect, useState } from "react";
import apiMessage from "../../../lib/apiMessage";
import axiosClient from "../../../lib/axiosClient";

/** Loads the platform overview for the selected range (7 / 30 / 90 days). */
export default function useDashboard(initialDays = 30) {
  const [days, setDays] = useState(initialDays);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const { data: overview } = await axiosClient.get("/api/v1/super-admin/dashboard", {
        params: { days },
      });
      setData(overview);
      setStatus("ready");
    } catch (err) {
      setError(apiMessage(err, "Couldn't load the dashboard."));
      setStatus((prev) => (prev === "ready" ? "ready" : "error"));
    } finally {
      setRefreshing(false);
    }
  }, [days]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch when the range changes
    load();
  }, [load]);

  return { days, setDays, data, status, refreshing, error, reload: load };
}
