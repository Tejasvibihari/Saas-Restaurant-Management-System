import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axiosClient from "../../../lib/axiosClient";

/**
 * Ends the session and returns to the login page.
 * TODO: adjust the endpoint to match your backend and clear any auth state.
 */
export default function useLogout() {
  const navigate = useNavigate();

  return useCallback(async () => {
    try {
      await axiosClient.post("/api/v1/super-admin/auth/logout");
    } catch {
      // Even if the request fails, leave the admin area.
    }
    navigate("/login", { replace: true });
  }, [navigate]);
}
