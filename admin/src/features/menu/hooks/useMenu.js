import { useCallback, useEffect, useState } from "react";
import apiClient from "../../../lib/apiClient";

export default function useMenu() {
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const loadAll = useCallback(async () => {
    setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
    setError("");
    try {
      const [catRes, itemRes] = await Promise.all([
        apiClient.get("/api/v1/admin/menu/categories"),
        apiClient.get("/api/v1/admin/menu/items"),
      ]);
      setCategories(Array.isArray(catRes?.categories) ? catRes.categories : []);
      setItems(Array.isArray(itemRes?.items) ? itemRes.items : []);
      setStatus("ready");
    } catch (err) {
      setError(err?.message || "Couldn't load menu.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- hydrate menu on mount
    loadAll();
  }, [loadAll]);

  const seedDefaultCategories = useCallback(async () => {
    const data = await apiClient.post("/api/v1/admin/menu/categories/seed");
    if (Array.isArray(data?.categories)) {
      setCategories(data.categories);
    }
  }, []);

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
    const data = await apiClient.post("/api/v1/admin/menu/categories", payload);
    setCategories((prev) => [...prev, data.category]);
    return data.category;
  }, []);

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
    const data = await apiClient.post("/api/v1/admin/menu/items", payload);
    setItems((prev) => [data.item, ...prev]);
    return data.item;
  }, []);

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

  const searchDishImages = useCallback(async (query) => {
    const data = await apiClient.get(
      `/api/v1/admin/menu/image-search?q=${encodeURIComponent(query)}`,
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

  const bulkImportMenu = useCallback(async (payload) => {
    const data = await apiClient.post("/api/v1/admin/menu/bulk-import", payload);
    if (Array.isArray(data?.categories)) setCategories(data.categories);
    if (Array.isArray(data?.items)) {
      setItems((prev) => [...data.items, ...prev]);
    }
    return data;
  }, []);

  return {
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
    bulkImportMenu,
  };
}
