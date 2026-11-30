import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import cx from "../../lib/cx";
import Icon from "./Icon";
import Pressable from "./Pressable";
import { ToastContext } from "./toastContext";

const TONES = {
  success: { icon: "check", tile: "bg-success/15 text-success" },
  error: { icon: "alert", tile: "bg-error/15 text-error" },
  info: { icon: "info", tile: "bg-accent/15 text-accent" },
};

const LIFETIME_MS = 4200;
const MAX_VISIBLE = 4;

function Toast({ toast, onDismiss }) {
  const t = TONES[toast.tone] ?? TONES.info;

  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), LIFETIME_MS);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      className="pointer-events-auto flex w-full animate-pop items-start gap-3 rounded-2xl border border-subtle bg-elevated p-3.5 shadow-card-hover"
    >
      <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-xl", t.tile)}>
        <Icon name={t.icon} className="size-4" />
      </span>
      <p className="min-w-0 flex-1 pt-1 text-[13px] leading-snug text-primary [overflow-wrap:anywhere]">
        {toast.message}
      </p>
      <Pressable
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-secondary transition-colors hover:bg-card-2 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Icon name="close" className="size-3.5" />
      </Pressable>
    </div>
  );
}

/**
 * Small, self-dismissing notifications.
 *
 *   const toast = useToast();
 *   toast.success("Feature created");
 *   toast.error("Could not save");
 *   toast.info("Heads up");
 */
export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((item) => item.id !== id));
  }, []);

  const push = useCallback((tone, message) => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, tone, message }].slice(-MAX_VISIBLE));
  }, []);

  const api = useMemo(
    () => ({
      success: (message) => push("success", message),
      error: (message) => push("error", message),
      info: (message) => push("info", message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[110] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96">
          {toasts.map((toast) => (
            <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}
