import { useId } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";

/** Modal with a title bar, scrollable body and Cancel / Save footer. */
export default function FormModal({
  open,
  onClose,
  title,
  description,
  onSubmit,
  saving = false,
  error = "",
  submitLabel = "Save",
  submitVariant = "primary",
  submitDisabled = false,
  size = "md",
  children,
}) {
  const titleId = useId();

  return (
    <Modal open={open} onClose={onClose} dismissible={!saving} size={size} labelledBy={titleId}>
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (!saving) onSubmit?.();
        }}
      >
        <div className="flex items-start justify-between gap-3 border-b border-subtle px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-primary">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-[13px] text-secondary">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="rounded-full p-1.5 text-secondary transition-colors hover:bg-card-2 hover:text-primary"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>

        <div className="border-t border-subtle px-5 py-4 sm:px-6">
          {error && (
            <p role="alert" className="mb-3 rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-[13px] text-error">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant={submitVariant} size="sm" loading={saving} disabled={submitDisabled}>
              {submitLabel}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
