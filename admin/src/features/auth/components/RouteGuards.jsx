import { Navigate, Outlet, useLocation } from "react-router-dom";
import Spinner from "../../../components/ui/Spinner";
import useAuth from "../hooks/useAuth";

/**
 * Guards private routes. If the user is not logged in, redirects to /login
 * while preserving the intended destination in `location.state.from` so
 * they return to that exact page (e.g. /settings) after signing in.
 */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-app text-secondary">
        <Spinner size="lg" />
      </div>
    );
  }

  if (status !== "authenticated") {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

/**
 * Guards auth-only pages (/login, /signup). If the user is already logged in,
 * redirects straight to the dashboard (/).
 */
export function PublicOnlyRoute() {
  const { status } = useAuth();

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-app text-secondary">
        <Spinner size="lg" />
      </div>
    );
  }

  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
