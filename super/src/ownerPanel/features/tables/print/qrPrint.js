import JSZip from "jszip";
import { canvasToBlob, renderDesignToCanvas } from "./qrDesignRenderer";
import { getDesignDims, normalizeDesign } from "./qrDesignTemplates";

const PRINT_DPI = 300;
const PX_PER_MM = PRINT_DPI / 25.4;
const A4 = { w: 210, h: 297 };
const SHEET_MARGIN = 7;
const SHEET_GAP = 4;

/** How many cards fit on one A4 sheet (tries portrait and landscape paper). */
export function getSheetLayout(design) {
  const { w, h } = getDesignDims(design);
  const fit = (pw, ph) => {
    const cols = Math.floor((pw - SHEET_MARGIN * 2 + SHEET_GAP) / (w + SHEET_GAP));
    const rows = Math.floor((ph - SHEET_MARGIN * 2 + SHEET_GAP) / (h + SHEET_GAP));
    return { cols, rows, perPage: Math.max(0, cols) * Math.max(0, rows), pw, ph };
  };
  const portrait = fit(A4.w, A4.h);
  const landscape = fit(A4.h, A4.w);
  const best = landscape.perPage > portrait.perPage ? { ...landscape, paper: "landscape" } : { ...portrait, paper: "portrait" };
  return best.perPage > 0 ? best : null;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/**
 * Renders every table with the design and opens the browser print dialog.
 *
 * @param {object} p
 * @param {object[]} p.tables
 * @param {object} p.design
 * @param {string} p.restaurantName
 * @param {string} p.branchName
 * @param {"single"|"sheet"} [p.layout] one card per page, or tiled on A4
 * @param {boolean} [p.cutLines] dashed cut guides around each card (sheet layout)
 * @param {(done:number,total:number)=>void} [p.onProgress]
 */
export async function printQrCards({
  tables,
  design: rawDesign,
  restaurantName,
  branchName,
  layout = "single",
  cutLines = true,
  onProgress,
}) {
  if (!Array.isArray(tables) || tables.length === 0) return;
  const design = normalizeDesign(rawDesign);
  const { w, h } = getDesignDims(design);

  const urls = [];
  const canvas = document.createElement("canvas");
  try {
    for (let i = 0; i < tables.length; i += 1) {
      await renderDesignToCanvas(canvas, design, {
        table: tables[i],
        restaurantName,
        branchName,
        pxPerMm: PX_PER_MM,
      });
      const blob = await canvasToBlob(canvas, "image/png");
      if (blob) urls.push({ url: URL.createObjectURL(blob), table: tables[i] });
      onProgress?.(i + 1, tables.length);
      // let the UI breathe between large renders
      await new Promise((r) => setTimeout(r, 0));
    }
  } catch (err) {
    urls.forEach((u) => URL.revokeObjectURL(u.url));
    if (err?.name === "SecurityError") {
      throw new Error("An uploaded image could not be used for printing (blocked by the browser). Re-upload the logo/image and try again.");
    }
    throw err;
  }

  const sheet = layout === "sheet" ? getSheetLayout(design) : null;
  const alt = (t) => escapeHtml(t.orderType === "takeaway" ? "Takeaway QR" : `Table ${t.tableNumber} QR`);
  let pageCss;
  let body;

  if (sheet) {
    const usedW = sheet.cols * w + (sheet.cols - 1) * SHEET_GAP;
    const usedH = sheet.rows * h + (sheet.rows - 1) * SHEET_GAP;
    const offX = (sheet.pw - usedW) / 2;
    const offY = (sheet.ph - usedH) / 2;
    pageCss = `@page { size: A4 ${sheet.paper}; margin: 0; }
      .page { position: relative; width: ${sheet.pw}mm; height: ${sheet.ph}mm; page-break-after: always; break-after: page; overflow: hidden; }
      .page:last-child { page-break-after: auto; break-after: auto; }
      .card { position: absolute; width: ${w}mm; height: ${h}mm; }
      .card img { display: block; width: 100%; height: 100%; }
      ${cutLines ? ".card::after { content: ''; position: absolute; inset: -0.6mm; border: 0.2mm dashed #9a9a9a; pointer-events: none; }" : ""}`;
    const pages = [];
    for (let p = 0; p < urls.length; p += sheet.perPage) {
      const cards = urls.slice(p, p + sheet.perPage).map((u, idx) => {
        const col = idx % sheet.cols;
        const row = Math.floor(idx / sheet.cols);
        return `<div class="card" style="left:${offX + col * (w + SHEET_GAP)}mm;top:${offY + row * (h + SHEET_GAP)}mm"><img src="${u.url}" alt="${alt(u.table)}"></div>`;
      });
      pages.push(`<div class="page">${cards.join("")}</div>`);
    }
    body = pages.join("");
  } else {
    pageCss = `@page { size: ${w}mm ${h}mm; margin: 0; }
      .page { width: ${w}mm; height: ${h}mm; page-break-after: always; break-after: page; overflow: hidden; }
      .page:last-child { page-break-after: auto; break-after: auto; }
      .page img { display: block; width: 100%; height: 100%; }`;
    body = urls.map((u) => `<div class="page"><img src="${u.url}" alt="${alt(u.table)}"></div>`).join("");
  }

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(branchName || "Table")} QR cards</title>
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; background: #fff; }
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      ${pageCss}
    </style></head><body>${body}</body></html>`;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.appendChild(iframe);

  const cleanup = () => {
    urls.forEach((u) => URL.revokeObjectURL(u.url));
    iframe.remove();
  };

  const doc = iframe.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();

  const imgs = [...doc.images];
  await Promise.all(
    imgs.map((img) => (img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; }))),
  );

  const win = iframe.contentWindow;
  let cleaned = false;
  const once = () => {
    if (cleaned) return;
    cleaned = true;
    // give the print spooler a moment before releasing image memory
    setTimeout(cleanup, 1000);
  };
  win.addEventListener("afterprint", once);
  setTimeout(once, 10 * 60 * 1000);
  win.focus();
  win.print();
}

/** Downloads the designed cards as PNG (single) or a ZIP of PNGs. */
export async function downloadDesignedCards({ tables, design: rawDesign, restaurantName, branchName, onProgress }) {
  if (!Array.isArray(tables) || tables.length === 0) return;
  const design = normalizeDesign(rawDesign);
  const canvas = document.createElement("canvas");
  const files = [];
  for (let i = 0; i < tables.length; i += 1) {
    const t = tables[i];
    await renderDesignToCanvas(canvas, design, { table: t, restaurantName, branchName, pxPerMm: PX_PER_MM });
    const blob = await canvasToBlob(canvas, "image/png");
    const safe = String(t.tableNumber ?? "").replace(/[^a-zA-Z0-9_-]/g, "_");
    if (blob) files.push({ name: t.orderType === "takeaway" ? "takeaway-card.png" : `table-${safe}-card.png`, blob });
    onProgress?.(i + 1, tables.length);
  }
  const save = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  if (files.length === 1) {
    save(files[0].blob, files[0].name);
    return;
  }
  const zip = new JSZip();
  files.forEach((f) => zip.file(f.name, f.blob));
  const content = await zip.generateAsync({ type: "blob" });
  const slug = String(branchName || "branch").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  save(content, `${slug}-table-cards.zip`);
}
