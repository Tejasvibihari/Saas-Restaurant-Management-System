import { useRef, useState } from "react";
import useDismissable from "../../hooks/useDismissable";
import cx from "../../lib/cx";
import Icon from "../ui/Icon";
import Pressable from "../ui/Pressable";

/**
 * Bell button with a dropdown.
 * `notifications`: [{ id, title, description?, time?, read? }]
 * Pass real data from your API; the empty state shows when there is none.
 */
export default function NotificationMenu({ notifications = [] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useDismissable(ref, open, () => setOpen(false));

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div ref={ref} className="relative">
      <Pressable
        onClick={() => setOpen((o) => !o)}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex size-10 items-center justify-center rounded-full border border-subtle bg-card-2 text-secondary transition-[background-color,color,transform] duration-150 hover:bg-elevated hover:text-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Icon name="bell" className="size-5" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-2.5 top-2.5 size-2 rounded-full bg-accent ring-2 ring-card-2"
          />
        )}
      </Pressable>

      {open && (
        <div
          role="region"
          aria-label="Notifications"
          className="absolute right-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] origin-top-right animate-pop rounded-2xl border border-subtle bg-elevated shadow-card-hover"
        >
          <div className="border-b border-subtle px-4 py-3">
            <p className="text-sm font-semibold text-primary">Notifications</p>
          </div>

          {notifications.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <div className="flex size-11 items-center justify-center rounded-full bg-card-2 text-secondary">
                <Icon name="bell" className="size-5" />
              </div>
              <p className="text-sm font-medium text-primary">You're all caught up</p>
              <p className="text-xs text-secondary">New notifications will show up here.</p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-subtle overflow-y-auto">
              {notifications.map((n) => (
                <li key={n.id} className="flex gap-3 px-4 py-3">
                  <span
                    aria-hidden="true"
                    className={cx(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      n.read ? "bg-transparent" : "bg-accent",
                    )}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-primary">{n.title}</p>
                    {n.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-secondary">
                        {n.description}
                      </p>
                    )}
                    {n.time && <p className="mt-1 text-[11px] text-secondary">{n.time}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
