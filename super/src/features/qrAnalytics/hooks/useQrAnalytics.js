import { useCallback, useEffect, useRef, useState } from "react";
import apiMessage from "../../../lib/apiMessage";
import axiosClient from "../../../lib/axiosClient";

/** Loads QR menu analytics for the platform, or for one restaurant. */
export default function useQrAnalytics(days, restaurantId) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    // A slow reply for an earlier filter must not replace the current one.
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError("");
    try {
      const { data: analytics } = await axiosClient.get("/api/v1/super-admin/qr-analytics", {
        params: { days, ...(restaurantId ? { restaurantId } : {}) },
      });
      if (requestId === latestRequest.current) setData(analytics);
    } catch (err) {
      if (requestId === latestRequest.current) {
        setData(null);
        setError(apiMessage(err, "Couldn't load QR analytics."));
      }
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [days, restaurantId]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch when a filter changes
    load();
  }, [load]);

  return { data, loading, error, reload: load };
}
