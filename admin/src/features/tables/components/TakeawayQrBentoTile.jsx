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

export default function TakeawayQrBentoTile({
  takeawayTable,
  branchName,
  restaurantName,
  onCreateTakeaway,
  onPreviewQr,
  onPrint,
  className = "",
}) {
  const [qrSrc, setQrSrc] = useState("");
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!takeawayTable) {
      setQrSrc("");
      return undefined;
    }
    let cancelled = false;
    generateQrDataUrl(buildTableMenuUrl(takeawayTable), 180).then((url) => {
      if (!cancelled) setQrSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [takeawayTable]);

  const handleCreate = async () => {
    setCreating(true);
    try {
      await onCreateTakeaway();
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!takeawayTable) return;
    await navigator.clipboard?.writeText(buildTableMenuUrl(takeawayTable));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <DashboardCard className={cx("flex flex-col justify-between gap-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
            Takeaway Menu QR
          </p>
          <h2 className="mt-0.5 text-lg font-semibold text-primary">
            Counter &amp; Pickup QR
          </h2>
          <p className="mt-1 text-xs text-secondary">
            No table number needed. Customers scan to view menu for takeaway.
          </p>
        </div>
        <StatusBadge variant="accent">Takeaway</StatusBadge>
      </div>

      {!takeawayTable ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-subtle bg-card-2 p-4">
          <p className="text-xs text-secondary">
            {onCreateTakeaway
              ? `Generate a dedicated Takeaway QR code for ${branchName || "this branch"}.`
              : "Takeaway QR has not been generated yet. Ask your branch manager or owner to create it."}
          </p>
          {onCreateTakeaway && (
            <Button size="sm" loading={creating} onClick={handleCreate}>
              Generate Takeaway QR
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onPreviewQr?.(takeawayTable)}
            title="Click to enlarge Takeaway QR"
            aria-label="Open large Takeaway QR code"
            className="size-24 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-subtle bg-white p-1.5 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {qrSrc && (
              <img
                src={qrSrc}
                alt="Takeaway QR Code"
                className="size-full object-contain"
              />
            )}
          </button>
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() =>
                downloadSingleQr(takeawayTable, branchName, restaurantName)
              }
            >
              Download QR
            </Button>
            {onPrint && (
              <Button variant="secondary" size="sm" onClick={() => onPrint(takeawayTable)}>
                Print
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={handleCopy}>
              {copied ? "Copied link" : "Copy link"}
            </Button>
          </div>
        </div>
      )}
    </DashboardCard>
  );
}
