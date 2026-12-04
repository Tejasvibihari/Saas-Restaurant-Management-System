import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "../../../lib/apiClient";
import { applyBranchTheme, DEFAULT_THEME } from "../../../theme/branchTheme";

export default function useBranchMenu() {
  const qrParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      branchId: params.get("branch")?.trim() || "",
      token: params.get("token")?.trim() || "",
      orderType: params.get("type")?.trim() || "",
      tableNumber: params.get("table")?.trim() || "",
    };
  }, []);

  const [status, setStatus] = useState(
    qrParams.branchId || qrParams.token ? "loading" : "missing",
  );
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  const loadBranch = useCallback(async () => {
    if (!qrParams.branchId && !qrParams.token) {
      applyBranchTheme(DEFAULT_THEME);
      setStatus("missing");
      return;
    }

    setStatus("loading");
    setError("");
    try {
      const qs = new URLSearchParams();
      if (qrParams.branchId) qs.set("branchId", qrParams.branchId);
      if (qrParams.token) qs.set("token", qrParams.token);

      const res = await apiClient.get(`/api/v1/public/menu/branch?${qs.toString()}`);
      setData(res);
      applyBranchTheme(res?.branch?.customerTheme);
      setStatus("ready");
    } catch (err) {
      applyBranchTheme(DEFAULT_THEME);
      setError(err?.message || "Could not load branch details.");
      setStatus("error");
    }
  }, [qrParams.branchId, qrParams.token]);

  useEffect(() => {
    loadBranch();
  }, [loadBranch]);

  return {
    qrParams,
    status,
    error,
    restaurant: data?.restaurant ?? null,
    branch: data?.branch ?? null,
    table: data?.table ?? null,
    reload: loadBranch,
  };
}
