import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const API_URL = import.meta.env.VITE_API_URL ?? "";

/**
 * Talks to the auth API and redirects after a successful sign in.
 * Throws an Error with a readable message on failure (shown by the form).
 */
export default function useLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname ?? "/dashboard";

  const login = useCallback(
    async ({ email, password, pin }) => {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, pin }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message ?? "Incorrect email, password or PIN.");
      }

      // TODO: pass the response to your existing auth store/context
      // (token, user, role, branch) before navigating.
      // const data = await res.json();

      navigate(redirectTo, { replace: true });
    },
    [navigate, redirectTo],
  );

  return { login };
}
