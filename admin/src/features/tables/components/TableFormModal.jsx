import { useId, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import { inputBase, inputState } from "../../../components/ui/inputStyles";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";

const STATUSES = ["available", "occupied", "reserved", "inactive"];

export default function TableFormModal({
  open,
  initial,
  onClose,
  onCreateSingle,
  onCreateBulk,
  onUpdate,
}) {
  const titleId = useId();
  const isEdit = Boolean(initial);

  const [mode, setMode] = useState("single"); // single | bulk
  const [tableNumber, setTableNumber] = useState(initial?.tableNumber ?? "");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [area, setArea] = useState(initial?.area ?? "Main Hall");
  const [capacity, setCapacity] = useState(initial?.capacity ?? 4);
  const [status, setStatus] = useState(initial?.status ?? "available");

  // Batch creation fields
  const [prefix, setPrefix] = useState("T-");
  const [startNumber, setStartNumber] = useState(1);
  const [count, setCount] = useState(5);

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (isEdit || mode === "single") {
      const cleaned = tableNumber.trim().toUpperCase();
      if (!cleaned || !/^[A-Za-z0-9][A-Za-z0-9\-_ ]{0,29}$/.test(cleaned)) {
        setError("Enter an alphanumeric table number (e.g. T-01, A1, 10).");
        return;
      }
      setSaving(true);
      try {
        const payload = {
          orderType: "dine_in",
          tableNumber: cleaned,
          label: label.trim(),
          area: area.trim() || "Main Hall",
          capacity: Number(capacity) || 4,
          status,
        };
        if (isEdit) {
          await onUpdate(initial.id, payload);
        } else {
          await onCreateSingle(payload);
        }
        onClose();
      } catch (err) {
        setError(err?.message || "Couldn't save table.");
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      await onCreateBulk({
        prefix: prefix.trim().toUpperCase(),
        startNumber: Number(startNumber) || 1,
        count: Number(count) || 5,
        area: area.trim() || "Main Hall",
        capacity: Number(capacity) || 4,
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't create tables.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} dismissible={!saving} labelledBy={titleId} size="sm">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
        <h2 id={titleId} className="text-base font-semibold text-primary">
          {isEdit ? `Edit Table ${initial.tableNumber}` : "Add Dine-in Tables"}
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
        {!isEdit && (
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-subtle bg-card-2 p-1">
            <button
              type="button"
              onClick={() => setMode("single")}
              className={cx(
                "rounded-lg py-1.5 text-xs font-semibold",
                mode === "single" ? "bg-elevated text-primary" : "text-secondary",
              )}
            >
              Single table
            </button>
            <button
              type="button"
              onClick={() => setMode("bulk")}
              className={cx(
                "rounded-lg py-1.5 text-xs font-semibold",
                mode === "bulk" ? "bg-elevated text-primary" : "text-secondary",
              )}
            >
              Batch create
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
            {error}
          </p>
        )}

        {isEdit || mode === "single" ? (
          <>
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-primary">
                Table number (alphanumeric)
              </label>
              <input
                type="text"
                value={tableNumber}
                placeholder="e.g. T-01, A1, VIP-2"
                onChange={(e) => setTableNumber(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 px-3.5 uppercase")}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-primary">
                Friendly label (optional)
              </label>
              <input
                type="text"
                value={label}
                placeholder="e.g. Window Booth"
                onChange={(e) => setLabel(e.target.value)}
                className={cx(inputBase, inputState(false), "h-11 px-3.5")}
              />
            </div>
          </>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">Prefix</label>
              <input
                type="text"
                value={prefix}
                placeholder="T-"
                onChange={(e) => setPrefix(e.target.value)}
                className={cx(inputBase, inputState(false), "h-10 px-3 uppercase")}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">Start #</label>
              <input
                type="number"
                min={1}
                value={startNumber}
                onChange={(e) => setStartNumber(e.target.value)}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-primary">Count</label>
              <input
                type="number"
                min={1}
                max={50}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className={cx(inputBase, inputState(false), "h-10 px-3")}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Floor / Area
            </label>
            <input
              type="text"
              value={area}
              placeholder="Main Hall, Rooftop…"
              onChange={(e) => setArea(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Seats
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            />
          </div>
        </div>

        {isEdit && (
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-primary">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={cx(inputBase, inputState(false), "h-11 px-3.5")}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s} className="bg-card text-primary">
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mt-1 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={saving}>
            {isEdit
              ? "Save changes"
              : mode === "bulk"
                ? `Create ${count || 0} tables`
                : "Create table"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
