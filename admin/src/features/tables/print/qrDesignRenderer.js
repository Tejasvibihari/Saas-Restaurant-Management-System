import QRCode from "qrcode";
import { resolveMediaUrl } from "../../../lib/apiClient";
import { buildTableMenuUrl } from "../qrUtils";
import { drawDesignIcon } from "./qrDesignIcons";
import { drawQrCredit } from "./qrCredit";
import {
  FONT_OPTIONS,
  GOOGLE_FONTS_HREF,
  buildTokenData,
  getDesignDims,
  resolveTokens,
} from "./qrDesignTemplates";

/* ------------------------------------------------------------------ */
/* Fonts & images                                                     */
/* ------------------------------------------------------------------ */

const FONT_LINK_ID = "qr-studio-fonts";
const fontLoads = new Map();

export function injectDesignFonts() {
  if (typeof document === "undefined") return;
  if (document.getElementById(FONT_LINK_ID)) return;
  const link = document.createElement("link");
  link.id = FONT_LINK_ID;
  link.rel = "stylesheet";
  link.href = GOOGLE_FONTS_HREF;
  document.head.appendChild(link);
}

export function fontStack(family) {
  const opt = FONT_OPTIONS.find((f) => f.family === family);
  return `"${family || "Poppins"}", ${opt?.fallback ?? "system-ui, sans-serif"}`;
}

async function ensureFonts(design) {
  if (typeof document === "undefined" || !document.fonts) return;
  injectDesignFonts();
  const specs = new Set();
  for (const el of design.elements ?? []) {
    if (el.type !== "text" || el.hidden) continue;
    specs.add(`${el.italic ? "italic " : ""}${el.weight || 400} 32px "${el.font || "Poppins"}"`);
  }
  const waits = [...specs].map((spec) => {
    if (!fontLoads.has(spec)) {
      fontLoads.set(
        spec,
        Promise.race([
          document.fonts.load(spec).catch(() => null),
          new Promise((r) => setTimeout(r, 3500)),
        ]),
      );
    }
    return fontLoads.get(spec);
  });
  await Promise.all(waits);
}

const imageCache = new Map();

