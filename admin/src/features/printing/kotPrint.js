import { readStorage, writeStorage } from "../../lib/storage";
import { getKotSettings } from "./kotSettings";

/* ------------------------------------------------------------------ */
/* KOT layout                                                          */
/* ------------------------------------------------------------------ */

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatTime(value) {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const TYPE_LABEL = { dine_in: "DINE-IN", takeaway: "TAKEAWAY", delivery: "DELIVERY" };

/**
 * Builds one KOT as a full HTML document sized for a thermal roll.
 * kind: "new" | "addon" | "reprint" | "test"
 */
export function buildKotHtml(order, items, { kind = "new", paper = "80" } = {}) {
  const narrow = String(paper) === "58";
  const pageMm = narrow ? 58 : 80;
  const bodyMm = narrow ? 48 : 72;
  const base = narrow ? 11 : 12;

  const title =
    kind === "addon" ? "ADD-ON KOT" : kind === "reprint" ? "KOT (REPRINT)" : kind === "test" ? "TEST KOT" : "KOT";
  const where =
    order.orderType === "dine_in"
      ? `TABLE ${esc(order.tableNumber || "-")}`
      : TYPE_LABEL[order.orderType] || "ORDER";
  const totalQty = items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);

  const rows = items
    .map((it) => {
      const extras = (it.customizations ?? [])
        .filter((c) => c?.optionNames?.length)
        .map((c) => `<div class="mod">+ ${esc(c.groupName ? `${c.groupName}: ` : "")}${esc(c.optionNames.join(", "))}</div>`)
        .join("");
      const note = it.notes ? `<div class="mod">* ${esc(it.notes)}</div>` : "";
      const variant = it.variantName ? ` (${esc(it.variantName)})` : "";
      return `<tr><td class="qty">${esc(it.quantity)} x</td><td class="name">${esc(it.name)}${variant}${extras}${note}</td></tr>`;
    })
    .join("");

  const sub = [order.invoice?.restaurantName, order.invoice?.branchName].filter(Boolean).map(esc).join(" · ");

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${title} ${esc(order.orderNumber || "")}</title>
<style>
  @page { size: ${pageMm}mm auto; margin: 2mm; }
  * { box-sizing: border-box; }
  body { margin: 0 auto; width: ${bodyMm}mm; color: #000; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: ${base}px; line-height: 1.35; }
  .c { text-align: center; }
  .title { font-size: ${base + 6}px; font-weight: 800; letter-spacing: 1px; }
  .where { font-size: ${base + 8}px; font-weight: 800; margin: 2px 0; }
  .muted { font-size: ${base - 1}px; }
  .hr { border-top: 1px dashed #000; margin: 5px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 2px 0; font-size: ${base + 1}px; font-weight: 700; }
  td.qty { width: 1%; white-space: nowrap; padding-right: 6px; }
  .mod { font-weight: 400; font-size: ${base - 1}px; }
  .note { border: 1px solid #000; padding: 3px 4px; margin-top: 4px; font-weight: 700; }
</style></head>
<body>
  <div class="c title">${title}</div>
  ${sub ? `<div class="c muted">${sub}</div>` : ""}
  <div class="c where">${where}</div>
  <div class="c muted">#${esc(order.orderNumber || "")} · ${esc(formatTime(kind === "addon" ? new Date() : order.createdAt))}</div>
  ${order.customerName ? `<div class="c muted">${esc(order.customerName)}</div>` : ""}
  <div class="hr"></div>
  <table>${rows}</table>
  <div class="hr"></div>
  <div class="muted">Items: ${items.length} · Qty: ${totalQty}</div>
  ${order.customerNote && kind !== "addon" ? `<div class="note">Note: ${esc(order.customerNote)}</div>` : ""}
  <div class="c muted" style="margin-top:6px">--- ${esc(formatTime(new Date()))} ---</div>
</body></html>`;
}

/* ------------------------------------------------------------------ */
/* Printing (hidden iframe, one job at a time)                         */
/* ------------------------------------------------------------------ */

let queue = Promise.resolve();

function printDocument(html) {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
    document.body.appendChild(frame);

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      setTimeout(() => frame.remove(), 500);
      resolve();
    };

    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      try {
        frame.contentWindow.addEventListener("afterprint", done, { once: true });
        frame.contentWindow.focus();
        // Silent with Chrome/Edge --kiosk-printing; otherwise the print dialog opens.
        frame.contentWindow.print();
      } catch {
        /* ignore */
      }
      // Safety net in case "afterprint" never fires.
      setTimeout(done, 3000);
    }, 250);
  });
}

/** Queues a KOT print (copies from settings). Resolves when spooled. */
export function printKot(order, items, options = {}) {
  const settings = getKotSettings();
  const list = items ?? order.items ?? [];
  if (!list.length) return Promise.resolve();
  const html = buildKotHtml(order, list, { paper: settings.paper, ...options });
  const copies = options.copies ?? settings.copies;
  for (let i = 0; i < copies; i += 1) {
    queue = queue.then(() => printDocument(html));
  }
  return queue;
}

export function printTestKot() {
  return printKot(
    {
      orderNumber: "TEST-001",
      orderType: "dine_in",
      tableNumber: "T-1",
      createdAt: new Date().toISOString(),
      customerNote: "This is a test print.",
    },
    [
      { name: "Paneer Tikka", quantity: 2, variantName: "Full", customizations: [{ groupName: "Spice", optionNames: ["Medium"] }] },
      { name: "Butter Naan", quantity: 4, notes: "Well done" },
    ],
    { kind: "test", copies: 1 },
  );
}

/* ------------------------------------------------------------------ */
/* Printed-items record (so nothing prints twice, even after refresh)  */
/* ------------------------------------------------------------------ */

const LEDGER_KEY = "rms-kot-ledger";
const KEEP_MS = 2 * 24 * 60 * 60 * 1000;

export function itemKey(item, index) {
  return String(item._id || item.id || `${index}:${item.name}:${item.addedAt || ""}`);
}

export function readLedger() {
  try {
    return JSON.parse(readStorage(LEDGER_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

export function writeLedger(ledger) {
  const now = Date.now();
  for (const [id, entry] of Object.entries(ledger)) {
    if (!entry?.at || now - entry.at > KEEP_MS) delete ledger[id];
  }
  writeStorage(LEDGER_KEY, JSON.stringify(ledger));
}

/** Marks an order's current items as printed (used after a manual print too). */
export function markOrderPrinted(order) {
  const ledger = readLedger();
  ledger[String(order.id || order._id)] = {
    items: (order.items ?? []).map(itemKey),
    at: Date.now(),
  };
  writeLedger(ledger);
}
