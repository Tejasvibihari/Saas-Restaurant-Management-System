import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import cx from "../../lib/cx";
import DashboardCard from "./DashboardCard";

const SIZES = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Base modal for the whole app: dimmed backdrop, centered card, focus trap,
 * Esc / backdrop-click to close, page scroll lock, focus returns to the
 * element that opened it. <ConfirmDialog /> and form popups are built on it.
 *
 *   <Modal open={open} onClose={close} labelledBy="my-title">
 *     <h2 id="my-title">...</h2>
 *   </Modal>
 *
 * Props
 *   open         render nothing while false
 *   onClose      called on Esc / backdrop click (only when `dismissible`)
 *   dismissible  false while saving, so a click can't lose the request
 *   role         "dialog" | "alertdialog"
 *   size         "sm" | "md" | "lg"
 *   initialFocus ref of the element to focus first (default: first control)
 *   labelledBy / describedBy   ids of the title / description elements
 *
 * The panel is a <DashboardCard />, so clicking its empty areas makes the
 * gradient wave too.
 */
export default function Modal({ open, ...props }) {
  if (!open) return null;
  return createPortal(<ModalLayer {...props} />, document.body);
}

function ModalLayer({
  onClose,
  dismissible = true,
  role = "dialog",
  size = "md",
  initialFocus,
  labelledBy,
  describedBy,
  className = "",
  children,
}) {
  const panelRef = useRef(null);

  // Open: lock page scroll, move focus inside. Close: undo both.
  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    const target = initialFocus?.current ?? panel?.querySelector(FOCUSABLE) ?? panel;
    target?.focus({ preventScroll: true });

    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && document.contains(previousFocus)) {
        previousFocus.focus({ preventScroll: true });
      }
    };
    // Runs once per open on purpose: `initialFocus` is only read at mount.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);

  // Listening on the overlay (not `document`) keeps Esc local to the top
  // modal when one is opened above another.
  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      if (dismissible) onClose?.();
      return;
    }
    if (e.key !== "Tab") return;

    const items = [...(panelRef.current?.querySelectorAll(FOCUSABLE) ?? [])];
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      role="presentation"
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose?.();
      }}
      className="fixed inset-0 z-[100] flex animate-fade-in items-end justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:items-center"
    >
      <DashboardCard
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        padding="none"
        className={cx(
          "my-auto flex max-h-[calc(100dvh-2rem)] w-full animate-pop flex-col outline-none",
          SIZES[size] ?? SIZES.md,
          className,
        )}
      >
        {children}
      </DashboardCard>
    </div>
  );
}
