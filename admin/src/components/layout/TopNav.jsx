import { useLocation, useNavigate } from "react-router-dom";
import { findNavItem } from "../../config/navigation";
import useAuth from "../../features/auth/hooks/useAuth";
import { canAccessPath } from "../../features/auth/permissions";
import Button from "../ui/Button";
import Icon from "../ui/Icon";
import Pressable from "../ui/Pressable";
import StatusBadge from "../ui/StatusBadge";
import ThemeToggle from "../ui/ThemeToggle";
import NotificationMenu from "./NotificationMenu";
import ProfileMenu from "./ProfileMenu";

/**
 * Sticky top bar: menu button (mobile), breadcrumb, search, notifications,
 * theme toggle and the profile section on the right.
 */
export default function TopNav({
  user,
  notifications,
  onOpenMenu,
  onSignOut,
  onSearch,
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const current = findNavItem(pathname);

  const isOwner =
    authUser?.userType === "admin" ||
    (!authUser?.userType && authUser?.role === "admin");
  const sub = authUser?.subscription;
  const subEnd = sub?.trialEndsAt || sub?.currentPeriodEnd;
  const daysLeft = subEnd
    ? Math.ceil((new Date(subEnd).getTime() - Date.now()) / 86400000)
    : null;

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-subtle bg-app/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <Pressable
        onClick={onOpenMenu}
        aria-label="Open menu"
        aria-controls="admin-sidebar"
        className="flex size-10 shrink-0 items-center justify-center rounded-full border border-subtle bg-card-2 text-secondary transition-[background-color,color] duration-150 hover:bg-elevated hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
      >
        <Icon name="menu" className="size-5" />
      </Pressable>

      {/* Current page */}
      <div className="min-w-0 leading-tight">
        {current && (
          <p className="hidden truncate text-[11px] uppercase tracking-wider text-secondary sm:block">
            {current.group}
          </p>
        )}
        <p className="truncate text-[15px] font-semibold text-primary">
          {current?.label ?? "Dashboard"}
        </p>
      </div>

      {/* Search */}
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          onSearch?.(new FormData(e.currentTarget).get("q"));
        }}
        className="mx-auto hidden w-full max-w-md md:block"
      >
        <label className="relative block">
          <span className="sr-only">Search</span>
          <Icon
            name="search"
            className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-secondary"
          />
          <input
            name="q"
            type="search"
            placeholder="Search…"
            className="h-10 w-full rounded-full border border-subtle bg-card-2 pl-10 pr-4 text-sm text-primary outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-secondary/70 focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </label>
      </form>

      {/* Right side */}
      <div className="ml-auto flex items-center gap-2 sm:gap-3 md:ml-0">
        {canAccessPath(authUser, "/take-order") && (
          <Button size="sm" onClick={() => navigate("/take-order")}>
            + Take Order
          </Button>
        )}
        {isOwner && sub?.planName && (
          <StatusBadge
            variant={
              daysLeft !== null && daysLeft <= 0
                ? "error"
                : daysLeft !== null && daysLeft <= 7
                  ? "warning"
                  : "accent"
            }
            dot
            className="hidden sm:inline-flex"
          >
            {sub.planName}
            {daysLeft !== null
              ? daysLeft > 0
                ? ` · ${daysLeft}d left`
                : " · Expired"
              : ""}
          </StatusBadge>
        )}
        <NotificationMenu notifications={notifications} />
        <ThemeToggle />
        <div aria-hidden="true" className="hidden h-6 w-px bg-subtle sm:block" />
        <ProfileMenu user={user} onSignOut={onSignOut} />
      </div>
    </header>
  );
}
