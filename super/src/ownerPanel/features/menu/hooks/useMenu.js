import { useCallback, useEffect, useState } from "react";
import apiClient from "../../../lib/apiClient";

export default function useMenu() {
  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchId] = useState("");
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const loadAll = useCallback(async (branchIdOverride = "") => {
    setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
    setError("");
    try {
      const targetBranchId = branchIdOverride || activeBranchId;
      const qs = targetBranchId
        ? `?branchId=${encodeURIComponent(targetBranchId)}`
        : "";
      const [branchRes, catRes, itemRes] = await Promise.all([
        apiClient.get("/api/v1/admin/staff/branches").catch(() => null),
        apiClient.get(`/api/v1/admin/menu/categories${qs}`),
        apiClient.get(`/api/v1/admin/menu/items${qs}`),
      ]);
      if (Array.isArray(branchRes?.branches)) {
        setBranches(branchRes.branches);
      }
      const resolvedBranchId =
        catRes?.branchId || itemRes?.branchId || targetBranchId || "";
      if (resolvedBranchId) {
        setActiveBranchId(resolvedBranchId);
      }
      setCategories(Array.isArray(catRes?.categories) ? catRes.categories : []);
      setItems(Array.isArray(itemRes?.items) ? itemRes.items : []);
      setStatus("ready");
    } catch (err) {
      setError(err?.message || "Couldn't load menu.");
      setStatus("error");
    }
  }, [activeBranchId]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- hydrate menu on mount
    loadAll();
  }, [loadAll]);

  const selectBranch = useCallback(
    async (nextBranchId) => {
      setActiveBranchId(nextBranchId);
      await loadAll(nextBranchId);
    },
    [loadAll],
  );

  const seedDefaultCategories = useCallback(async () => {
    const data = await apiClient.post("/api/v1/admin/menu/categories/seed", {
      branchId: activeBranchId || undefined,
    });
    if (Array.isArray(data?.categories)) {
      setCategories(data.categories);
    }
  }, [activeBranchId]);

  const saveCategory = useCallback(async (payload, editingId = null) => {
    if (editingId) {
      const data = await apiClient.patch(
        `/api/v1/admin/menu/categories/${editingId}`,
        payload,
      );
      setCategories((prev) =>
        prev.map((c) => (c.id === editingId ? data.category : c)),
      );
      return data.category;
    }
    const data = await apiClient.post("/api/v1/admin/menu/categories", {
      ...payload,
      branchId: activeBranchId || undefined,
    });
    setCategories((prev) => [...prev, data.category]);
    return data.category;
  }, [activeBranchId]);

  const deleteCategory = useCallback(async (categoryId) => {
    setBusyId(categoryId);
    try {
      await apiClient.delete(`/api/v1/admin/menu/categories/${categoryId}`);
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
      setItems((prev) =>
        prev.map((it) =>
          it.categoryId === categoryId ? { ...it, categoryId: null } : it,
        ),
      );
    } finally {
      setBusyId(null);
    }
  }, []);

  const saveItem = useCallback(async (payload, editingId = null) => {
    if (editingId) {
      const data = await apiClient.patch(
        `/api/v1/admin/menu/items/${editingId}`,
        payload,
      );
      setItems((prev) =>
        prev.map((it) => (it.id === editingId ? data.item : it)),
      );
      return data.item;
    }
    const data = await apiClient.post("/api/v1/admin/menu/items", {
      ...payload,
      branchId: activeBranchId || undefined,
    });
    setItems((prev) => [data.item, ...prev]);
    return data.item;
  }, [activeBranchId]);

  const toggleItemAvailability = useCallback(async (item) => {
    setBusyId(item.id);
    try {
      const data = await apiClient.patch(`/api/v1/admin/menu/items/${item.id}`, {
        isAvailable: !item.isAvailable,
      });
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? data.item : it)),
      );
    } finally {
      setBusyId(null);
    }
  }, []);

  const deleteItem = useCallback(async (itemId) => {
    setBusyId(itemId);
    try {
      await apiClient.delete(`/api/v1/admin/menu/items/${itemId}`);
      setItems((prev) => prev.filter((it) => it.id !== itemId));
    } finally {
      setBusyId(null);
    }
  }, []);

  const bulkDeleteItems = useCallback(async (itemIds) => {
    await apiClient.post("/api/v1/admin/menu/items/bulk-delete", { itemIds });
    const idSet = new Set(itemIds);
    setItems((prev) => prev.filter((it) => !idSet.has(it.id)));
  }, []);

  /**
   * Local photo library first; the server only searches the web when no
   * local photo matches well. opts: { web: force web too, local: library only,
   * category: improves the web query }.
   */
  const searchDishImages = useCallback(async (query, opts = {}) => {
    const params = new URLSearchParams({ q: query });
    if (opts.web) params.set("web", "1");
    if (opts.local) params.set("local", "1");
    if (opts.category) params.set("category", opts.category);
    const data = await apiClient.get(
      `/api/v1/admin/menu/image-search?${params.toString()}`,
    );
    return Array.isArray(data?.images) ? data.images : [];
  }, []);

  const generateDishDescription = useCallback(async (payload) => {
    const data = await apiClient.post(
      "/api/v1/admin/menu/generate-description",
      payload,
    );
    return data?.description ?? "";
  }, []);

  const extractMenuFromFile = useCallback(async (payload) => {
    return apiClient.post("/api/v1/admin/menu/extract-from-file", payload);
  }, []);

  const getAiModels = useCallback(async () => {
    return apiClient.get("/api/v1/admin/menu/ai-models");
  }, []);

  const unlockAiModels = useCallback(async (pin) => {
    return apiClient.post("/api/v1/admin/menu/ai-models/unlock", { pin });
  }, []);

  const bulkImportMenu = useCallback(async (payload) => {
    const data = await apiClient.post("/api/v1/admin/menu/bulk-import", {
      ...payload,
      branchId: activeBranchId || undefined,
    });
    if (Array.isArray(data?.categories)) setCategories(data.categories);
    if (Array.isArray(data?.items)) {
      setItems((prev) => [...data.items, ...prev]);
    }
    return data;
  }, [activeBranchId]);

  return {
    branches,
    activeBranchId,
    selectBranch,
    categories,
    items,
    status,
    error,
    busyId,
    reload: loadAll,
    seedDefaultCategories,
    saveCategory,
    deleteCategory,
    saveItem,
    toggleItemAvailability,
    deleteItem,
    bulkDeleteItems,
    searchDishImages,
    generateDishDescription,
    extractMenuFromFile,
    getAiModels,
    unlockAiModels,
    bulkImportMenu,
  };
}
