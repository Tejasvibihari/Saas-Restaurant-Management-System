import Button from "./Button";
import Icon from "./Icon";
import Modal from "./Modal";

const TONES = {
  danger: { icon: "alert", badge: "bg-red-500/15 text-red-600", button: "danger" },
  warning: { icon: "alert", badge: "bg-amber-500/15 text-amber-600", button: "primary" },
  info: { icon: "info", badge: "bg-sky-500/15 text-sky-600", button: "primary" },
};

export default function ConfirmDialog({
  open,
  tone = "info",
  title = "Confirm action",
  message = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  loading = false,
  onConfirm,
  onCancel,
}) {
  const style = TONES[tone] ?? TONES.info;

  return (
    <Modal open={open} onClose={onCancel} dismissible={!loading} size="sm">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div
            className={`flex size-10 shrink-0 items-center justify-center rounded-2xl ${style.badge}`}
          >
            <Icon name={style.icon} className="size-5" />
          </div>
          <div>
            <h3 className="text-base font-bold">{title}</h3>
            {message && <p className="mt-1 text-xs opacity-75">{message}</p>}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={style.button}
            size="sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
