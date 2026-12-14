import { useCallback, useEffect, useState } from "react";
import apiClient from "../../../lib/apiClient";

export default function useStaff() {
  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [staff, setStaff] = useState([]);
  const [metadata, setMetadata] = useState({
    roles: ["kitchen", "waiter", "cashier", "host", "other"],
    deliveryEnabled: false,
    permissions: [],
    roleDefaults: {},
  });
  const [status, setStatus] = useState("loading");
  const [staffLoading, setStaffLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  // A PIN the server generated ({ name, phone, pin }). Shown to the owner once, then cleared.
  const [issuedPin, setIssuedPin] = useState(null);
  const noteIssuedPin = (data, person) => {
    if (data?.generatedPin) {
      setIssuedPin({ name: person?.name ?? "", phone: person?.phone ?? "", pin: data.generatedPin });
    }
  };

  const loadStaffForBranch = useCallback(async (branchId) => {
    if (!branchId) {
      setStaff([]);
      return;
    }
    setStaffLoading(true);
    try {
      const data = await apiClient.get(
        `/api/v1/admin/staff/branches/${branchId}/staff`,
      );
      setStaff(Array.isArray(data?.staff) ? data.staff : []);
    } finally {
      setStaffLoading(false);
    }
  }, []);

  const loadAll = useCallback(
    async (branchIdOverride) => {
      setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
      setError("");
      try {
        const data = await apiClient.get("/api/v1/admin/staff/branches");
        const list = Array.isArray(data?.branches) ? data.branches : [];
        setBranches(list);
        if (data?.metadata) setMetadata(data.metadata);

        const targetId =
          branchIdOverride ||
          (list.some((b) => String(b._id) === String(selectedBranchId))
            ? selectedBranchId
            : list[0]?._id || "");

        setSelectedBranchId(targetId);
        if (targetId) {
          await loadStaffForBranch(targetId);
        } else {
          setStaff([]);
        }
        setStatus("ready");
      } catch (err) {
        setError(err?.message || "Couldn't load branches and staff.");
        setStatus("error");
      }
    },
    [selectedBranchId, loadStaffForBranch],
  );

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- hydrate branches and staff on mount
    loadAll();
  }, [loadAll]);

  const selectBranch = useCallback(
    async (branchId) => {
      setSelectedBranchId(branchId);
      await loadStaffForBranch(branchId);
    },
    [loadStaffForBranch],
  );

  const createBranch = useCallback(
    async (payload) => {
      const data = await apiClient.post("/api/v1/admin/staff/branches", payload);
      noteIssuedPin(data, payload?.manager);
      if (data?.branch) {
        setBranches((prev) => [...prev, data.branch]);
        setSelectedBranchId(data.branch._id);
        setStaff([]);
      }
      return data?.branch;
    },
    [],
  );

  const updateBranchDetails = useCallback(async (branchId, payload) => {
    const data = await apiClient.patch(
      `/api/v1/admin/staff/branches/${branchId}`,
      payload,
    );
    if (data?.branch) {
      setBranches((prev) =>
        prev.map((b) => (String(b._id) === String(branchId) ? data.branch : b)),
      );
    }
    return data?.branch;
  }, []);

  const updateBranchManager = useCallback(async (branchId, payload) => {
    const data = await apiClient.patch(
      `/api/v1/admin/staff/branches/${branchId}/manager`,
      payload,
    );
    noteIssuedPin(data, payload?.manager);
    if (data?.branch) {
      setBranches((prev) =>
        prev.map((b) => (String(b._id) === String(branchId) ? data.branch : b)),
      );
    }
    return data?.branch;
  }, []);

  const deleteBranch = useCallback(
    async (branchId) => {
      await apiClient.delete(`/api/v1/admin/staff/branches/${branchId}`);
      const remaining = branches.filter((b) => String(b._id) !== String(branchId));
      setBranches(remaining);
      const nextId = remaining[0]?._id ?? "";
      setSelectedBranchId(nextId);
      if (nextId) await loadStaffForBranch(nextId);
      else setStaff([]);
    },
    [branches, loadStaffForBranch],
  );

  const createStaff = useCallback(
    async (payload) => {
      const data = await apiClient.post(
        `/api/v1/admin/staff/branches/${selectedBranchId}/staff`,
        payload,
      );
      noteIssuedPin(data, data?.staff ?? payload);
      if (data?.staff) {
        setStaff((prev) => [data.staff, ...prev]);
        setBranches((prev) =>
          prev.map((b) =>
            String(b._id) === String(selectedBranchId)
              ? { ...b, staffCount: (b.staffCount ?? 0) + 1 }
              : b,
          ),
        );
      }
      return data?.staff;
    },
    [selectedBranchId],
  );

  const updateStaff = useCallback(async (staffId, payload) => {
    setBusyId(staffId);
    try {
      const data = await apiClient.patch(`/api/v1/admin/staff/${staffId}`, payload);
      if (data?.staff) {
        setStaff((prev) => prev.map((s) => (s.id === staffId ? data.staff : s)));
      }
      return data?.staff;
    } finally {
      setBusyId(null);
    }
  }, []);

  const deleteStaff = useCallback(
    async (staffId) => {
      setBusyId(staffId);
      try {
        await apiClient.delete(`/api/v1/admin/staff/${staffId}`);
        setStaff((prev) => prev.filter((s) => s.id !== staffId));
        setBranches((prev) =>
          prev.map((b) =>
            String(b._id) === String(selectedBranchId)
              ? { ...b, staffCount: Math.max(0, (b.staffCount ?? 1) - 1) }
              : b,
          ),
        );
      } finally {
        setBusyId(null);
      }
    },
    [selectedBranchId],
  );

  const bulkDeleteStaff = useCallback(
    async (staffIds) => {
      await apiClient.post("/api/v1/admin/staff/bulk-delete", { staffIds });
      const idSet = new Set(staffIds);
      setStaff((prev) => prev.filter((s) => !idSet.has(s.id)));
      setBranches((prev) =>
        prev.map((b) =>
          String(b._id) === String(selectedBranchId)
            ? {
                ...b,
                staffCount: Math.max(0, (b.staffCount ?? 0) - staffIds.length),
              }
            : b,
        ),
      );
    },
    [selectedBranchId],
  );

  const resetStaffPin = useCallback(async (member) => {
    setBusyId(member.id);
    try {
      const data = await apiClient.post(`/api/v1/admin/staff/${member.id}/reset-pin`, {});
      noteIssuedPin(data, member);
    } finally {
      setBusyId(null);
    }
  }, []);

  const resetManagerPin = useCallback(async (branch) => {
    const data = await apiClient.post(
      `/api/v1/admin/staff/branches/${branch._id}/manager/reset-pin`,
      {},
    );
    noteIssuedPin(data, data?.manager ?? branch.manager);
  }, []);

  const activeBranch =
    branches.find((b) => String(b._id) === String(selectedBranchId)) ?? null;

  return {
    branches,
    activeBranch,
    selectedBranchId,
    staff,
    metadata,
    status,
    staffLoading,
    error,
    busyId,
    reload: () => loadAll(),
    selectBranch,
    createBranch,
    updateBranchDetails,
    updateBranchManager,
    deleteBranch,
    createStaff,
    updateStaff,
    deleteStaff,
    bulkDeleteStaff,
    resetStaffPin,
    resetManagerPin,
    issuedPin,
    clearIssuedPin: () => setIssuedPin(null),
  };
}
