import { NavLink, useLocation } from "react-router-dom";
import { APP_NAME, APP_ROLE } from "../../config/brand";
import { NAV_GROUPS } from "../../config/navigation";
import useAuth from "../../features/auth/hooks/useAuth";
import { canAccessPath } from "../../features/auth/permissions";
import cx from "../../lib/cx";
import BrandLogo from "../ui/BrandLogo";
import Icon from "../ui/Icon";
import Pressable from "../ui/Pressable";

/** One sidebar item: icon + label, active indicator, click wave. */
function SidebarLink({ item, collapsed, onNavigate }) {
  const { pathname } = useLocation();
  const isActive =
    item.to === "/"
      ? pathname === "/"
      : pathname === item.to || pathname.startsWith(`${item.to}/`);

  return (
    <div className="relative">
      {/* Lives outside the link so the link's overflow-hidden doesn't clip it */}
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-accent"
        />
      )}
      <Pressable
        as={NavLink}
        to={item.to}
        end={item.to === "/"}
        title={collapsed ? item.label : undefined}
        onClick={onNavigate}
        burst={{ opacity: 0.5 }}
        className={cx(
          "group flex h-11 items-center gap-3 whitespace-nowrap rounded-xl px-[14px] text-sm font-medium",
          "transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          isActive
            ? "bg-card-2 text-primary"
            : "text-secondary hover:bg-card-2/60 hover:text-primary",
        )}
      >
        <Icon
          name={item.icon}
          className={cx(
            "size-5 shrink-0 transition-colors duration-150",
            isActive && "text-accent",
          )}
        />
        <span
          className={cx(
            "truncate transition-opacity duration-200",
            collapsed && "lg:opacity-0",
          )}
        >
          {item.label}
        </span>
      </Pressable>
    </div>
  );
}

/**
 * Admin sidebar.
 *  - Desktop (lg+): sticky, can collapse to an icon-only rail.
 *  - Mobile/tablet: off-canvas drawer opened from the top bar.
 */
export default function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  brandIconUrl = "",
}) {
  const { user } = useAuth();
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessPath(user, item.to)),
  })).filter((group) => group.items.length > 0);

  return (
    <>
      {/* Mobile overlay */}
      <div
        aria-hidden="true"
        onClick={onCloseMobile}
        className={cx(
          "fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300 lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        id="admin-sidebar"
        aria-label="Main navigation"
        className={cx(
          "fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col overflow-hidden border-r border-subtle bg-card",
          "transition-[transform,width,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          "lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:translate-x-0 lg:shrink-0 lg:visible",
          collapsed ? "lg:w-[72px]" : "lg:w-[272px]",
          mobileOpen ? "translate-x-0" : "-translate-x-full max-lg:invisible",
        )}
      >
        {/* Brand */}
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-subtle pl-[14px] pr-3">
          <BrandLogo className="size-10" src={brandIconUrl} alt={APP_NAME} />
          <div
            className={cx(
              "min-w-0 flex-1 whitespace-nowrap transition-opacity duration-200",
              collapsed && "lg:opacity-0",
            )}
          >
            <p className="truncate text-[15px] font-semibold leading-tight text-primary">
              {APP_NAME}
            </p>
            <p className="truncate text-xs text-secondary">{APP_ROLE}</p>
          </div>
          <Pressable
            onClick={onCloseMobile}
            aria-label="Close menu"
            className="flex size-9 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-card-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
          >
            <Icon name="close" className="size-5" />
          </Pressable>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-3 py-4">
          {visibleGroups.map((group, index) => (
            <div key={group.label} className="space-y-1">
              {/* Group heading, or a thin divider when collapsed */}
              <p
                className={cx(
                  "whitespace-nowrap px-[14px] pb-1 text-[11px] font-medium uppercase tracking-wider text-secondary/80",
                  index === 0 ? "pt-0" : "pt-4",
                  collapsed && "lg:hidden",
                )}
              >
                {group.label}
              </p>
              {index > 0 && (
                <div
                  aria-hidden="true"
                  className={cx(
                    "my-2 hidden h-px bg-subtle",
                    collapsed && "lg:block",
                  )}
                />
              )}

              {group.items.map((item) => (
                <SidebarLink
                  key={item.to}
                  item={item}
                  collapsed={collapsed}
                  onNavigate={onCloseMobile}
                />
              ))}
            </div>
          ))}
        </nav>

        {/* Collapse toggle (desktop only) */}
        <div className="hidden shrink-0 border-t border-subtle p-3 lg:block">
          <Pressable
            onClick={onToggleCollapse}
            burst={{ opacity: 0.5 }}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls="admin-sidebar"
            title={collapsed ? "Expand sidebar" : undefined}
            className="flex h-11 w-full items-center gap-3 whitespace-nowrap rounded-xl px-[14px] text-sm font-medium text-secondary transition-colors duration-150 hover:bg-card-2/60 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Icon
              name="chevronsLeft"
              className={cx(
                "size-5 shrink-0 transition-transform duration-300",
                collapsed && "rotate-180",
              )}
            />
            <span
              className={cx(
                "transition-opacity duration-200",
                collapsed && "opacity-0",
              )}
            >
              Collapse
            </span>
          </Pressable>
        </div>
      </aside>
    </>
  );
}
