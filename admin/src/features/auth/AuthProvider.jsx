import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "../../lib/apiClient";
import AuthContext from "./authContext";

/**
 * Provides admin authentication state across the app.
 * Checks `/api/v1/admin/auth/me` on mount to restore the session cookie.
 */
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | authenticated | unauthenticated

  const refresh = useCallback(async () => {
    try {
      const data = await apiClient.get("/api/v1/admin/auth/me");
      setUser(data?.user ?? null);
      setStatus(data?.user ? "authenticated" : "unauthenticated");
      return data?.user ?? null;
    } catch {
      setUser(null);
      setStatus("unauthenticated");
      return null;
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- hydrate session on mount
    refresh();
  }, [refresh]);

  const login = useCallback(async ({ email, password }) => {
    const data = await apiClient.post("/api/v1/admin/auth/login", {
      email,
      password,
    });
    setUser(data.user);
    setStatus("authenticated");
    return data.user;
  }, []);

  const staffLogin = useCallback(async ({ phone, pin }) => {
    const data = await apiClient.post("/api/v1/admin/auth/staff-login", {
      phone,
      pin,
    });
    setUser(data.user);
    setStatus("authenticated");
    return data.user;
  }, []);

  const signup = useCallback(async ({ name, email, password }) => {
    const data = await apiClient.post("/api/v1/admin/auth/signup", {
      name,
      email,
      password,
    });
    setUser(data.user);
    setStatus("authenticated");
    return data.user;
  }, []);

  const loginWithGoogle = useCallback(async ({ idToken, accessToken }) => {
    const data = await apiClient.post("/api/v1/admin/auth/google", {
      idToken,
      accessToken,
    });
    setUser(data.user);
    setStatus("authenticated");
    return data.user;
  }, []);

  /**
   * Replaces the session user with a fresh payload (used by onboarding, where
   * every step response returns the updated `user`).
   */
  const applyUser = useCallback((next) => {
    setUser(next ?? null);
    setStatus(next ? "authenticated" : "unauthenticated");
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.post("/api/v1/admin/auth/logout");
    } finally {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      isAuthenticated: status === "authenticated",
      login,
      staffLogin,
      signup,
      loginWithGoogle,
      logout,
      refresh,
      applyUser,
    }),
    [user, status, login, staffLogin, signup, loginWithGoogle, logout, refresh, applyUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
