import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";
import TopNav from "../components/layout/TopNav";
import { APP_NAME } from "../config/brand";
import { findNavItem } from "../config/navigation";
import useCurrentUser from "../features/auth/hooks/useCurrentUser";
import useLogout from "../features/auth/hooks/useLogout";
import axiosClient from "../lib/axiosClient";
import { readStorage, writeStorage } from "../lib/storage";

const COLLAPSE_KEY = "sidebar-collapsed";

/**
 * Shell for every admin page: sidebar + top bar + page content (<Outlet />).
 */
export default function AdminLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const signOut = useLogout();

  const [collapsed, setCollapsed] = useState(
    () => readStorage(COLLAPSE_KEY) === "1",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const seenIdsRef = useRef(new Set());
  const seededRef = useRef(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const { data } = await axiosClient.get("/api/v1/super-admin/support/notifications");
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      setNotifications(list);
      if (!seededRef.current) {
        list.forEach((n) => seenIdsRef.current.add(n.id));
        seededRef.current = true;
        return;
      }
      for (const n of list) {
        if (!seenIdsRef.current.has(n.id)) {
          seenIdsRef.current.add(n.id);
          if (
            !n.read &&
            typeof window !== "undefined" &&
            "Notification" in window &&
            window.Notification.permission === "granted"
          ) {
            new window.Notification(n.title, { body: n.description, tag: n.id });
          }
          window.dispatchEvent(new CustomEvent("super:support-updated"));
        }
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 4000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  const handleSelectNotification = async (n) => {
    setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, read: true } : item)));
    axiosClient.patch(`/api/v1/super-admin/support/notifications/${n.id}/read`).catch(() => {});
    if (n.threadId) {
      navigate(`/support?threadId=${encodeURIComponent(n.threadId)}`);
    } else {
      navigate("/support");
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    axiosClient.patch("/api/v1/super-admin/support/notifications/read-all").catch(() => {});
  };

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
          notifications={notifications}
          onSelectNotification={handleSelectNotification}
          onMarkAllRead={handleMarkAllRead}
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