export function loadDesignImage(src) {
  const url = resolveMediaUrl(src);
  if (!url) return Promise.resolve(null);
  if (imageCache.has(url)) return imageCache.get(url);
  const promise = new Promise((resolve) => {
    const img = new Image();
    if (!url.startsWith("data:") && !url.startsWith("blob:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageCache.delete(url);
      resolve(null);
    };
    img.src = url;
  });
  imageCache.set(url, promise);
  return promise;
}

async function loadImages(design) {
  const sources = new Set();
  if (design.logoUrl) sources.add(design.logoUrl);
  if (design.background?.imageUrl) sources.add(design.background.imageUrl);
  for (const el of design.elements ?? []) {
    if (el.type === "image" && el.src) sources.add(el.src);
  }
  const entries = await Promise.all(
    [...sources].map(async (src) => [src, await loadDesignImage(src)]),
  );
  return new Map(entries);
}

/* ------------------------------------------------------------------ */
/* Drawing primitives                                                 */
/* ------------------------------------------------------------------ */

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawImageFit(ctx, img, x, y, w, h, fit = "contain") {
  const ir = img.naturalWidth / img.naturalHeight || 1;
  const br = w / h;
  let dw = w;
  let dh = h;
  if ((fit === "cover") === ir > br) {
    dh = h;
    dw = h * ir;
  } else {
    dw = w;
    dh = w / ir;
  }
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawBackground(ctx, design, W, H, images) {
  const b = design.background ?? {};
  if (b.type === "gradient") {
    const ang = ((Number(b.angle) || 180) - 90) * (Math.PI / 180);
    const cx = W / 2;
    const cy = H / 2;
    const len = Math.abs(W * Math.cos(ang)) / 2 + Math.abs(H * Math.sin(ang)) / 2;
    const g = ctx.createLinearGradient(
      cx - Math.cos(ang) * len,
      cy - Math.sin(ang) * len,
      cx + Math.cos(ang) * len,
      cy + Math.sin(ang) * len,
    );
    g.addColorStop(0, b.color || "#ffffff");
    g.addColorStop(1, b.color2 || b.color || "#ffffff");
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = b.color || "#ffffff";
  }
  ctx.fillRect(0, 0, W, H);

  const img = b.imageUrl ? images.get(b.imageUrl) : null;
  if (img) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, Number(b.imageOpacity ?? 1)));
    drawImageFit(ctx, img, 0, 0, W, H, b.imageFit === "contain" ? "contain" : "cover");
    ctx.restore();
  }

  if (b.pattern && b.pattern !== "none") {
    const M = Math.min(W, H);
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, Number(b.patternOpacity ?? 0.08)));
    ctx.fillStyle = b.patternColor || "#000000";
    ctx.strokeStyle = b.patternColor || "#000000";
    if (b.pattern === "dots") {
      const step = M * 0.055;
      const r = step * 0.14;
      for (let y = step / 2; y < H; y += step) {
        for (let x = step / 2; x < W; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (b.pattern === "grid") {
      const step = M * 0.07;
      ctx.lineWidth = Math.max(1, M * 0.002);
      ctx.beginPath();
      for (let x = step; x < W; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = step; y < H; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();
    } else if (b.pattern === "stripes") {
      const step = M * 0.05;
      ctx.lineWidth = step * 0.3;
      ctx.beginPath();
      for (let x = -H; x < W + H; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x + H, H);
      }
      ctx.stroke();
    } else if (b.pattern === "icons") {
      const step = M * 0.17;
      const size = M * 0.085;
      let row = 0;
      for (let y = step / 2; y < H + step; y += step * 0.85) {
        const offset = row % 2 ? step / 2 : 0;
        for (let x = offset; x < W + step; x += step) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(((row + Math.round(x / step)) % 2 ? 1 : -1) * 0.26);
          drawDesignIcon(ctx, b.patternIcon || "star", 0, 0, size, {
            color: b.patternColor || "#000000",
          });
          ctx.restore();
        }
        row += 1;
      }
    } else if (b.pattern === "confetti") {
      const rand = seededRandom(97);
      const n = 70;
      for (let i = 0; i < n; i += 1) {
        const x = rand() * W;
        const y = rand() * H;
        const s = M * (0.008 + rand() * 0.014);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rand() * Math.PI);
        if (i % 3 === 0) {
          ctx.beginPath();
          ctx.arc(0, 0, s, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-s, -s * 0.4, s * 2, s * 0.8);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

function drawBorder(ctx, design, W, H, mm) {
  const b = design.border ?? {};
  const width = (Number(b.width) || 0) * mm;
  if (width <= 0) return;
  const inset = (Number(b.inset) || 0) * mm + width / 2;
  const radius = (Number(b.radius) || 0) * mm;
  ctx.save();
  ctx.strokeStyle = b.color || "#000000";
  ctx.lineWidth = width;
  if (b.style === "dashed") ctx.setLineDash([width * 4, width * 2.5]);
  roundRectPath(ctx, inset, inset, W - inset * 2, H - inset * 2, radius);
  ctx.stroke();
  if (b.style === "double") {
    const gap = width * 2.5;
    roundRectPath(ctx, inset + gap, inset + gap, W - (inset + gap) * 2, H - (inset + gap) * 2, Math.max(0, radius - gap));
    ctx.lineWidth = width * 0.6;
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------------------------- Text ---------------------------- */

function wrapText(ctx, text, maxW) {
  const lines = [];
  let overflow = false;
  for (const para of text.split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let line = words[0];
    if (ctx.measureText(line).width > maxW) overflow = true;
    for (let i = 1; i < words.length; i += 1) {
      const test = `${line} ${words[i]}`;
      if (ctx.measureText(test).width <= maxW) {
        line = test;
      } else {
        lines.push(line);
        line = words[i];
        if (ctx.measureText(line).width > maxW) overflow = true;
      }
    }
    lines.push(line);
  }
  return { lines, overflow };
}

function drawText(ctx, el, bw, bh, M, data) {
  let str = resolveTokens(el.text, data);
  if (el.uppercase) str = str.toUpperCase();
  const hasBg = Boolean(el.bg);
  const padX = hasBg ? bh * 0.35 : 0;
  const maxW = Math.max(4, bw - padX * 2);
  const lineHeight = Number(el.lineHeight) || 1.12;
  const spacing = Number(el.letterSpacing) || 0;
  const canSpace = "letterSpacing" in ctx;

  if (hasBg) {
    ctx.fillStyle = el.bg;
    roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, (Math.min(bw, bh) / 2) * (el.bgRadius ?? 1));
    ctx.fill();
  }

  let fontPx = ((Number(el.size) || 5) / 100) * M;
  const minPx = fontPx * 0.3;
  let layout;
  for (let i = 0; i < 30; i += 1) {
    ctx.font = `${el.italic ? "italic " : ""}${el.weight || 400} ${fontPx}px ${fontStack(el.font)}`;
    if (canSpace) ctx.letterSpacing = `${spacing * fontPx}px`;
    layout = wrapText(ctx, str, maxW);
    const total = layout.lines.length * fontPx * lineHeight;
    if ((!layout.overflow && total <= bh * 1.04) || fontPx <= minPx) break;
    fontPx *= 0.93;
  }

  const total = layout.lines.length * fontPx * lineHeight;
  ctx.fillStyle = el.color || "#111111";
  ctx.textBaseline = "middle";
  const align = el.align || "center";
  ctx.textAlign = align;
  const x = align === "left" ? -bw / 2 + padX : align === "right" ? bw / 2 - padX : 0;
  // letterSpacing adds trailing space after the last glyph – compensate when centred
  const shift = canSpace && align === "center" ? (spacing * fontPx) / 2 : 0;
  let y = -total / 2 + (fontPx * lineHeight) / 2;
  for (const line of layout.lines) {
    ctx.fillText(line, x + shift, y);
    y += fontPx * lineHeight;
  }
  if (canSpace) ctx.letterSpacing = "0px";
}

/* ----------------------------- QR ----------------------------- */

const qrCache = new Map();

function getQr(url, level) {
  const key = `${level}|${url}`;
  if (!qrCache.has(key)) {
    if (qrCache.size > 400) qrCache.clear();
    qrCache.set(key, QRCode.create(url || " ", { errorCorrectionLevel: level }));
  }
  return qrCache.get(key);
}

function addRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawEye(ctx, style, x, y, cell, color) {
  const s7 = cell * 7;
  const c = { x: x + s7 / 2, y: y + s7 / 2 };
  ctx.fillStyle = color;
  ctx.beginPath();
  if (style === "circle") {
    ctx.arc(c.x, c.y, s7 / 2, 0, Math.PI * 2);
    ctx.moveTo(c.x + s7 / 2 - cell, c.y);
    ctx.arc(c.x, c.y, s7 / 2 - cell, 0, Math.PI * 2);
    ctx.fill("evenodd");
    ctx.beginPath();
    ctx.arc(c.x, c.y, cell * 1.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const rounded = style === "rounded";
  addRoundRect(ctx, x, y, s7, s7, rounded ? cell * 2 : 0);
  addRoundRect(ctx, x + cell, y + cell, cell * 5, cell * 5, rounded ? cell * 1.3 : 0);
  ctx.fill("evenodd");
  ctx.beginPath();
  addRoundRect(ctx, x + cell * 2, y + cell * 2, cell * 3, cell * 3, rounded ? cell * 0.9 : 0);
  ctx.fill();
}

function drawQr(ctx, el, bw, bh, url, logoImg) {
  const side = Math.min(bw, bh);
  const x0 = -side / 2;
  const y0 = -side / 2;
  const useLogo = Boolean(el.centerLogo && logoImg);
  const qr = getQr(url, useLogo ? "H" : "M");
  const n = qr.modules.size;
  const light = el.light || "#ffffff";
  const dark = el.dark || "#111111";
  const eyeColor = el.eyeColor || dark;
  const radius = (Number(el.radius) || 0) * side;
  const frameW = (Number(el.frameWidth) || 0) * side;

  if (light !== "transparent") {
    ctx.fillStyle = light;
    roundRectPath(ctx, x0, y0, side, side, radius);
    ctx.fill();
  }
  if (frameW > 0 && el.frameColor) {
    ctx.strokeStyle = el.frameColor;
    ctx.lineWidth = frameW;
    roundRectPath(ctx, x0 + frameW / 2, y0 + frameW / 2, side - frameW, side - frameW, Math.max(0, radius - frameW / 2));
    ctx.stroke();
  }

  const pad = Math.max(0.02, Number(el.padding ?? 0.07)) * side + frameW;
  const inner = side - pad * 2;
  const cell = inner / n;
  const ox = x0 + pad;
  const oy = y0 + pad;
  const isFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const style = el.moduleStyle || "square";

  ctx.fillStyle = dark;
  ctx.beginPath();
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (!qr.modules.get(r, c) || isFinder(r, c)) continue;
      const x = ox + c * cell;
      const y = oy + r * cell;
      if (style === "dots") {
        ctx.moveTo(x + cell * 0.92, y + cell / 2);
        ctx.arc(x + cell / 2, y + cell / 2, cell * 0.42, 0, Math.PI * 2);
      } else if (style === "rounded") {
        const rr = cell * 0.32;
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + cell, y, x + cell, y + cell, rr);
        ctx.arcTo(x + cell, y + cell, x, y + cell, rr);
        ctx.arcTo(x, y + cell, x, y, rr);
        ctx.arcTo(x, y, x + cell, y, rr);
        ctx.closePath();
      } else {
        ctx.rect(x, y, cell + 0.35, cell + 0.35);
      }
    }
  }
  ctx.fill();

  const eye = el.eyeStyle || "square";
  drawEye(ctx, eye, ox, oy, cell, eyeColor);
  drawEye(ctx, eye, ox + (n - 7) * cell, oy, cell, eyeColor);
  drawEye(ctx, eye, ox, oy + (n - 7) * cell, cell, eyeColor);

  if (useLogo) {
    const box = inner * 0.24;
    ctx.fillStyle = light === "transparent" ? "#ffffff" : light;
    roundRectPath(ctx, -box * 0.6, -box * 0.6, box * 1.2, box * 1.2, box * 0.18);
    ctx.fill();
    drawImageFit(ctx, logoImg, -box / 2, -box / 2, box, box, "contain");
  }
}

/* ---------------------------- Shapes ---------------------------- */

function drawShape(ctx, el, bw, bh, mm) {
  const x = -bw / 2;
  const y = -bh / 2;
  const fill = el.fill || "";
  const stroke = el.stroke || "";
  const lw = (Number(el.strokeWidth) || 0) * mm;
  const waves = Math.max(1, Math.min(8, Number(el.waves) || 2));

  ctx.beginPath();
  switch (el.shape) {
    case "ellipse":
      ctx.ellipse(0, 0, bw / 2, bh / 2, 0, 0, Math.PI * 2);
      break;
    case "pill":
      roundRectPath(ctx, x, y, bw, bh, Math.min(bw, bh) / 2);
      break;
    case "arch":
      ctx.moveTo(x, y + bh);
      ctx.lineTo(x, y + Math.min(bw / 2, bh));
      ctx.arc(0, y + Math.min(bw / 2, bh), bw / 2, Math.PI, 0);
      ctx.lineTo(x + bw, y + bh);
      ctx.closePath();
      break;
    case "wave":
    case "waveTop": {
      // amplitude relative to the card so wide bands don't swallow nearby text
      const amp = Math.min(bh * 0.3, mm * 4.5);
      const seg = bw / waves;
      const top = el.shape === "wave";
      const edge = top ? y + amp : y + bh - amp;
      ctx.moveTo(x, top ? y + bh : y);
      ctx.lineTo(x, edge);
      for (let i = 0; i < waves; i += 1) {
        const sx = x + seg * i;
        ctx.bezierCurveTo(sx + seg * 0.25, edge - amp, sx + seg * 0.25, edge - amp, sx + seg * 0.5, edge);
        ctx.bezierCurveTo(sx + seg * 0.75, edge + amp, sx + seg * 0.75, edge + amp, sx + seg, edge);
      }
      ctx.lineTo(x + bw, top ? y + bh : y);
      ctx.closePath();
      break;
    }
    case "line": {
      ctx.save();
      ctx.strokeStyle = stroke || fill || "#000000";
      ctx.lineWidth = Math.max(1, lw || mm * 0.3);
      ctx.lineCap = "round";
      if (el.dashed) ctx.setLineDash([ctx.lineWidth * 3, ctx.lineWidth * 2.5]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + bw, 0);
      ctx.stroke();
      ctx.restore();
      return;
    }
    default:
      roundRectPath(ctx, x, y, bw, bh, (Math.min(bw, bh) / 2) * (Number(el.radius) || 0));
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke && lw > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

/* ------------------------------------------------------------------ */
/* Public API                                                         */
/* ------------------------------------------------------------------ */

function drawPlaceholder(ctx, bw, bh, label, M) {
  ctx.save();
  ctx.strokeStyle = "rgba(120,120,130,0.8)";
  ctx.setLineDash([M * 0.012, M * 0.01]);
  ctx.lineWidth = Math.max(1, M * 0.003);
  ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
  ctx.fillStyle = "rgba(120,120,130,0.9)";
  ctx.font = `600 ${Math.max(9, Math.min(bh * 0.35, M * 0.035))}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

/**
 * Renders a design for one table onto `canvas`.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} design normalised design JSON
 * @param {object} opts
 *   table, restaurantName, branchName – data for tokens & QR link
 *   pxPerMm – output resolution (≈11.8 for 300 dpi print)
 *   showPlaceholders – draw a dashed "Logo" box when no logo is uploaded
 *   isStale – () => boolean, skip drawing if a newer render started
 */
export async function renderDesignToCanvas(canvas, design, opts = {}) {
  const {
    table = null,
    restaurantName = "",
    branchName = "",
    pxPerMm = 4,
    showPlaceholders = false,
    isStale,
  } = opts;

  const [, images] = await Promise.all([ensureFonts(design), loadImages(design)]);
  if (isStale?.()) return false;

  const { w: wMm, h: hMm } = getDesignDims(design);
  const W = Math.max(1, Math.round(wMm * pxPerMm));
  const H = Math.max(1, Math.round(hMm * pxPerMm));
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;

  const ctx = canvas.getContext("2d");
  const M = Math.min(W, H);
  const data = buildTokenData(table, restaurantName, branchName);
  const qrUrl = table
    ? buildTableMenuUrl(table)
    : `${buildTableMenuUrl({ branchId: "preview", orderType: "dine_in", tableNumber: "12", qrToken: "sample" })}`;
  const logoImg = design.logoUrl ? images.get(design.logoUrl) : null;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  const corner = (Number(design.cornerRadius) || 0) * pxPerMm;
  if (corner > 0) {
    roundRectPath(ctx, 0, 0, W, H, corner);
    ctx.clip();
  }

  drawBackground(ctx, design, W, H, images);

  for (const el of design.elements ?? []) {
    if (el.hidden) continue;
    const bw = (Number(el.w) || 0) * W;
    const bh = (Number(el.h) || 0) * H;
    if (bw <= 0 || bh <= 0) continue;
    const cx = (Number(el.x) || 0) * W + bw / 2;
    const cy = (Number(el.y) || 0) * H + bh / 2;

    ctx.save();
    ctx.translate(cx, cy);
    if (el.rotation) ctx.rotate((Number(el.rotation) * Math.PI) / 180);
    ctx.globalAlpha = Math.min(1, Math.max(0, Number(el.opacity ?? 1)));

    try {
      switch (el.type) {
        case "text":
          drawText(ctx, el, bw, bh, M, data);
          break;
        case "qr":
          drawQr(ctx, el, bw, bh, qrUrl, logoImg);
          break;
        case "icon": {
          const side = Math.min(bw, bh);
          drawDesignIcon(ctx, el.icon, 0, 0, side, {
            color: el.color,
            strokeWidth: Number(el.strokeWidth) || 1.6,
            filled: Boolean(el.filled),
          });
          break;
        }
        case "shape":
          drawShape(ctx, el, bw, bh, pxPerMm);
          break;
        case "logo":
        case "image": {
          const img = el.type === "logo" ? logoImg : images.get(el.src);
          if (img) {
            if (el.radius) {
              roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, (Math.min(bw, bh) / 2) * Number(el.radius));
              ctx.clip();
            }
            drawImageFit(ctx, img, -bw / 2, -bh / 2, bw, bh, el.fit === "cover" ? "cover" : "contain");
          } else if (showPlaceholders) {
            drawPlaceholder(ctx, bw, bh, el.type === "logo" ? "LOGO" : "IMAGE", M);
          }
          break;
        }
        default:
          break;
      }
    } catch (err) {
      console.warn("QR studio: failed to draw element", el.id, err);
    }
    ctx.restore();
  }

  drawBorder(ctx, design, W, H, pxPerMm);
  // Platform credit (super admin setting), ~2.2 mm text just above the bottom edge.
  const borderMm = (Number(design.border?.width) || 0) > 0
    ? (Number(design.border?.inset) || 0) + Number(design.border.width) * (design.border?.style === "double" ? 3.5 : 1)
    : 0;
  drawQrCredit(ctx, W, H, {
    fontPx: 2.2 * pxPerMm,
    bottomPx: (1.6 + borderMm) * pxPerMm + corner * 0.3,
  });
  ctx.restore();
  return true;
}

export function canvasToBlob(canvas, type = "image/png", quality) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}
