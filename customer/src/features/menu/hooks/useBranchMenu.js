import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "../../../lib/apiClient";
import {
  applyBranchTheme,
  applyCustomerFavicon,
  DEFAULT_THEME,
} from "../../../theme/branchTheme";

function getOrCreateSessionId(token) {
  if (!token) return "";
  const key = `rms_qr_session_${token}`;
  let existing = localStorage.getItem(key);
  if (!existing) {
    existing = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(key, existing);
  }
  return existing;
}

function getCustomerGps() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Location is not supported by your browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        if (err?.code === 1) {
          reject(
            new Error(
              "Please allow location access to verify you are at the restaurant table.",
            ),
          );
        } else {
          reject(
            new Error(
              err?.message || "Unable to read your location. Please enable GPS and try again.",
            ),
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  });
}

export function rotateSessionId(token) {
  if (!token) return "";
  const key = `rms_qr_session_${token}`;
  const next = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  localStorage.setItem(key, next);
  return next;
}

export default function useBranchMenu() {
  const qrParams = useMemo(() => {
    const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
    const params = new URLSearchParams(window.location.search);
    return {
      pathname,
      branchId: params.get("branch")?.trim() || "",
      token: params.get("token")?.trim() || "",
      orderType: params.get("type")?.trim() || "",
      tableNumber: params.get("table")?.trim() || "",
    };
  }, []);

  const isAllowedPath = qrParams.pathname === "/menu";
  const hasToken = Boolean(qrParams.token);

  const [sessionId, setSessionId] = useState(() =>
    getOrCreateSessionId(qrParams.token),
  );
  const [status, setStatus] = useState(
    isAllowedPath && hasToken ? "loading" : "missing",
  );
  const [error, setError] = useState("");
  const [data, setData] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null);
  const [locationState, setLocationState] = useState({
    status: "idle", // idle | requesting | granted | denied | error
    coords: null,
    error: "",
  });

  const requestLocation = useCallback(async () => {
    setLocationState((prev) => ({ ...prev, status: "requesting", error: "" }));
    try {
      const coords = await getCustomerGps();
      setLocationState({ status: "granted", coords, error: "" });
      return coords;
    } catch (err) {
      const msg = err?.message || "Unable to read your location.";
      setLocationState({ status: "denied", coords: null, error: msg });
      throw err;
    }
  }, []);

  const loadActiveOrder = useCallback(
    async (sid = sessionId) => {
      if (!hasToken || !sid) return null;
      try {
        const qs = new URLSearchParams({
          token: qrParams.token,
          sessionId: sid,
          ...(qrParams.branchId ? { branchId: qrParams.branchId } : {}),
        });
        const res = await apiClient.get(`/api/v1/public/orders/active?${qs.toString()}`);
        setActiveOrder(res?.order ?? null);
        return res?.order ?? null;
      } catch {
        return null;
      }
    },
    [hasToken, qrParams.branchId, qrParams.token, sessionId],
  );

  const loadBranch = useCallback(async () => {
    if (!isAllowedPath || !hasToken) {
      applyBranchTheme(DEFAULT_THEME);
      setStatus("missing");
      return;
    }

    setStatus("loading");
    setError("");
    try {
      const qs = new URLSearchParams();
      if (qrParams.branchId) qs.set("branchId", qrParams.branchId);
      qs.set("token", qrParams.token);

      const res = await apiClient.get(`/api/v1/public/menu/branch?${qs.toString()}`);
      setData(res);
      applyBranchTheme(res?.branch?.customerTheme);
      applyCustomerFavicon(res?.restaurant?.faviconUrl || res?.restaurant?.logoUrl);
      await loadActiveOrder(sessionId);
      setStatus("ready");
    } catch (err) {
      applyBranchTheme(DEFAULT_THEME);
      setError(err?.message || "Invalid or expired QR code.");
      setStatus("invalid");
    }
  }, [isAllowedPath, hasToken, qrParams.branchId, qrParams.token, loadActiveOrder, sessionId]);

  useEffect(() => {
    loadBranch();
  }, [loadBranch]);

  // Poll active order status every 10s while an order session is open
  useEffect(() => {
    if (!activeOrder || activeOrder.sessionClosed) return undefined;
    const id = setInterval(() => {
      loadActiveOrder();
    }, 10000);
    return () => clearInterval(id);
  }, [activeOrder, loadActiveOrder]);

  const requiresLocation =
    data?.table?.orderType === "dine_in" ||
    qrParams.orderType === "dine_in" ||
    Boolean(data?.branch?.geofenceEnabled);

  const placeOrder = useCallback(
    async ({ items, customerName, customerPhone, customerNote, couponCode }) => {
      let coords = {};
      if (requiresLocation) {
        coords = locationState.coords ?? (await requestLocation());
      }
      const res = await apiClient.post("/api/v1/public/orders", {
        token: qrParams.token,
        branchId: qrParams.branchId,
        sessionId,
        customerName,
        customerPhone,
        customerNote,
        items,
        ...(couponCode ? { couponCode } : {}),
        ...coords,
      });
      if (res?.order) setActiveOrder(res.order);
      return res;
    },
    [
      locationState.coords,
      qrParams.branchId,
      qrParams.token,
      requestLocation,
      requiresLocation,
      sessionId,
    ],
  );

  const submitPayment = useCallback(
    async (orderId, payload) => {
      const res = await apiClient.post(`/api/v1/public/orders/${orderId}/submit-payment`, {
        token: qrParams.token,
        branchId: qrParams.branchId,
        sessionId,
        ...payload,
      });
      if (res?.order) setActiveOrder(res.order);
      return res?.order;
    },
    [qrParams.branchId, qrParams.token, sessionId],
  );

  const cancelOrder = useCallback(
    async (orderId) => {
      const res = await apiClient.post(`/api/v1/public/orders/${orderId}/cancel`, {
        token: qrParams.token,
        branchId: qrParams.branchId,
        sessionId,
      });
      if (res?.order) setActiveOrder(null);
      return res?.order;
    },
    [qrParams.branchId, qrParams.token, sessionId],
  );

  const startNewSession = useCallback(() => {
    const next = rotateSessionId(qrParams.token);
    setSessionId(next);
    setActiveOrder(null);
  }, [qrParams.token]);

  return {
    qrParams,
    sessionId,
    status,
    error,
    restaurant: data?.restaurant ?? null,
    platformFeatures: data?.platformFeatures ?? { deliveryEnabled: false },
    branch: data?.branch ?? null,
    table: data?.table ?? null,
    categories: data?.categories ?? [],
    items: data?.items ?? [],
    activeOrder,
    requiresLocation,
    locationState,
    requestLocation,
    reload: loadBranch,
    refreshOrder: loadActiveOrder,
    placeOrder,
    submitPayment,
    cancelOrder,
    startNewSession,
  };
}
