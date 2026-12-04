import { useEffect } from "react";
import { createPortal } from "react-dom";
import cx from "../../lib/cx";
import Icon from "./Icon";

const SIZES = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export default function Modal({
  open,
  onClose,
  title = "",
  description = "",
  dismissible = true,
  size = "md",
  children,
}) {
  useEffect(() => {
    if (!open || !dismissible) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, dismissible, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={() => dismissible && onClose?.()}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--cust-surface)",
          color: "var(--cust-text)",
        }}
        className={cx(
          "flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl border border-black/10 shadow-2xl",
          SIZES[size] ?? SIZES.md,
        )}
      >
        {(title || dismissible) && (
          <div className="flex items-start justify-between gap-3 border-b border-black/10 px-5 py-4">
            <div>
              {title && <h2 className="text-base font-bold">{title}</h2>}
              {description && (
                <p className="mt-0.5 text-xs opacity-75">{description}</p>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close popup"
                className="flex size-8 items-center justify-center rounded-full hover:bg-black/5"
              >
                <Icon name="close" className="size-4" />
              </button>
            )}
          </div>
        )}
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
