/**
 * Platform credit (e.g. "by Root Technology") stamped on every QR card:
 * studio preview, printed sheets, designed PNG downloads and plain card
 * downloads. The text and on/off switch come from the super admin settings
 * (General → QR code credit) and arrive with GET /admin/tables.
 */
let credit = { enabled: false, text: "" };

export function setQrCredit(next) {
  const text = typeof next?.text === "string" ? next.text.trim().slice(0, 60) : "";
  credit = { enabled: Boolean(next?.enabled) && Boolean(text), text };
}

export function getQrCredit() {
  return credit;
}

/**
 * Draws the credit as a small pill centred at the bottom of a W×H canvas.
 * The white pill keeps it readable on any background colour or image.
 *
 * @param {number} unit  pixels per millimetre (designed cards) or a px size hint
 */
export function drawQrCredit(ctx, W, H, { fontPx, bottomPx } = {}) {
  if (!credit.enabled) return;
  const size = Math.max(9, Math.round(fontPx ?? Math.min(W, H) * 0.028));
  const bottom = bottomPx ?? Math.round(size * 0.9);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.font = `500 ${size}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const textW = Math.min(ctx.measureText(credit.text).width, W * 0.9);
  const padX = size * 0.7;
  const pillW = textW + padX * 2;
  const pillH = size * 1.6;
  const x = (W - pillW) / 2;
  const y = H - bottom - pillH;
  const r = pillH / 2;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + pillW, y, x + pillW, y + pillH, r);
  ctx.arcTo(x + pillW, y + pillH, x, y + pillH, r);
  ctx.arcTo(x, y + pillH, x, y, r);
  ctx.arcTo(x, y, x + pillW, y, r);
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
  ctx.fill();

  ctx.fillStyle = "#4b4b52";
  ctx.fillText(credit.text, W / 2, y + pillH / 2, W * 0.9);
  ctx.restore();
}
