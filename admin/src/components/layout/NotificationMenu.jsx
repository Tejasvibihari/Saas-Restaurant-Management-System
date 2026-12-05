import { useCallback, useEffect, useRef, useState } from "react";
import useDismissable from "../../hooks/useDismissable";
import apiClient from "../../lib/apiClient";
import cx from "../../lib/cx";
import Icon from "../ui/Icon";
import Pressable from "../ui/Pressable";

function formatRelative(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function playFallbackChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0.15, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.36);
    });
  } catch {
    // Ignore audio errors
  }
}

async function playNotificationSound() {
  try {
    const audio = new Audio("/sound/notification.wav");
    audio.volume = 0.85;
    await audio.play();
  } catch {
    playFallbackChime();
  }
}

/**
 * Bell button with live polling, sound alert, and Web Push Notification API integration.
 */
export default function NotificationMenu() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [pushPerm, setPushPerm] = useState(() =>
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "unsupported",
  );
  const ref = useRef(null);
  const seenIdsRef = useRef(new Set());
  const initialLoadRef = useRef(true);
  const prefsRef = useRef({
    pushEnabled: true,
    soundEnabled: true,
  });

  useEffect(() => {
    const onPrefs = (e) => {
      const n = e.detail?.notifications ?? {};
      const p = e.detail?.platformChannels ?? {};
      prefsRef.current = {
        pushEnabled: n.pushEnabled !== false && p.pushEnabled !== false,
        soundEnabled: n.soundEnabled !== false && p.soundEnabled !== false,
      };
    };
    window.addEventListener("admin:notifications-updated", onPrefs);
    return () => window.removeEventListener("admin:notifications-updated", onPrefs);
  }, []);

  useDismissable(ref, open, () => setOpen(false));

  // Request desktop notification permission on first user interaction if still "default" and push is enabled
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      window.Notification.permission !== "default" ||
      !prefsRef.current.pushEnabled
    ) {
      return undefined;
    }

    const askOnFirstGesture = async () => {
      window.removeEventListener("pointerdown", askOnFirstGesture);
      try {
        const perm = await window.Notification.requestPermission();
        setPushPerm(perm);
      } catch {
        // Ignore
      }
    };

    window.addEventListener("pointerdown", askOnFirstGesture, { once: true });
    return () => window.removeEventListener("pointerdown", askOnFirstGesture);
  }, []);

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await apiClient.get("/api/v1/admin/notifications");
      const list = Array.isArray(data?.notifications) ? data.notifications : [];
      setNotifications(list);

      if (initialLoadRef.current) {
        for (const n of list) seenIdsRef.current.add(n.id);
        initialLoadRef.current = false;
        return;
      }

      let hasNewAlert = false;
      for (const n of list) {
        if (!seenIdsRef.current.has(n.id)) {
          seenIdsRef.current.add(n.id);
          hasNewAlert = true;
          if (
            !n.read &&
            prefsRef.current.pushEnabled &&
            typeof window !== "undefined" &&
            "Notification" in window &&
            window.Notification.permission === "granted"
          ) {
            new window.Notification(n.title, {
              body: n.message,
              tag: n.id,
            });
          }
        }
      }

      if (hasNewAlert) {
        if (prefsRef.current.soundEnabled) {
          playNotificationSound();
        }
        window.dispatchEvent(new CustomEvent("rms:orders-updated"));
      }
    } catch {
      // Ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- hydrate notifications
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 3000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  const requestPushPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await window.Notification.requestPermission();
    setPushPerm(perm);
  };

  const markRead = async (id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
    await apiClient.patch(`/api/v1/admin/notifications/${id}/read`).catch(() => {});
  };

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await apiClient.patch("/api/v1/admin/notifications/read-all").catch(() => {});
  };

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
      </Pressable>

      {/* Badge rendered outside Pressable so overflow-hidden never clips it */}
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-1 -top-1 z-20 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white shadow-sm ring-2 ring-card"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}

      {open && (
        <div
          role="region"
          aria-label="Notifications"
          className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] origin-top-right animate-pop rounded-2xl border border-subtle bg-elevated shadow-card-hover"
        >
          <div className="flex items-center justify-between gap-2 border-b border-subtle px-4 py-3">
            <p className="text-sm font-semibold text-primary">Notifications</p>
            <div className="flex items-center gap-2">
              {pushPerm === "default" && (
                <button
                  type="button"
                  onClick={requestPushPermission}
                  className="rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-accent hover:bg-accent/25"
                >
                  Allow Push
                </button>
              )}
              {unread > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-[11px] font-medium text-secondary hover:text-primary"
                >
                  Mark all read
                </button>
              )}
            </div>
          </div>

          {notifications.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <div className="flex size-11 items-center justify-center rounded-full bg-card-2 text-secondary">
                <Icon name="bell" className="size-5" />
              </div>
              <p className="text-sm font-medium text-primary">You&apos;re all caught up</p>
              <p className="text-xs text-secondary">
                Order &amp; payment alerts for your role will appear here.
              </p>
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-subtle overflow-y-auto">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  onClick={() => !n.read && markRead(n.id)}
                  className="flex cursor-pointer gap-3 px-4 py-3 transition-colors hover:bg-card-2/60"
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      n.read ? "bg-transparent" : "bg-accent",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-primary">
                      {n.title}
                    </p>
                    {n.message && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-secondary">
                        {n.message}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] text-secondary">
                      {formatRelative(n.createdAt)}
                    </p>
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
