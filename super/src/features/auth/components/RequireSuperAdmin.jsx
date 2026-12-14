import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import Button from "../../../components/ui/Button";
import Spinner from "../../../components/ui/Spinner";
import axiosClient from "../../../lib/axiosClient";

const ME_URL = "/api/v1/super-admin/auth/me";

/**
 * Sign-in guard for every panel page (BUG-017).
 * Checks the session before rendering; a signed-out visitor goes to /login and
 * comes back to the page they asked for after signing in. If the session ends
 * later (any API call answers 401), the panel also returns to /login.
 */
export default function RequireSuperAdmin() {
  const location = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState("checking"); // checking | ok | signedOut | offline
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    axiosClient
      .get(ME_URL)
      .then(() => !cancelled && setState("ok"))
      .catch((error) => {
        if (cancelled) return;
        setState(error?.response?.status === 401 ? "signedOut" : "offline");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Session expired while the panel is open.
  useEffect(() => {
    const id = axiosClient.interceptors.response.use(undefined, (error) => {
      const url = String(error?.config?.url ?? "");
      if (error?.response?.status === 401 && !url.includes("/super-admin/auth/")) {
        navigate("/login", { replace: true, state: { from: location } });
      }
      return Promise.reject(error);
    });
    return () => axiosClient.interceptors.response.eject(id);
  }, [location, navigate]);

  if (state === "signedOut") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (state === "offline") {
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-app px-6 text-center text-primary">
        <p className="text-sm text-secondary">Unable to reach the server. Check your connection and try again.</p>
        <Button
          onClick={() => {
            setState("checking");
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (state === "checking") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-app" aria-busy="true" aria-label="Checking your session">
        <Spinner size="lg" />
      </div>
    );
  }

  return <Outlet />;
}
