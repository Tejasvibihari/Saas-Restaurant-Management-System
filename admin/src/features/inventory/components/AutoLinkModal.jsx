import { useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import Spinner from "../../../components/ui/Spinner";
import StatusBadge from "../../../components/ui/StatusBadge";
import inventoryApi from "../api/inventoryApi";
import { EmptyState, ModalHeader, Notice } from "./InventoryShared";

const CONFIDENCE = {
  high: { label: "Sure match", variant: "success" },
  medium: { label: "Likely match", variant: "accent" },
  low: { label: "Please check", variant: "warning" },
};

/**
 * Finds stock items whose name matches a dish (e.g. "Water Bottle 1L" ↔ "Mineral Water · 1L")
 * and links them in one tap — no recipe typing needed for packed items.
 */
export default function AutoLinkModal({ open, branchParam, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} size="lg">
      {open && <AutoLinkBody branchParam={branchParam} onClose={onClose} onSaved={onSaved} />}
    </Modal>
  );
}

function AutoLinkBody({ branchParam, onClose, onSaved }) {
  const [suggestions, setSuggestions] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    inventoryApi
      .linkSuggestions(branchParam)
      .then((res) => {
        if (cancelled) return;
        const list = res.suggestions || [];
        setSuggestions(list);
        setSelected(new Set(list.map((s, i) => (s.confidence !== "low" ? i : null)).filter((i) => i !== null)));
      })
      .catch((err) => !cancelled && setError(err?.message || "Couldn't find matches."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);

  const toggle = (i) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const apply = async () => {
    const links = suggestions.filter((_, i) => selected.has(i));
    if (links.length === 0) {
      setError("Tick at least one match.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await inventoryApi.applyAutoLinks(links);
      onSaved?.(`${res.applied} item${res.applied === 1 ? "" : "s"} linked. They will now reduce automatically with orders.`, res.menuSync);
    } catch (err) {
      setError(err?.message || "Couldn't link items.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ModalHeader
        title="Smart link to menu"
        subtitle="We matched your stock items with dishes that have the same name. Tick the ones that are right."
        onClose={onClose}
        disabled={saving}
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {error && <Notice tone="error" className="mb-3">{error}</Notice>}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-secondary">
            <Spinner /> Looking for matches…
          </div>
        ) : suggestions.length === 0 ? (
          <EmptyState icon="link" title="Nothing new to link">
            Every packed item is already linked, or no dish has a matching name. You can still link any item by hand
            from its “⋯” menu.
          </EmptyState>
        ) : (
          <ul className="space-y-2">
            {suggestions.map((s, i) => {
              const conf = CONFIDENCE[s.confidence] ?? CONFIDENCE.low;
              return (
                <li key={`${s.inventoryItemId}-${s.menuItemId}-${s.variantName}`}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-subtle bg-card-2/40 p-3 transition-colors has-[:checked]:border-accent/50 has-[:checked]:bg-accent/5">
                    <input
                      type="checkbox"
                      checked={selected.has(i)}
                      onChange={() => toggle(i)}
                      className="size-5 shrink-0 accent-[var(--color-accent)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold text-primary">
                        {s.inventoryName}
                        <Icon name="arrowRight" className="size-3.5 text-secondary" />
                        {s.menuName}
                        {s.variantName && <span className="font-normal text-secondary">({s.variantName})</span>}
                      </span>
                      <span className="block text-[11px] text-secondary">
                        Each order of this dish will remove {s.quantityPerUnit} {s.unit} from stock.
                      </span>
                    </span>
                    <StatusBadge variant={conf.variant}>{conf.label}</StatusBadge>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t border-subtle px-5 py-4">
        <Button variant="ghost" onClick={onClose} disabled={saving}>
          {suggestions.length === 0 ? "Close" : "Cancel"}
        </Button>
        {suggestions.length > 0 && (
          <Button onClick={apply} loading={saving}>
            Link {selected.size} item{selected.size === 1 ? "" : "s"}
          </Button>
        )}
      </div>
    </div>
  );
}
