import { useEffect, useState } from "react";
import Button from "../../../components/ui/Button";
import Icon from "../../../components/ui/Icon";
import Modal from "../../../components/ui/Modal";
import {
  buildTableMenuUrl,
  downloadSingleQr,
  generateQrDataUrl,
} from "../qrUtils";

export default function QrPreviewModal({
  table,
  branchName,
  restaurantName,
  onClose,
  onPrint,
}) {
  const [qrSrc, setQrSrc] = useState("");

  useEffect(() => {
    if (!table) {
      setQrSrc("");
      return undefined;
    }
    let cancelled = false;
    generateQrDataUrl(buildTableMenuUrl(table), 520).then((url) => {
      if (!cancelled) setQrSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [table]);

  if (!table) return null;

  const isTakeaway = table.orderType === "takeaway";
  const title = isTakeaway ? "Takeaway Menu QR" : `Table ${table.tableNumber}`;

  return (
    <Modal open={Boolean(table)} onClose={onClose} size="sm">
      <div className="flex items-center justify-between border-b border-subtle px-5 py-3.5">
        <div>
          <h3 className="text-sm font-bold text-primary">{title}</h3>
          <p className="text-[11px] text-secondary">
            {restaurantName} · {branchName}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-card-2 hover:text-primary"
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <div className="flex flex-col items-center gap-4 p-6">
        <div className="w-full max-w-[300px] aspect-square overflow-hidden rounded-2xl border border-subtle bg-white p-3 shadow-sm">
          {qrSrc && (
            <img
              src={qrSrc}
              alt={`${title} QR Code`}
              className="size-full object-contain"
            />
          )}
        </div>
        <p className="text-center text-xs text-secondary">
          {isTakeaway
            ? "Scan to view menu and place a takeaway order."
            : `Scan to view menu at ${title}${table.area ? ` (${table.area})` : ""}.`}
        </p>
        <div className="flex w-full justify-center gap-2">
          <Button
            size="sm"
            onClick={() => downloadSingleQr(table, branchName, restaurantName)}
          >
            Download QR
          </Button>
          {onPrint && (
            <Button variant="secondary" size="sm" onClick={() => onPrint(table)}>
              Print card
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
