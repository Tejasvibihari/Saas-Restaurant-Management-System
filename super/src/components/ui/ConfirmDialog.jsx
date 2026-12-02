import { useId, useRef } from "react";
import Button from "./Button";
import Icon from "./Icon";
import Modal from "./Modal";

const TONES = {
  danger: {
    icon: "trash",
    tile: "border-error/30 bg-error/10 text-error",
    button: "danger",
  },
  warning: {
    icon: "alert",
    tile: "border-warning/30 bg-warning/10 text-warning",
    button: "primary",
  },
  info: {
    icon: "info",
    tile: "border-accent/30 bg-accent/10 text-accent",
    button: "primary",
  },
};

/**
 * Reusable warning popup with an accept and a reject button.
 *
 * Most of the time you don't render this yourself: call `useConfirm()` (see
 * ConfirmProvider) and `await` the answer. Use the component directly only
 * when you need to control it yourself.
 *
 * Props
 *   open, onConfirm (accept), onCancel (reject / Esc / backdrop)
 *   tone          "danger" | "warning" | "info"
 *   title         short question, e.g. "Delete this feature?"
 *   message       text or JSX explaining the consequence
 *   confirmLabel  accept button text ("Delete feature")
 *   cancelLabel   reject button text ("Keep it")
 *   loading       accept is running: shows loadingLabel, locks the popup
 *   loadingLabel  text shown on the accept button while loading
 *   error         error text shown inside the popup (e.g. the API said no)
 *
 * For "danger" the safe button (reject) gets the keyboard focus first, so a
 * stray Enter never destroys anything.
 */
export default function ConfirmDialog({
  open,
  tone = "warning",
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  loading = false,
  loadingLabel = "Working…",
  error = "",
  onConfirm,
  onCancel,
}) {
  const titleId = useId();
  const messageId = useId();
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);
  const t = TONES[tone] ?? TONES.warning;

  return (
    <Modal
      open={open}
      size="sm"
      role={tone === "info" ? "dialog" : "alertdialog"}
      dismissible={!loading}
      onClose={onCancel}
      labelledBy={titleId}
      describedBy={message ? messageId : undefined}
      initialFocus={tone === "danger" ? cancelRef : confirmRef}
    >
      <div className="p-6">
        <div className="flex items-start gap-4">
          <span
            className={`flex size-11 shrink-0 items-center justify-center rounded-2xl border ${t.tile}`}
          >
            <Icon name={t.icon} className="size-5" />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id={titleId} className="text-[17px] font-semibold leading-snug text-primary">
              {title}
            </h2>
            {message && (
              <div
                id={messageId}
                className="mt-1.5 text-sm leading-relaxed text-secondary [overflow-wrap:anywhere]"
              >
                {message}
              </div>
            )}
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 animate-slide-in rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-error"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            ref={cancelRef}
            variant="secondary"
            disabled={loading}
            onClick={onCancel}
            className="sm:min-w-28"
          >
            {cancelLabel}
          </Button>
          <Button
            ref={confirmRef}
            variant={t.button}
            loading={loading}
            loadingText={loadingLabel}
            onClick={onConfirm}
            className="sm:min-w-28"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
