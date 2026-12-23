import { useCallback, useEffect, useMemo, useState } from "react";
import apiClient from "../../lib/apiClient";
import AuthContext from "./authContext";

/**
 * Provides admin authentication state across the app.
 * Checks `/api/v1/admin/auth/me` on mount to restore the session cookie.
 */
const USER_CACHE_KEY = "rms_admin_user";

function readCachedUser() {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user) {
  try {
    if (user) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_CACHE_KEY);
  } catch {
    // Storage can be blocked (private mode); the session still works.
  }
}

export default function AuthProvider({ children }) {
  const [user, setUserState] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | authenticated | unauthenticated

  const setUser = useCallback((next) => {
    setUserState(next);
    writeCachedUser(next);
  }, []);

  /**
   * Only a 401 from the API ends the session. A dropped connection or a server
   * restart while the page loads keeps the user signed in with the last known
   * profile, instead of sending them back to the login screen.
   */
  const refresh = useCallback(async () => {
    try {
      const data = await apiClient.get("/api/v1/admin/auth/me");
      setUser(data?.user ?? null);
      setStatus(data?.user ? "authenticated" : "unauthenticated");
      return data?.user ?? null;
    } catch (err) {
      const cached = err?.status === 401 ? null : readCachedUser();
      if (cached) {
        setUserState(cached);
        setStatus("authenticated");
        return cached;
      }
      setUser(null);
      setStatus("unauthenticated");
      return null;
    }
  }, [setUser]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- hydrate session on mount
    refresh();
  }, [refresh]);

  // Any API call that answers 401 means the session really ended.
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setStatus("unauthenticated");
    };
    window.addEventListener("rms:session-expired", onExpired);
    return () => window.removeEventListener("rms:session-expired", onExpired);
  }, [setUser]);

  const login = useCallback(async ({ email, password }) => {
    const data = await apiClient.post("/api/v1/admin/auth/login", {
      email,
      password,
    });
    setUser(data.user);
    setStatus("authenticated");
    return data.user;
  }, [setUser]);

  const staffLogin = useCallback(async ({ phone, pin }) => {
    const data = await apiClient.post("/api/v1/admin/auth/staff-login", {
      phone,
      pin,
    });
    setUser(data.user);
    setStatus("authenticated");
    return data.user;
  }, [setUser]);

  const signup = useCallback(async ({ name, email, password }) => {
    const data = await apiClient.post("/api/v1/admin/auth/signup", {
      name,
      email,
      password,
    });
    setUser(data.user);
    setStatus("authenticated");
    return data.user;
  }, [setUser]);

  const loginWithGoogle = useCallback(async ({ idToken, accessToken }) => {
    const data = await apiClient.post("/api/v1/admin/auth/google", {
      idToken,
      accessToken,
    });
    setUser(data.user);
    setStatus("authenticated");
    return data.user;
  }, [setUser]);

  /**
   * Replaces the session user with a fresh payload (used by onboarding, where
   * every step response returns the updated `user`).
   */
  const applyUser = useCallback((next) => {
    setUser(next ?? null);
    setStatus(next ? "authenticated" : "unauthenticated");
  }, [setUser]);

  const logout = useCallback(async () => {
    try {
      await apiClient.post("/api/v1/admin/auth/logout");
    } finally {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, [setUser]);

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
