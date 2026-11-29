import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import useDismissable from "../../hooks/useDismissable";
import cx from "../../lib/cx";
import Avatar from "../ui/Avatar";
import Icon from "../ui/Icon";
import Pressable from "../ui/Pressable";

/**
 * Profile image + name on the right of the top bar, with a dropdown.
 * `user`: { name, email, role, avatarUrl }
 */
export default function ProfileMenu({ user, onSignOut }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismissable(ref, open, () => setOpen(false));

  const itemClass =
    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-secondary transition-colors duration-150 hover:bg-card-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

  return (
    <div ref={ref} className="relative">
      <Pressable
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open profile menu"
        className="flex items-center gap-2.5 rounded-full border border-subtle bg-card-2 py-1 pl-1 pr-2 transition-[background-color,transform] duration-150 hover:bg-elevated active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:pr-3"
      >
        <Avatar src={user.avatarUrl} name={user.name} size="sm" />
        <span className="hidden min-w-0 text-left leading-tight md:block">
          <span className="block max-w-[140px] truncate text-[13px] font-medium text-primary">
            {user.name}
          </span>
          <span className="block max-w-[140px] truncate text-[11px] text-secondary">
            {user.role}
          </span>
        </span>
        <Icon
          name="chevronDown"
          className={cx(
            "hidden size-4 text-secondary transition-transform duration-200 sm:block",
            open && "rotate-180",
          )}
        />
      </Pressable>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-64 origin-top-right animate-pop rounded-2xl border border-subtle bg-elevated p-2 shadow-card-hover"
        >
          <div className="flex items-center gap-3 px-3 py-3">
            <Avatar src={user.avatarUrl} name={user.name} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-primary">{user.name}</p>
              {user.email && (
                <p className="truncate text-xs text-secondary">{user.email}</p>
              )}
            </div>
          </div>

          <div className="my-1 h-px bg-subtle" />

          <Pressable
            as={Link}
            to="/settings"
            role="menuitem"
            onClick={() => setOpen(false)}
            className={itemClass}
          >
            <Icon name="user" className="size-[18px]" />
            Account settings
          </Pressable>
          <Pressable
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut?.();
            }}
            className={cx(itemClass, "hover:text-error")}
          >
            <Icon name="logout" className="size-[18px]" />
            Sign out
          </Pressable>
        </div>
      )}
    </div>
  );
}
