import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";
import TopNav from "../components/layout/TopNav";
import { APP_NAME } from "../config/brand";
import { findNavItem } from "../config/navigation";
import useCurrentUser from "../features/auth/hooks/useCurrentUser";
import useLogout from "../features/auth/hooks/useLogout";
import { readStorage, writeStorage } from "../lib/storage";

const COLLAPSE_KEY = "sidebar-collapsed";

/**
 * Shell for every admin page: sidebar + top bar + page content (<Outlet />).
 */
export default function AdminLayout() {
  const { pathname } = useLocation();
  const user = useCurrentUser();
  const signOut = useLogout();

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
          user={user}
          notifications={[]}
          onOpenMenu={() => setMobileOpen(true)}
          onSignOut={signOut}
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
