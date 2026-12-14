import JSZip from "jszip";
import QRCode from "qrcode";
import { drawQrCredit } from "./print/qrCredit";

const CUSTOMER_BASE = (
  import.meta.env.VITE_CUSTOMER_URL ||
  import.meta.env.VITE_CUSTOMER_APP_URL ||
  "http://localhost:5175"
).trim();

export function getCustomerBaseUrl() {
  return CUSTOMER_BASE.replace(/\/$/, "");
}

export function buildTableMenuUrl(table) {
  const params = new URLSearchParams({
    branch: String(table.branchId),
    type: table.orderType,
    table: table.tableNumber,
    token: table.qrToken,
  });
  return `${getCustomerBaseUrl()}/menu?${params.toString()}`;
}

export async function generateQrDataUrl(url, size = 240) {
  return QRCode.toDataURL(url, {
    width: size,
    margin: 2,
    color: { dark: "#111111", light: "#ffffff" },
    errorCorrectionLevel: "M",
  });
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Renders a printable PNG card (600x760) with brand/branch name, table number,
 * and scannable QR code.
 */
export async function renderQrCardBlob(table, branchName, restaurantName) {
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 760;
  const ctx = canvas.getContext("2d");

  // White card background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top accent bar
  ctx.fillStyle = "#165823";
  ctx.fillRect(0, 0, canvas.width, 18);

  // Restaurant & branch name
  ctx.fillStyle = "#1d1d1f";
  ctx.textAlign = "center";
  ctx.font = "bold 30px Inter, system-ui, sans-serif";
  ctx.fillText(restaurantName || "Restaurant Menu", 300, 74);

  ctx.fillStyle = "#6b6b70";
  ctx.font = "500 20px Inter, system-ui, sans-serif";
  ctx.fillText(branchName || "Main Branch", 300, 108);

  // Order type pill
  const isTakeaway = table.orderType === "takeaway";
  ctx.fillStyle = isTakeaway ? "#eef6ee" : "#f2f4f7";
  ctx.fillRect(210, 128, 180, 34);
  ctx.fillStyle = isTakeaway ? "#165823" : "#1d1d1f";
  ctx.font = "bold 16px Inter, system-ui, sans-serif";
  ctx.fillText(isTakeaway ? "TAKEAWAY" : "DINE-IN", 300, 151);

  // QR code canvas
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, buildTableMenuUrl(table), {
    width: 380,
    margin: 2,
    color: { dark: "#111111", light: "#ffffff" },
    errorCorrectionLevel: "M",
  });
  ctx.drawImage(qrCanvas, 110, 184, 380, 380);

  // Table number / Takeaway title
  ctx.fillStyle = "#1d1d1f";
  ctx.font = "bold 44px Inter, system-ui, sans-serif";
  ctx.fillText(
    isTakeaway ? "TAKEAWAY" : `TABLE ${table.tableNumber}`,
    300,
    622,
  );

  if (!isTakeaway && table.area) {
    ctx.fillStyle = "#6b6b70";
    ctx.font = "500 20px Inter, system-ui, sans-serif";
    ctx.fillText(table.area, 300, 656);
  }

  ctx.fillStyle = "#165823";
  ctx.font = "600 20px Inter, system-ui, sans-serif";
  ctx.fillText("Scan to view menu & order", 300, 712);

  drawQrCredit(ctx, canvas.width, canvas.height, { fontPx: 14, bottomPx: 8 });

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

export async function downloadSingleQr(table, branchName, restaurantName) {
  const blob = await renderQrCardBlob(table, branchName, restaurantName);
  if (!blob) return;
  const safeNum = String(table.tableNumber).replace(/[^a-zA-Z0-9_-]/g, "_");
  const filename =
    table.orderType === "takeaway" ? "takeaway-qr.png" : `table-${safeNum}-qr.png`;
  triggerBlobDownload(blob, filename);
}

export async function downloadQrZip(
  tables,
  branchName,
  restaurantName,
  zipFilename = "table-qr-codes.zip",
) {
  if (!Array.isArray(tables) || tables.length === 0) return;
  if (tables.length === 1) {
    await downloadSingleQr(tables[0], branchName, restaurantName);
    return;
  }

  const zip = new JSZip();
  for (const table of tables) {
    const blob = await renderQrCardBlob(table, branchName, restaurantName);
    if (!blob) continue;
    const safeNum = String(table.tableNumber).replace(/[^a-zA-Z0-9_-]/g, "_");
    const name =
      table.orderType === "takeaway" ? "takeaway-qr.png" : `table-${safeNum}-qr.png`;
    zip.file(name, blob);
  }

  const content = await zip.generateAsync({ type: "blob" });
  triggerBlobDownload(content, zipFilename);
}
