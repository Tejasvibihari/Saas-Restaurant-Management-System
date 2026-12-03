import { useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";

export default function CategoryModal({ open, initial, onClose, onSave }) {
  const titleId = useId();
  const nameId = useId();
  const descId = useId();
  const orderId = useId();

  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [sortOrder, setSortOrder] = useState(initial?.sortOrder ?? 0);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Category name is required.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      await onSave(
        {
          name: trimmed,
          description: description.trim(),
          sortOrder: Number(sortOrder) || 0,
          isActive,
        },
        initial?.id ?? null,
      );
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't save category.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} dismissible={!saving} labelledBy={titleId} size="sm">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <h2 id={titleId} className="text-base font-semibold text-primary">
          {initial ? "Edit category" : "New food category"}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
        {error && (
          <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
            {error}
          </p>
        )}

        <div>
          <label htmlFor={nameId} className="mb-1.5 block text-[13px] font-medium text-primary">
            Category name
          </label>
          <input
            id={nameId}
            type="text"
            value={name}
            placeholder="e.g. Starter, Main Course, Pizza, Roti, Rice, Deals"
            onChange={(e) => setName(e.target.value)}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
        </div>

        <div>
          <label htmlFor={descId} className="mb-1.5 block text-[13px] font-medium text-primary">
            Short description
          </label>
          <input
            id={descId}
            type="text"
            value={description}
            placeholder="Optional note shown under the category"
            onChange={(e) => setDescription(e.target.value)}
            className={cx(inputBase, inputState(false), "h-11 px-3.5")}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={orderId} className="mb-1.5 block text-[13px] font-medium text-primary">
              Display order
            </label>
            <input
              id={orderId}
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => setIsActive((v) => !v)}
              className={cx(
                "flex h-11 w-full items-center justify-between rounded-xl border px-3.5 text-xs font-semibold transition-colors",
                isActive
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-subtle bg-card-2 text-secondary",
              )}
            >
              <span>Active</span>
              <span>{isActive ? "Yes" : "Hidden"}</span>
            </button>
          </div>
        </div>

        <div className="mt-1 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            {initial ? "Save changes" : "Create category"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
