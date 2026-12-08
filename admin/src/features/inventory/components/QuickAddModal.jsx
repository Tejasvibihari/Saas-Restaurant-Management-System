import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";
import inventoryApi from "../api/inventoryApi";
import { QUICK_ADD_TEMPLATES, categoryEmoji, unitLabel } from "../inventoryConfig";
import { ModalHeader, Notice } from "./InventoryShared";

/** Tap common items to add them all at once. Stock starts at 0; use “Add” later. */
export default function QuickAddModal({ open, existingNames, branchParam, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} size="lg">
      {open && (
        <QuickAddBody existingNames={existingNames} branchParam={branchParam} onClose={onClose} onSaved={onSaved} />
      )}
    </Modal>
  );
}

function QuickAddBody({ existingNames, branchParam, onClose, onSaved }) {
  const existing = useMemo(
    () => new Set((existingNames || []).map((n) => n.trim().toLowerCase())),
    [existingNames],
  );
  const [picked, setPicked] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggle = (name) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const save = async () => {
    const items = QUICK_ADD_TEMPLATES.flatMap((g) => g.items).filter((i) => picked.has(i.name));
    if (items.length === 0) {
      setError("Tap at least one item.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await inventoryApi.bulkCreate({ ...branchParam, items });
      onSaved?.(
        `${res.created.length} item${res.created.length === 1 ? "" : "s"} added${
          res.skipped.length ? ` (${res.skipped.length} already existed)` : ""
        }. Now tap “Add” on each to enter how much you have.`,
      );
    } catch (err) {
      setError(err?.message || "Couldn't add items.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ModalHeader
        title="Quick add common items"
        subtitle="Tap everything your restaurant keeps. You can change names and amounts later."
        onClose={onClose}
        disabled={saving}
      />
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {error && <Notice tone="error">{error}</Notice>}
        {QUICK_ADD_TEMPLATES.map((group) => (
          <section key={group.group}>
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-primary">
              <span aria-hidden="true">{categoryEmoji(group.items[0]?.category)}</span>
              {group.group}
            </h3>
            <div className="flex flex-wrap gap-2">
              {group.items.map((it) => {
                const already = existing.has(it.name.toLowerCase());
                const active = picked.has(it.name);
                return (
                  <button
                    key={it.name}
                    type="button"
                    disabled={already}
                    onClick={() => toggle(it.name)}
                    className={cx(
                      "inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
                      already
                        ? "cursor-not-allowed border-subtle bg-card-2/40 text-secondary/60"
                        : active
                          ? "border-accent bg-accent text-white"
                          : "border-subtle bg-card-2 text-primary hover:bg-elevated",
                    )}
                  >
                    {active && <Icon name="check" className="size-4" />}
                    {it.name}
                    <span className={cx("text-[11px]", active ? "text-white/80" : "text-secondary")}>
                      {already ? "added" : unitLabel(it.unit)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-subtle px-5 py-4">
        <p className="text-xs text-secondary">{picked.size} selected</p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={picked.size === 0}>
            Add {picked.size || ""} item{picked.size === 1 ? "" : "s"}
          </Button>
        </div>
      </div>
    </div>
  );
}
