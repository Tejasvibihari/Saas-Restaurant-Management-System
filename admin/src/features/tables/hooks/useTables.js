import { useCallback, useEffect, useState } from "react";
import apiClient from "../../../lib/apiClient";
import { setQrCredit } from "../print/qrCredit";

export default function useTables() {
  const [branches, setBranches] = useState([]);
  const [branch, setBranch] = useState(null);
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [tables, setTables] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (branchIdOverride) => {
    setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
    setError("");
    try {
      const targetId = branchIdOverride ?? selectedBranchId;
      const qs = targetId ? `?branchId=${encodeURIComponent(targetId)}` : "";
      const data = await apiClient.get(`/api/v1/admin/tables${qs}`);
      setBranches(Array.isArray(data?.branches) ? data.branches : []);
      setBranch(data?.branch ?? null);
      if (data?.branch?._id && !targetId) {
        setSelectedBranchId(data.branch._id);
      }
      setTables(Array.isArray(data?.tables) ? data.tables : []);
      setQrCredit(data?.qrCredit);
      setStatus("ready");
    } catch (err) {
      setError(err?.message || "Couldn't load tables.");
      setStatus("error");
    }
  }, [selectedBranchId]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch tables on mount
    load();
  }, [load]);

  const selectBranch = useCallback(
    (branchId) => {
      setSelectedBranchId(branchId);
      load(branchId);
    },
    [load],
  );

  const createTable = useCallback(
    async (payload) => {
      const data = await apiClient.post("/api/v1/admin/tables", {
        ...payload,
        branchId: branch?._id,
      });
      setTables((prev) => [...prev, data.table]);
      return data.table;
    },
    [branch?._id],
  );

  const bulkCreateTables = useCallback(
    async (payload) => {
      const data = await apiClient.post("/api/v1/admin/tables/bulk-create", {
        ...payload,
        branchId: branch?._id,
      });
      if (Array.isArray(data?.tables)) {
        setTables((prev) => [...prev, ...data.tables]);
      }
      return data?.tables ?? [];
    },
    [branch?._id],
  );

  const updateTable = useCallback(async (tableId, payload) => {
    setBusyId(tableId);
    try {
      const data = await apiClient.patch(`/api/v1/admin/tables/${tableId}`, payload);
      setTables((prev) => prev.map((t) => (t.id === tableId ? data.table : t)));
      return data.table;
    } finally {
      setBusyId(null);
    }
  }, []);

  const deleteTable = useCallback(async (tableId) => {
    setBusyId(tableId);
    try {
      await apiClient.delete(`/api/v1/admin/tables/${tableId}`);
      setTables((prev) => prev.filter((t) => t.id !== tableId));
    } finally {
      setBusyId(null);
    }
  }, []);

  const bulkDeleteTables = useCallback(async (tableIds) => {
    await apiClient.post("/api/v1/admin/tables/bulk-delete", { tableIds });
    const idSet = new Set(tableIds);
    setTables((prev) => prev.filter((t) => !idSet.has(t.id)));
  }, []);

  const updateGeofence = useCallback(
    async (payload) => {
      if (!branch?._id) return null;
      const data = await apiClient.patch(
        `/api/v1/admin/tables/branches/${branch._id}/geofence`,
        payload,
      );
      if (data?.branch) setBranch(data.branch);
      return data?.branch;
    },
    [branch?._id],
  );

  const updateTheme = useCallback(
    async (payload) => {
      if (!branch?._id) return null;
      const data = await apiClient.patch(
        `/api/v1/admin/tables/branches/${branch._id}/theme`,
        payload,
      );
      if (data?.branch) {
        setBranch(data.branch);
        setBranches((prev) =>
          prev.map((b) =>
            String(b._id) === String(data.branch._id) ? data.branch : b,
          ),
        );
      }
      return data?.branch;
    },
    [branch?._id],
  );

  const updateSplash = useCallback(
    async (payload) => {
      if (!branch?._id) return null;
      const data = await apiClient.patch(
        `/api/v1/admin/tables/branches/${branch._id}/splash`,
        payload,
      );
      if (data?.branch) {
        setBranch(data.branch);
        setBranches((prev) =>
          prev.map((b) =>
            String(b._id) === String(data.branch._id) ? data.branch : b,
          ),
        );
      }
      return data?.branch;
    },
    [branch?._id],
  );

  const updateOrderSettings = useCallback(
    async (payload) => {
      if (!branch?._id) return null;
      const data = await apiClient.patch(
        `/api/v1/admin/tables/branches/${branch._id}/order-settings`,
        payload,
      );
      if (data?.branch) {
        setBranch(data.branch);
        setBranches((prev) =>
          prev.map((b) =>
            String(b._id) === String(data.branch._id) ? data.branch : b,
          ),
        );
      }
      return data?.branch;
    },
    [branch?._id],
  );

  const updateQrDesign = useCallback(
    async (design) => {
      if (!branch?._id) return null;
      const data = await apiClient.patch(
        `/api/v1/admin/tables/branches/${branch._id}/qr-design`,
        { design },
      );
      if (data?.branch) {
        setBranch(data.branch);
        setBranches((prev) =>
          prev.map((b) =>
            String(b._id) === String(data.branch._id) ? data.branch : b,
          ),
        );
      }
      return data?.branch?.qrPrintDesign ?? null;
    },
    [branch?._id],
  );

  const generateThemeAi = useCallback(async (payload) => {
    return apiClient.post("/api/v1/admin/tables/theme/generate-ai", payload);
  }, []);

  return {
    branches,
    branch,
    tables,
    status,
    error,
    busyId,
    reload: () => load(),
    selectBranch,
    createTable,
    bulkCreateTables,
    updateTable,
    deleteTable,
    bulkDeleteTables,
    updateGeofence,
    updateTheme,
    updateSplash,
    updateOrderSettings,
    updateQrDesign,
    generateThemeAi,
  };
}
