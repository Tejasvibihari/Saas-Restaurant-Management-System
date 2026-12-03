import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";
import TopNav from "../components/layout/TopNav";
import { APP_NAME } from "../config/brand";
import { findNavItem } from "../config/navigation";
import useAuth from "../features/auth/hooks/useAuth";
import { applyAppearance } from "../features/settings/applyAppearance";
import useTheme from "../hooks/useTheme";
import apiClient from "../lib/apiClient";
import { readStorage, writeStorage } from "../lib/storage";

const COLLAPSE_KEY = "sidebar-collapsed";

const FALLBACK_USER = {
  name: "Restaurant Admin",
  role: "Owner",
  email: "",
  avatarUrl: "",
};

/**
 * Shell for every admin page: sidebar + top bar + page content (<Outlet />).
 */
export default function AdminLayout() {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const { setTheme } = useTheme();

  const isOwner = user?.userType === "admin" || (!user?.userType && user?.role === "admin");

  // Hydrate saved primaryColor, wave config, and theme from MongoDB on owner login.
  useEffect(() => {
    if (!user?.id || !isOwner) return undefined;
    let cancelled = false;
    apiClient
      .get("/api/v1/admin/settings")
      .then((data) => {
        if (!cancelled && data?.settings?.appearance) {
          applyAppearance(data.settings.appearance, setTheme);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id, isOwner, setTheme]);

  const roleDisplay =
    user?.userType === "branch_manager"
      ? "Branch Manager"
      : user?.userType === "staff"
        ? (user.role || "Staff").replace("_", " ")
        : "Owner";

  const currentUser = user
    ? {
        name: user.name || user.email || user.phone || "Restaurant Admin",
        role: roleDisplay,
        email: user.email || user.phone || "",
        avatarUrl: user.avatarUrl || "",
      }
    : FALLBACK_USER;

  const [collapsed, setCollapsed] = useState(
    () => readStorage(COLLAPSE_KEY) === "1",
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      writeStorage(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });

  // Close the mobile drawer after navigating.
  // oxlint-disable-next-line react/set-state-in-effect -- sync drawer with route changes
  useEffect(() => setMobileOpen(false), [pathname]);

  // Mobile drawer: Esc closes it, and the page behind does not scroll.
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => e.key === "Escape" && setMobileOpen(false);
    document.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  // Browser tab title follows the page.
  useEffect(() => {
    const page = findNavItem(pathname);
    document.title = page ? `${page.label} · ${APP_NAME}` : APP_NAME;
  }, [pathname]);

  return (
    <div className="min-h-screen bg-app text-primary lg:flex">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          user={currentUser}
          notifications={[]}
          onOpenMenu={() => setMobileOpen(true)}
          onSignOut={logout}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
