import { useCallback, useEffect, useState } from "react";
import useToast from "../../../hooks/useToast";
import axiosClient, { isAxiosError } from "../../../lib/axiosClient";

export const DEFAULT_QUERY = {
  search: "",
  status: "all",
  provider: "all",
  subscriptionStatus: "all",
  sortBy: "createdAt",
  sortOrder: "desc",
  page: 1,
  limit: 10,
};

function readError(error, fallback) {
  if (isAxiosError(error)) {
    const msg = error.response?.data?.message;
    if (typeof msg === "string" && msg) return msg;
    if (!error.response) return "Unable to reach the server. Check your connection.";
  }
  return fallback;
}

export default function useUsers() {
  const toast = useToast();
  const [query, setQuery] = useState(DEFAULT_QUERY);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
  });
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(query.search.trim()), 250);
    return () => clearTimeout(id);
  }, [query.search]);

  const load = useCallback(async () => {
    setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
    setError("");
    try {
      const params = {
        page: query.page,
        limit: query.limit,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(query.status !== "all" ? { status: query.status } : {}),
        ...(query.provider !== "all" ? { provider: query.provider } : {}),
        ...(query.subscriptionStatus !== "all"
          ? { subscriptionStatus: query.subscriptionStatus }
          : {}),
      };
      const { data } = await axiosClient.get("/api/v1/super-admin/users", {
        params,
      });
      setUsers(Array.isArray(data?.users) ? data.users : []);
      if (data?.pagination) setPagination(data.pagination);
      setStatus("ready");
    } catch (err) {
      setError(readError(err, "Couldn't load users."));
      setStatus("error");
    }
  }, [
    query.page,
    query.limit,
    query.sortBy,
    query.sortOrder,
    query.status,
    query.provider,
    query.subscriptionStatus,
    debouncedSearch,
  ]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- fetch users when query changes
    load();
  }, [load]);

  const updateQuery = useCallback((patch) => {
    setQuery((prev) => ({
      ...prev,
      ...patch,
      page: patch.page !== undefined ? patch.page : 1,
    }));
  }, []);

  const toggleSort = useCallback((column) => {
    setQuery((prev) => {
      const isSame = prev.sortBy === column;
      const defaultOrder =
        column === "createdAt" || column === "lastLoginAt" ? "desc" : "asc";
      const nextOrder = isSame
        ? prev.sortOrder === "asc"
          ? "desc"
          : "asc"
        : defaultOrder;
      return { ...prev, sortBy: column, sortOrder: nextOrder, page: 1 };
    });
  }, []);

  const resetFilters = useCallback(() => {
    setQuery(DEFAULT_QUERY);
  }, []);

  const updateUserStatus = useCallback(
    async (userId, nextStatus) => {
      setUpdatingId(userId);
      try {
        const { data } = await axiosClient.patch(
          `/api/v1/super-admin/users/${userId}/status`,
          { status: nextStatus },
        );
        if (data?.user) {
          setUsers((prev) =>
            prev.map((u) => (u.id === userId ? data.user : u)),
          );
        }
        toast.success(`User marked as ${nextStatus}.`);
      } catch (err) {
        toast.error(readError(err, "Couldn't update user status."));
      } finally {
        setUpdatingId(null);
      }
    },
    [toast],
  );

  const fetchUserDetails = useCallback(
    async (userId) => {
      try {
        const { data } = await axiosClient.get(
          `/api/v1/super-admin/users/${userId}`,
        );
        return data?.user ?? null;
      } catch (err) {
        toast.error(readError(err, "Couldn't load user details."));
        return null;
      }
    },
    [toast],
  );

  const updateUserProfile = useCallback(
    async (userId, payload) => {
      setUpdatingId(userId);
      try {
        const { data } = await axiosClient.patch(
          `/api/v1/super-admin/users/${userId}/profile`,
          payload,
        );
        if (data?.user) {
          setUsers((prev) =>
            prev.map((u) => (u.id === userId ? { ...u, ...data.user } : u)),
          );
        }
        toast.success("Admin profile updated.");
        return data?.user;
      } catch (err) {
        const msg = readError(err, "Couldn't update admin profile.");
        toast.error(msg);
        throw new Error(msg);
      } finally {
        setUpdatingId(null);
      }
    },
    [toast],
  );

  const updateUserBranch = useCallback(
    async (userId, branchId, payload) => {
      setUpdatingId(userId);
      try {
        const { data } = await axiosClient.patch(
          `/api/v1/super-admin/users/${userId}/branches/${branchId}`,
          payload,
        );
        toast.success("Branch updated.");
        return data?.user;
      } catch (err) {
        const msg = readError(err, "Couldn't update branch.");
        toast.error(msg);
        throw new Error(msg);
      } finally {
        setUpdatingId(null);
      }
    },
    [toast],
  );

  const updateUserSubscription = useCallback(
    async (userId, payload) => {
      setUpdatingId(userId);
      try {
        const { data } = await axiosClient.patch(
          `/api/v1/super-admin/users/${userId}/subscription`,
          payload,
        );
        if (data?.user) {
          setUsers((prev) =>
            prev.map((u) => (u.id === userId ? data.user : u)),
          );
        }
        toast.success("Plan & features updated.");
        return data?.user;
      } catch (err) {
        const msg = readError(err, "Couldn't update plan & features.");
        toast.error(msg);
        throw new Error(msg);
      } finally {
        setUpdatingId(null);
      }
    },
    [toast],
  );

  return {
    query,
    users,
    pagination,
    status,
    error,
    updatingId,
    reload: load,
    updateQuery,
    toggleSort,
    resetFilters,
    updateUserStatus,
    updateUserSubscription,
    fetchUserDetails,
    updateUserProfile,
    updateUserBranch,
  };
}
