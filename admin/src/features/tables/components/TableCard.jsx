import { useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import DashboardCard from "../../../components/ui/DashboardCard";
import StatusBadge from "../../../components/ui/StatusBadge";
import cx from "../../../lib/cx";
import {
  buildTableMenuUrl,
  downloadSingleQr,
  generateQrDataUrl,
} from "../qrUtils";

const STATUS_VARIANTS = {
  available: "success",
  occupied: "warning",
  reserved: "accent",
  inactive: "neutral",
};

export default function TableCard({
  table,
  branchName,
  restaurantName,
  busy = false,
  selected = false,
  onToggleSelect,
  onPreviewQr,
  onPrint,
  onEdit,
  onDelete,
}) {
  const [qrSrc, setQrSrc] = useState("");

  useEffect(() => {
    let cancelled = false;
    generateQrDataUrl(buildTableMenuUrl(table), 180).then((url) => {
      if (!cancelled) setQrSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [table]);

  return (
    <DashboardCard
      className={cx(
        "flex flex-col gap-3.5 transition-all",
        selected && "border-accent/60 ring-2 ring-accent",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            checked={selected}
            aria-label={`Select table ${table.tableNumber}`}
            onChange={() => onToggleSelect?.(table.id)}
            className="size-4 accent-accent"
          />
          <div>
            <h3 className="text-base font-bold text-primary">
              Table {table.tableNumber}
            </h3>
            <p className="text-xs text-secondary">
              {table.area || "Main Hall"} · {table.capacity} seats
            </p>
          </div>
        </label>

        <StatusBadge variant={STATUS_VARIANTS[table.status] ?? "neutral"} dot>
          {table.status}
        </StatusBadge>
      </div>

      <div className="flex items-center gap-3.5 rounded-xl border border-subtle bg-card-2 p-3">
        <button
          type="button"
          onClick={() => onPreviewQr?.(table)}
          title="Click to enlarge QR code"
          aria-label={`Open large QR code for table ${table.tableNumber}`}
          className="size-20 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-subtle bg-white p-1 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {qrSrc && (
            <img
              src={qrSrc}
              alt={`QR code for table ${table.tableNumber}`}
              className="size-full object-contain"
            />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-primary">
            {table.label || "Dine-in QR Menu"}
          </p>
          <p className="mt-0.5 text-[11px] text-secondary">
            Scan to open menu at Table {table.tableNumber}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadSingleQr(table, branchName, restaurantName)}
            >
              Download QR
            </Button>
            {onPrint && (
              <Button
                variant="secondary"
                size="sm"
                title="Print this table's card with the saved print design"
                onClick={() => onPrint(table)}
              >
                Print
              </Button>
            )}
          </div>
        </div>
      </div>

      {(onEdit || onDelete) && (
        <div className="mt-auto flex items-center justify-end gap-2 border-t border-subtle pt-3">
          {onEdit && (
            <Button variant="ghost" size="sm" onClick={() => onEdit(table)}>
              Edit
            </Button>
          )}
          {onDelete && (
            <Button
              variant="danger"
              size="sm"
              loading={busy}
              onClick={() => onDelete(table)}
            >
              Delete
            </Button>
          )}
        </div>
      )}
    </DashboardCard>
  );
}
