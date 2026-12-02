import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axiosClient, { isAxiosError } from "../../../lib/axiosClient";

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
      try {
        await axiosClient.post("/api/v1/super-admin/auth/login", {
          email,
          password,
          pin,
        });
      } catch (error) {
        if (isAxiosError(error)) {
          const apiMessage = error.response?.data?.message;
          const fallbackMessage = error.response
            ? "Incorrect email, password or PIN."
            : "Unable to reach the server. Check your connection and try again.";
          throw new Error(
            typeof apiMessage === "string" ? apiMessage : fallbackMessage,
          );
        }

        throw error;
      }

      navigate(redirectTo, { replace: true });
    },
    [navigate, redirectTo],
  );

  return { login };
}
