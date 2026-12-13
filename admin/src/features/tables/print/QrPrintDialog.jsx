import { useMemo, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import cx from "../../../lib/cx";
import DesignThumb from "./DesignThumb";
import { downloadDesignedCards, getSheetLayout, printQrCards } from "./qrPrint";
import { getDesignDims, getTemplate, normalizeDesign } from "./qrDesignTemplates";

/**
 * Confirms what will be printed (which tables, which design, paper layout)
 * and sends the designed cards to the browser print dialog.
 */
export default function QrPrintDialog({
  tables,
  design: rawDesign,
  restaurantName,
  branchName,
  onClose,
  onEditDesign,
}) {
  const open = Array.isArray(tables) && tables.length > 0;
  const design = useMemo(() => normalizeDesign(rawDesign), [rawDesign]);
  const sheet = useMemo(() => getSheetLayout(design), [design]);
  const [layout, setLayout] = useState("single");
  const [cutLines, setCutLines] = useState(true);
  const [busy, setBusy] = useState(null); // "print" | "download" | null
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState("");

  if (!open) return null;

  const { w, h } = getDesignDims(design);
  const count = tables.length;
  const first = tables[0];
  const useSheet = layout === "sheet" && sheet && sheet.perPage > 1;
  const pages = useSheet ? Math.ceil(count / sheet.perPage) : count;

  const run = async (kind) => {
    setBusy(kind);
    setError("");
    setProgress({ done: 0, total: count });
    const onProgress = (done, total) => setProgress({ done, total });
    try {
      if (kind === "print") {
        await printQrCards({
          tables,
          design,
          restaurantName,
          branchName,
          layout: useSheet ? "sheet" : "single",
          cutLines,
          onProgress,
        });
      } else {
        await downloadDesignedCards({ tables, design, restaurantName, branchName, onProgress });
      }
    } catch (err) {
      setError(err?.message || "Something went wrong while preparing the cards.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} dismissible={!busy} size="lg">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-3.5">
        <div>
          <h3 className="text-sm font-bold text-primary">
            Print {count === 1 ? (first.orderType === "takeaway" ? "Takeaway QR card" : `Table ${first.tableNumber} card`) : `${count} QR cards`}
          </h3>
          <p className="text-[11px] text-secondary">
            {restaurantName} · {branchName}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={Boolean(busy)}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary disabled:opacity-40"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <div className="flex min-h-0 flex-col gap-5 overflow-y-auto p-5 sm:flex-row">
        <div className="flex shrink-0 flex-col items-center gap-2 rounded-xl border border-subtle bg-card-2 p-4">
          <DesignThumb
            design={design}
            table={first}
            restaurantName={restaurantName}
            branchName={branchName}
            width={design.orientation === "landscape" ? 220 : 160}
          />
          <p className="text-center text-[11px] text-secondary">
            {getTemplate(design.templateId).name} · {w.toFixed(0)}×{h.toFixed(0)} mm
          </p>
          {onEditDesign && (
            <Button variant="ghost" size="sm" onClick={onEditDesign} disabled={Boolean(busy)}>
              Edit design
            </Button>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="text-xs font-semibold text-primary">Paper layout</p>
          <LayoutOption
            active={!useSheet}
            onClick={() => setLayout("single")}
            title="One card per page"
            text={`Page size ${w.toFixed(0)}×${h.toFixed(0)} mm. Best for card/photo printers or a print shop.`}
          />
          <LayoutOption
            active={useSheet}
            disabled={!sheet || sheet.perPage < 2}
            onClick={() => setLayout("sheet")}
            title={sheet && sheet.perPage > 1 ? `${sheet.perPage} cards per A4 sheet` : "Several cards per A4 sheet"}
            text={
              sheet && sheet.perPage > 1
                ? `Prints on A4 ${sheet.paper} paper. Cut along the guides.`
                : "This card size is too big to fit more than one per A4 page."
            }
          />
          {useSheet && (
            <label className="flex items-center gap-2 text-xs text-primary">
              <input type="checkbox" checked={cutLines} onChange={(e) => setCutLines(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
              Show dashed cut guides
            </label>
          )}

          <div className="rounded-xl border border-subtle bg-card-2 px-3 py-2.5 text-[11px] text-secondary">
            {count} card{count === 1 ? "" : "s"} · {pages} page{pages === 1 ? "" : "s"}. In the print dialog set
            <strong className="text-primary"> Scale: 100% / Actual size</strong>, turn off headers &amp; footers and
            enable <strong className="text-primary">Background graphics</strong>.
          </div>

          {busy && (
            <div className="flex flex-col gap-1.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-card-2">
                <div
                  className="h-full rounded-full bg-accent transition-all"
                  style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
                />
              </div>
              <p className="text-[11px] text-secondary">
                Preparing cards… {progress.done}/{progress.total}
              </p>
            </div>
          )}
          {error && <p className="text-xs font-medium text-error">{error}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-subtle px-5 py-3.5">
        <Button variant="ghost" size="sm" onClick={onClose} disabled={Boolean(busy)}>
          Cancel
        </Button>
        <Button variant="secondary" size="sm" loading={busy === "download"} disabled={busy === "print"} onClick={() => run("download")}>
          Download PNG{count > 1 ? "s" : ""}
        </Button>
        <Button size="sm" loading={busy === "print"} disabled={busy === "download"} onClick={() => run("print")}>
          Print
        </Button>
      </div>
    </Modal>
  );
}

function LayoutOption({ active, disabled = false, onClick, title, text }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-accent bg-accent/10" : "border-subtle hover:bg-card-2",
      )}
    >
      <span
        className={cx(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2",
          active ? "border-accent" : "border-subtle",
        )}
      >
        {active && <span className="size-2 rounded-full bg-accent" />}
      </span>
      <span>
        <span className="block text-xs font-semibold text-primary">{title}</span>
        <span className="block text-[11px] text-secondary">{text}</span>
      </span>
    </button>
  );
}
