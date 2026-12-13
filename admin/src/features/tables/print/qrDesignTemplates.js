/**
 * QR Print Studio – card sizes, fonts and pre-built templates.
 *
 * A design is plain JSON (saved per branch on the server):
 * {
 *   version, templateId, size, orientation, widthMm, heightMm, cornerRadius,
 *   background: { type, color, color2, angle, pattern, patternColor, patternOpacity,
 *                 patternIcon, imageUrl, imageOpacity, imageFit },
 *   border: { width, color, inset, radius, style },
 *   logoUrl,
 *   elements: [{ id, type, x, y, w, h, rotation, opacity, hidden, ...props }]
 * }
 * Element boxes (x, y, w, h) are fractions (0–1) of the card width/height so a
 * design scales to any print size. Text `size` is a % of the card's shorter side.
 */

export const CARD_SIZES = [
  { id: "a6", label: "A6 table tent", w: 105, h: 148 },
  { id: "4x6", label: "4 × 6 in", w: 101.6, h: 152.4 },
  { id: "5x7", label: "5 × 7 in", w: 127, h: 177.8 },
  { id: "a5", label: "A5", w: 148, h: 210 },
  { id: "dl", label: "DL slim", w: 99, h: 210 },
  { id: "square", label: "Square 10 cm", w: 100, h: 100 },
  { id: "a4", label: "A4 poster", w: 210, h: 297 },
  { id: "custom", label: "Custom", w: 105, h: 148 },
];

export const FONT_OPTIONS = [
  { family: "Poppins", label: "Poppins", fallback: "system-ui, sans-serif" },
  { family: "Inter", label: "Inter", fallback: "system-ui, sans-serif" },
  { family: "Montserrat", label: "Montserrat", fallback: "system-ui, sans-serif" },
  { family: "Playfair Display", label: "Playfair Display", fallback: "Georgia, serif" },
  { family: "Lora", label: "Lora", fallback: "Georgia, serif" },
  { family: "Bebas Neue", label: "Bebas Neue", fallback: "Impact, sans-serif" },
  { family: "Oswald", label: "Oswald", fallback: "Impact, sans-serif" },
  { family: "Great Vibes", label: "Great Vibes (script)", fallback: "cursive" },
  { family: "Dancing Script", label: "Dancing Script", fallback: "cursive" },
  { family: "Pacifico", label: "Pacifico", fallback: "cursive" },
];

export const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?" +
  [
    "family=Poppins:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600;1,700",
    "family=Inter:wght@400..800",
    "family=Montserrat:ital,wght@0,400..800;1,400..800",
    "family=Playfair+Display:ital,wght@0,400..900;1,400..900",
    "family=Lora:ital,wght@0,400..700;1,400..700",
    "family=Bebas+Neue",
    "family=Oswald:wght@400..700",
    "family=Great+Vibes",
    "family=Dancing+Script:wght@400..700",
    "family=Pacifico",
  ].join("&") +
  "&display=swap";

export const TEXT_TOKENS = [
  { token: "{restaurant}", label: "Restaurant name" },
  { token: "{branch}", label: "Branch name" },
  { token: "{tableTitle}", label: "“Table 5” / “Takeaway”" },
  { token: "{table}", label: "Table number only" },
  { token: "{area}", label: "Table area" },
  { token: "{label}", label: "Table label" },
  { token: "{type}", label: "“Dine-in” / “Takeaway”" },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

let idCounter = 0;
export function newElementId(prefix = "el") {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function getDesignDims(design) {
  const preset = CARD_SIZES.find((s) => s.id === design?.size) ?? CARD_SIZES[0];
  let w = preset.w;
  let h = preset.h;
  if (preset.id === "custom") {
    w = clampNum(design?.widthMm, 40, 420, 105);
    h = clampNum(design?.heightMm, 40, 420, 148);
  }
  const portrait = design?.orientation !== "landscape";
  const short = Math.min(w, h);
  const long = Math.max(w, h);
  return portrait ? { w: short, h: long } : { w: long, h: short };
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function isSquareElement(el) {
  return el?.type === "qr" || el?.type === "icon";
}

const SAMPLE_DATA = {
  restaurant: "Your Restaurant",
  branch: "Main Branch",
  table: "12",
  tableTitle: "Table 12",
  area: "Main Hall",
  label: "",
  type: "Dine-in",
};

export function buildTokenData(table, restaurantName, branchName) {
  if (!table) return { ...SAMPLE_DATA, restaurant: restaurantName || SAMPLE_DATA.restaurant, branch: branchName || SAMPLE_DATA.branch };
  const isTakeaway = table.orderType === "takeaway";
  return {
    restaurant: restaurantName || "Restaurant",
    branch: branchName || "Main Branch",
    table: isTakeaway ? "Takeaway" : String(table.tableNumber ?? ""),
    tableTitle: isTakeaway ? "Takeaway" : `Table ${table.tableNumber}`,
    area: table.area || "",
    label: table.label || "",
    type: isTakeaway ? "Takeaway" : "Dine-in",
  };
}

export function resolveTokens(text, data) {
  return String(text ?? "").replace(/\{(\w+)\}/g, (m, key) =>
    Object.prototype.hasOwnProperty.call(data, key) ? data[key] : m,
  );
}

/* Element factories (fractions of card). `a` = card width / height. */
const T = (id, text, x, y, w, h, style = {}) => ({
  id,
  type: "text",
  text,
  x,
  y,
  w,
  h,
  font: "Poppins",
  weight: 600,
  italic: false,
  size: 5,
  color: "#111111",
  align: "center",
  letterSpacing: 0,
  lineHeight: 1.12,
  uppercase: false,
  bg: "",
  bgRadius: 1,
  rotation: 0,
  opacity: 1,
  ...style,
});

const QR = (cx, cy, w, a, style = {}) => ({
  id: "qr",
  type: "qr",
  x: cx - w / 2,
  y: cy - (w * a) / 2,
  w,
  h: w * a,
  dark: "#111111",
  light: "#ffffff",
  eyeColor: "",
  moduleStyle: "square",
  eyeStyle: "square",
  padding: 0.07,
  radius: 0.05,
  frameColor: "",
  frameWidth: 0,
  centerLogo: false,
  rotation: 0,
  opacity: 1,
  ...style,
});

const IC = (id, icon, cx, cy, w, a, style = {}) => ({
  id,
  type: "icon",
  icon,
  x: cx - w / 2,
  y: cy - (w * a) / 2,
  w,
  h: w * a,
  color: "#111111",
  strokeWidth: 1.6,
  filled: false,
  rotation: 0,
  opacity: 1,
  ...style,
});

const SH = (id, shape, x, y, w, h, style = {}) => ({
  id,
  type: "shape",
  shape,
  x,
  y,
  w,
  h,
  fill: "#000000",
  stroke: "",
  strokeWidth: 0.4,
  radius: 0,
  waves: 2,
  rotation: 0,
  opacity: 1,
  ...style,
});

const LOGO = (x, y, w, h, style = {}) => ({
  id: "logo",
  type: "logo",
  x,
  y,
  w,
  h,
  radius: 0,
  rotation: 0,
  opacity: 1,
  ...style,
});

const bg = (o) => ({
  type: "solid",
  color: "#ffffff",
  color2: "#ffffff",
  angle: 180,
  pattern: "none",
  patternColor: "#000000",
  patternOpacity: 0.08,
  patternIcon: "star",
  imageUrl: "",
  imageOpacity: 1,
  imageFit: "cover",
  ...o,
});

const border = (o = {}) => ({ width: 0, color: "#000000", inset: 0, radius: 0, style: "solid", ...o });

/* ------------------------------------------------------------------ */
/* Templates                                                          */
/* ------------------------------------------------------------------ */

export const QR_TEMPLATES = [
  {
    id: "classic",
    name: "Classic",
    tag: "Clean & simple",
    background: bg({ color: "#ffffff" }),
    border: border(),
    cornerRadius: 0,
    build: ({ a, L }) =>
      L
        ? [
            SH("accent-bar", "rect", 0, 0, 0.025, 1, { fill: "#165823" }),
            LOGO(0.07, 0.08, 0.2, 0.14),
            T("restaurant", "{restaurant}", 0.07, 0.24, 0.48, 0.14, { size: 9, weight: 700, color: "#1d1d1f", align: "left" }),
            T("branch", "{branch}", 0.07, 0.38, 0.48, 0.08, { size: 4.6, weight: 500, color: "#6b6b70", align: "left" }),
            T("type", "{type}", 0.07, 0.49, 0.18, 0.08, { size: 3.6, weight: 700, color: "#165823", bg: "#eef6ee", uppercase: true, letterSpacing: 0.08 }),
            T("tableTitle", "{tableTitle}", 0.07, 0.6, 0.48, 0.16, { size: 11, weight: 800, color: "#1d1d1f", align: "left", uppercase: true }),
            T("footer", "Scan to view menu & order", 0.07, 0.8, 0.48, 0.08, { size: 4.4, weight: 600, color: "#165823", align: "left" }),
            QR(0.77, 0.5, 0.34, a),
          ]
        : [
            SH("accent-bar", "rect", 0, 0, 1, 0.025, { fill: "#165823" }),
            LOGO(0.38, 0.05, 0.24, 0.08),
            T("restaurant", "{restaurant}", 0.08, 0.14, 0.84, 0.07, { size: 7.5, weight: 700, color: "#1d1d1f" }),
            T("branch", "{branch}", 0.1, 0.21, 0.8, 0.045, { size: 4.2, weight: 500, color: "#6b6b70" }),
            T("type", "{type}", 0.33, 0.27, 0.34, 0.045, { size: 3.4, weight: 700, color: "#165823", bg: "#eef6ee", uppercase: true, letterSpacing: 0.08 }),
            QR(0.5, 0.56, 0.6, a),
            T("tableTitle", "{tableTitle}", 0.08, 0.79, 0.84, 0.08, { size: 10, weight: 800, color: "#1d1d1f", uppercase: true }),
            T("footer", "Scan to view menu & order", 0.08, 0.88, 0.84, 0.05, { size: 4.4, weight: 600, color: "#165823" }),
          ],
  },
  {
    id: "cafe-cream",
    name: "Café Cream",
    tag: "Warm & cosy",
    background: bg({ color: "#f7efe6" }),
    border: border(),
    cornerRadius: 0,
    build: ({ a, L }) =>
      L
        ? [
            LOGO(0.05, 0.06, 0.18, 0.12),
            IC("icon-top", "coffee", 0.3, 0.17, 0.07, a, { color: "#6b4a3a" }),
            T("title", "Scan for\nOur Menu", 0.05, 0.25, 0.5, 0.26, { font: "Playfair Display", weight: 700, size: 13, color: "#3b2a22" }),
            T("subtitle", "Explore our drinks,\nfood, and specials", 0.08, 0.52, 0.44, 0.1, { size: 3.3, weight: 500, color: "#5c4a40", uppercase: true, letterSpacing: 0.14 }),
            T("tableTitle", "{tableTitle}", 0.08, 0.63, 0.44, 0.07, { size: 4.4, weight: 600, color: "#3b2a22", uppercase: true, letterSpacing: 0.1 }),
            T("footer", "Good food\nbrighter days", 0.08, 0.7, 0.44, 0.15, { font: "Great Vibes", weight: 400, size: 7.5, color: "#4a3a31" }),
            IC("sprig-left", "sprig", 0.585, 0.47, 0.07, a, { color: "#b88f78", rotation: -12 }),
            QR(0.765, 0.47, 0.3, a, { dark: "#2b201b", moduleStyle: "rounded", eyeStyle: "rounded", frameColor: "#c9a189", frameWidth: 0.02, radius: 0.08 }),
            IC("sprig-right", "sprig", 0.945, 0.47, 0.07, a, { color: "#b88f78", rotation: 12 }),
            SH("wave", "wave", 0, 0.87, 1, 0.13, { fill: "#c98b6b", waves: 3 }),
          ]
        : [
            LOGO(0.05, 0.03, 0.2, 0.07),
            IC("icon-top", "coffee", 0.5, 0.085, 0.12, a, { color: "#6b4a3a" }),
            T("title", "Scan for\nOur Menu", 0.08, 0.135, 0.84, 0.17, { font: "Playfair Display", weight: 700, size: 12.5, color: "#3b2a22" }),
            T("subtitle", "Explore our drinks,\nfood, and specials", 0.12, 0.31, 0.76, 0.07, { size: 3.4, weight: 500, color: "#5c4a40", uppercase: true, letterSpacing: 0.14 }),
            IC("sprig-left", "sprig", 0.13, 0.56, 0.14, a, { color: "#b88f78", rotation: -12 }),
            QR(0.5, 0.56, 0.46, a, { dark: "#2b201b", moduleStyle: "rounded", eyeStyle: "rounded", frameColor: "#c9a189", frameWidth: 0.02, radius: 0.08 }),
            IC("sprig-right", "sprig", 0.87, 0.56, 0.14, a, { color: "#b88f78", rotation: 12 }),
            T("tableTitle", "{tableTitle}", 0.1, 0.735, 0.8, 0.05, { size: 4.4, weight: 600, color: "#3b2a22", uppercase: true, letterSpacing: 0.1 }),
            T("footer", "Good food\nbrighter days", 0.1, 0.785, 0.8, 0.1, { font: "Great Vibes", weight: 400, size: 7.5, color: "#4a3a31" }),
            SH("wave", "wave", 0, 0.9, 1, 0.1, { fill: "#c98b6b", waves: 2 }),
          ],
  },
  {
    id: "minimal-studio",
    name: "Minimal Studio",
    tag: "Modern café",
    background: bg({ color: "#f1eee8" }),
    border: border(),
    cornerRadius: 6,
    build: ({ a, L }) =>
      L
        ? [
            LOGO(0.06, 0.08, 0.16, 0.12),
            T("restaurant", "{restaurant}", 0.06, 0.24, 0.5, 0.22, { size: 9.5, weight: 600, color: "#1c1c1c", align: "left" }),
            T("subtitle", "Scan to Order", 0.06, 0.47, 0.5, 0.11, { font: "Dancing Script", weight: 600, size: 6.5, color: "#333333", align: "left" }),
            T("tableTitle", "{tableTitle}", 0.06, 0.6, 0.5, 0.08, { size: 4.2, weight: 600, color: "#7a6a4a", align: "left", uppercase: true, letterSpacing: 0.12 }),
            IC("social-1", "camera", 0.08, 0.82, 0.04, a, { color: "#1c1c1c" }),
            IC("social-2", "at", 0.13, 0.82, 0.04, a, { color: "#1c1c1c" }),
            T("handle", "@yourhandle", 0.16, 0.78, 0.38, 0.08, { size: 3.6, weight: 500, color: "#1c1c1c", align: "left" }),
            QR(0.77, 0.5, 0.33, a, { frameColor: "#c8a24a", frameWidth: 0.012, radius: 0.04 }),
          ]
        : [
            LOGO(0.38, 0.04, 0.24, 0.07),
            T("restaurant", "{restaurant}", 0.08, 0.12, 0.84, 0.13, { size: 9.5, weight: 600, color: "#1c1c1c" }),
            T("subtitle", "Scan to Order", 0.1, 0.25, 0.8, 0.06, { font: "Dancing Script", weight: 600, size: 6.5, color: "#333333" }),
            QR(0.5, 0.53, 0.66, a, { frameColor: "#c8a24a", frameWidth: 0.012, radius: 0.04 }),
            T("tableTitle", "{tableTitle}", 0.1, 0.785, 0.8, 0.05, { size: 4.2, weight: 600, color: "#7a6a4a", uppercase: true, letterSpacing: 0.12 }),
            IC("social-1", "camera", 0.27, 0.88, 0.065, a, { color: "#1c1c1c" }),
            IC("social-2", "at", 0.345, 0.88, 0.065, a, { color: "#1c1c1c" }),
            T("handle", "@yourhandle", 0.39, 0.86, 0.45, 0.04, { size: 3.8, weight: 500, color: "#1c1c1c", align: "left" }),
          ],
  },
  {
    id: "big-number",
    name: "Big Table Number",
    tag: "Bold & readable",
    background: bg({ color: "#ffd23f" }),
    border: border(),
    cornerRadius: 0,
    build: ({ a, L }) =>
      L
        ? [
            T("label", "Table", 0.06, 0.08, 0.46, 0.1, { font: "Bebas Neue", weight: 400, size: 9, color: "#111111", align: "left", letterSpacing: 0.2, uppercase: true }),
            T("number", "{table}", 0.06, 0.17, 0.46, 0.46, { font: "Bebas Neue", weight: 400, size: 40, color: "#111111", align: "left", lineHeight: 0.95 }),
            T("subtitle", "Scan to order", 0.06, 0.65, 0.46, 0.12, { font: "Bebas Neue", weight: 400, size: 8, color: "#111111", align: "left", uppercase: true, letterSpacing: 0.06 }),
            T("restaurant", "{restaurant}", 0.06, 0.8, 0.4, 0.08, { size: 3.8, weight: 600, color: "#3a2f00", align: "left" }),
            LOGO(0.06, 0.88, 0.16, 0.08),
            QR(0.76, 0.5, 0.36, a, { frameColor: "#111111", frameWidth: 0.02, radius: 0.06 }),
          ]
        : [
            LOGO(0.06, 0.035, 0.2, 0.06),
            T("label", "Table", 0.1, 0.06, 0.8, 0.06, { font: "Bebas Neue", weight: 400, size: 9, color: "#111111", letterSpacing: 0.2, uppercase: true }),
            T("number", "{table}", 0.08, 0.115, 0.84, 0.2, { font: "Bebas Neue", weight: 400, size: 36, color: "#111111", lineHeight: 0.95 }),
            QR(0.5, 0.55, 0.6, a, { frameColor: "#111111", frameWidth: 0.02, radius: 0.06 }),
            T("subtitle", "Scan to order", 0.1, 0.77, 0.8, 0.07, { font: "Bebas Neue", weight: 400, size: 8, color: "#111111", uppercase: true, letterSpacing: 0.06 }),
            T("restaurant", "{restaurant}", 0.1, 0.86, 0.8, 0.05, { size: 3.8, weight: 600, color: "#3a2f00" }),
          ],
  },
  {
    id: "fresh-garden",
    name: "Fresh Garden",
    tag: "Green & natural",
    background: bg({ color: "#eef5ec", pattern: "dots", patternColor: "#165823", patternOpacity: 0.07 }),
    border: border(),
    cornerRadius: 0,
    build: ({ a, L }) =>
      L
        ? [
            SH("band", "rect", 0, 0, 0.42, 1, { fill: "#165823" }),
            IC("icon-top", "chefHat", 0.21, 0.2, 0.08, a, { color: "#ffffff" }),
            LOGO(0.11, 0.3, 0.2, 0.12),
            T("restaurant", "{restaurant}", 0.04, 0.44, 0.34, 0.2, { font: "Playfair Display", weight: 700, size: 8, color: "#ffffff" }),
            T("subtitle", "Scan · Order · Relax", 0.04, 0.68, 0.34, 0.08, { size: 3.4, weight: 600, color: "#cfe7d2", uppercase: true, letterSpacing: 0.12 }),
            IC("leaf-1", "leaf", 0.08, 0.9, 0.05, a, { color: "#9fd0a6" }),
            IC("leaf-2", "leaf", 0.35, 0.1, 0.05, a, { color: "#9fd0a6", rotation: 180 }),
            QR(0.71, 0.44, 0.3, a, { dark: "#0f3d18", eyeColor: "#165823", moduleStyle: "dots", eyeStyle: "rounded", radius: 0.06 }),
            T("tableTitle", "{tableTitle}", 0.56, 0.77, 0.3, 0.09, { size: 4.2, weight: 700, color: "#ffffff", bg: "#165823", uppercase: true, letterSpacing: 0.08 }),
            T("footer", "No app needed, just use your camera", 0.48, 0.88, 0.46, 0.06, { size: 3, weight: 500, color: "#4b5d4f" }),
          ]
        : [
            SH("band", "waveTop", 0, 0, 1, 0.26, { fill: "#165823", waves: 2 }),
            IC("icon-top", "chefHat", 0.5, 0.055, 0.1, a, { color: "#ffffff" }),
            LOGO(0.05, 0.03, 0.18, 0.06),
            T("restaurant", "{restaurant}", 0.08, 0.1, 0.84, 0.09, { font: "Playfair Display", weight: 700, size: 8.5, color: "#ffffff" }),
            T("subtitle", "Scan · Order · Relax", 0.1, 0.29, 0.8, 0.05, { size: 3.6, weight: 600, color: "#165823", uppercase: true, letterSpacing: 0.14 }),
            IC("leaf-1", "leaf", 0.1, 0.55, 0.1, a, { color: "#5a9a64" }),
            QR(0.5, 0.55, 0.56, a, { dark: "#0f3d18", eyeColor: "#165823", moduleStyle: "dots", eyeStyle: "rounded", radius: 0.06 }),
            IC("leaf-2", "leaf", 0.9, 0.55, 0.1, a, { color: "#5a9a64", rotation: 90 }),
            T("tableTitle", "{tableTitle}", 0.28, 0.77, 0.44, 0.055, { size: 4.2, weight: 700, color: "#ffffff", bg: "#165823", uppercase: true, letterSpacing: 0.08 }),
            T("footer", "No app needed, just use your camera", 0.08, 0.86, 0.84, 0.05, { size: 3.2, weight: 500, color: "#4b5d4f" }),
          ],
  },
  {
    id: "midnight-gold",
    name: "Midnight Gold",
    tag: "Fine dining",
    background: bg({ type: "gradient", color: "#121212", color2: "#26221b", angle: 160 }),
    border: border({ width: 0.6, color: "#c8a24a", inset: 4, radius: 2, style: "double" }),
    cornerRadius: 0,
    build: ({ a, L }) =>
      L
        ? [
            LOGO(0.08, 0.12, 0.16, 0.14),
            T("restaurant", "{restaurant}", 0.08, 0.28, 0.46, 0.18, { font: "Playfair Display", weight: 700, size: 9, color: "#e9d8a6" }),
            SH("divider", "line", 0.16, 0.48, 0.3, 0.02, { stroke: "#c8a24a", strokeWidth: 0.35 }),
            T("subtitle", "Scan · Order · Enjoy", 0.08, 0.52, 0.46, 0.08, { size: 3.2, weight: 500, color: "#c8a24a", uppercase: true, letterSpacing: 0.3 }),
            T("tableTitle", "{tableTitle}", 0.08, 0.63, 0.46, 0.12, { font: "Playfair Display", weight: 600, size: 7, color: "#e9d8a6" }),
            T("footer", "{branch}", 0.08, 0.76, 0.46, 0.07, { size: 3.2, weight: 500, color: "#9d927a" }),
            QR(0.76, 0.5, 0.3, a, { frameColor: "#c8a24a", frameWidth: 0.015, radius: 0.04 }),
            IC("spark-1", "sparkle", 0.6, 0.16, 0.03, a, { color: "#c8a24a" }),
            IC("spark-2", "sparkle", 0.94, 0.84, 0.03, a, { color: "#c8a24a" }),
          ]
        : [
            LOGO(0.35, 0.07, 0.3, 0.08),
            T("restaurant", "{restaurant}", 0.1, 0.16, 0.8, 0.1, { font: "Playfair Display", weight: 700, size: 9, color: "#e9d8a6" }),
            SH("divider", "line", 0.3, 0.265, 0.4, 0.012, { stroke: "#c8a24a", strokeWidth: 0.35 }),
            T("subtitle", "Scan · Order · Enjoy", 0.1, 0.285, 0.8, 0.045, { size: 3.2, weight: 500, color: "#c8a24a", uppercase: true, letterSpacing: 0.3 }),
            QR(0.5, 0.54, 0.56, a, { frameColor: "#c8a24a", frameWidth: 0.015, radius: 0.04 }),
            T("tableTitle", "{tableTitle}", 0.1, 0.76, 0.8, 0.07, { font: "Playfair Display", weight: 600, size: 7, color: "#e9d8a6" }),
            T("footer", "{branch}", 0.1, 0.84, 0.8, 0.04, { size: 3.2, weight: 500, color: "#9d927a" }),
            IC("spark-1", "sparkle", 0.16, 0.36, 0.05, a, { color: "#c8a24a" }),
            IC("spark-2", "sparkle", 0.84, 0.72, 0.05, a, { color: "#c8a24a" }),
          ],
  },
  {
    id: "street-food",
    name: "Street Food",
    tag: "Loud & spicy",
    background: bg({ color: "#b91c1c", pattern: "icons", patternIcon: "chili", patternColor: "#ffffff", patternOpacity: 0.08 }),
    border: border(),
    cornerRadius: 0,
    build: ({ a, L }) =>
      L
        ? [
            T("restaurant", "{restaurant}", 0.05, 0.1, 0.42, 0.26, { font: "Bebas Neue", weight: 400, size: 14, color: "#fde047", align: "left", lineHeight: 0.95 }),
            T("subtitle", "Hungry?\nScan me!", 0.05, 0.38, 0.42, 0.28, { font: "Bebas Neue", weight: 400, size: 11, color: "#ffffff", align: "left", lineHeight: 0.95 }),
            T("footer", "Fresh • Hot • Fast", 0.05, 0.7, 0.42, 0.08, { size: 3.6, weight: 700, color: "#fde047", align: "left", uppercase: true, letterSpacing: 0.08 }),
            LOGO(0.05, 0.82, 0.16, 0.12),
            SH("card", "rect", 0.52, 0.08, 0.43, 0.84, { fill: "#ffffff", radius: 0.12 }),
            QR(0.735, 0.43, 0.3, a, { dark: "#111111", moduleStyle: "rounded", eyeStyle: "circle", eyeColor: "#b91c1c", radius: 0 }),
            T("tableTitle", "{tableTitle}", 0.55, 0.78, 0.37, 0.09, { font: "Bebas Neue", weight: 400, size: 7, color: "#b91c1c", letterSpacing: 0.06 }),
          ]
        : [
            LOGO(0.06, 0.03, 0.18, 0.065),
            T("restaurant", "{restaurant}", 0.06, 0.06, 0.88, 0.12, { font: "Bebas Neue", weight: 400, size: 13, color: "#fde047" }),
            SH("card", "rect", 0.07, 0.2, 0.86, 0.62, { fill: "#ffffff", radius: 0.1 }),
            T("subtitle", "Hungry? Scan me!", 0.1, 0.23, 0.8, 0.07, { font: "Bebas Neue", weight: 400, size: 8, color: "#b91c1c", letterSpacing: 0.04 }),
            QR(0.5, 0.5, 0.6, a, { dark: "#111111", moduleStyle: "rounded", eyeStyle: "circle", eyeColor: "#b91c1c", radius: 0 }),
            T("tableTitle", "{tableTitle}", 0.1, 0.72, 0.8, 0.07, { font: "Bebas Neue", weight: 400, size: 7, color: "#111111", letterSpacing: 0.06 }),
            IC("icon-1", "noodles", 0.2, 0.9, 0.12, a, { color: "#ffffff" }),
            T("footer", "Fresh • Hot • Fast", 0.3, 0.87, 0.4, 0.06, { size: 3.6, weight: 700, color: "#fde047", uppercase: true, letterSpacing: 0.08 }),
            IC("icon-2", "chili", 0.8, 0.9, 0.12, a, { color: "#ffffff" }),
          ],
  },
  {
    id: "holiday-cheer",
    name: "Holiday Cheer",
    tag: "Christmas",
    background: bg({ color: "#fbf6ee" }),
    border: border({ width: 0.5, color: "#c9a227", inset: 3, radius: 3 }),
    cornerRadius: 0,
    build: ({ a, L }) =>
      L
        ? [
            IC("icon-top", "gift", 0.29, 0.14, 0.06, a, { color: "#b3262f" }),
            T("title", "Share the", 0.06, 0.2, 0.46, 0.1, { font: "Playfair Display", weight: 700, size: 8, color: "#1f4d2c" }),
            T("title-2", "Holiday Cheer!", 0.06, 0.3, 0.46, 0.17, { font: "Great Vibes", weight: 400, size: 12, color: "#b3262f" }),
            T("subtitle", "Scan the QR code\nto view our menu", 0.08, 0.49, 0.42, 0.12, { size: 3.3, weight: 600, color: "#1f4d2c", uppercase: true, letterSpacing: 0.12 }),
            T("tableTitle", "{tableTitle}", 0.08, 0.63, 0.42, 0.07, { size: 4, weight: 700, color: "#b3262f", uppercase: true, letterSpacing: 0.1 }),
            T("footer", "Thank you for being\npart of our journey!", 0.06, 0.72, 0.46, 0.15, { font: "Great Vibes", weight: 400, size: 5.5, color: "#1f4d2c" }),
            IC("holly-1", "holly", 0.57, 0.5, 0.06, a, { color: "#2f6b3a" }),
            QR(0.765, 0.5, 0.29, a, { frameColor: "#c9a227", frameWidth: 0.015, radius: 0.05, moduleStyle: "rounded", eyeStyle: "rounded" }),
            IC("holly-2", "holly", 0.955, 0.5, 0.06, a, { color: "#2f6b3a" }),
            IC("spark-1", "sparkle", 0.6, 0.15, 0.03, a, { color: "#c9a227" }),
            IC("spark-2", "sparkle", 0.92, 0.85, 0.03, a, { color: "#c9a227" }),
            IC("tree-1", "tree", 0.06, 0.84, 0.05, a, { color: "#2f6b3a" }),
          ]
        : [
            LOGO(0.06, 0.035, 0.18, 0.06),
            IC("icon-top", "gift", 0.5, 0.08, 0.1, a, { color: "#b3262f" }),
            T("title", "Share the", 0.1, 0.12, 0.8, 0.07, { font: "Playfair Display", weight: 700, size: 9, color: "#1f4d2c" }),
            T("title-2", "Holiday Cheer!", 0.06, 0.185, 0.88, 0.1, { font: "Great Vibes", weight: 400, size: 12.5, color: "#b3262f" }),
            T("subtitle", "Scan the QR code to view our menu", 0.12, 0.29, 0.76, 0.06, { size: 3.3, weight: 600, color: "#1f4d2c", uppercase: true, letterSpacing: 0.12 }),
            IC("holly-1", "holly", 0.12, 0.56, 0.12, a, { color: "#2f6b3a" }),
            QR(0.5, 0.56, 0.5, a, { frameColor: "#c9a227", frameWidth: 0.015, radius: 0.05, moduleStyle: "rounded", eyeStyle: "rounded" }),
            IC("holly-2", "holly", 0.88, 0.56, 0.12, a, { color: "#2f6b3a" }),
            IC("spark-1", "sparkle", 0.15, 0.4, 0.05, a, { color: "#c9a227" }),
            IC("spark-2", "sparkle", 0.86, 0.72, 0.05, a, { color: "#c9a227" }),
            T("tableTitle", "{tableTitle}", 0.1, 0.75, 0.8, 0.05, { size: 4.2, weight: 700, color: "#b3262f", uppercase: true, letterSpacing: 0.1 }),
            T("footer", "Thank you for being\npart of our journey!", 0.12, 0.8, 0.76, 0.09, { font: "Great Vibes", weight: 400, size: 6, color: "#1f4d2c" }),
            IC("tree-1", "tree", 0.12, 0.92, 0.09, a, { color: "#2f6b3a" }),
            IC("tree-2", "tree", 0.88, 0.92, 0.09, a, { color: "#2f6b3a" }),
          ],
  },
  {
    id: "festive-diya",
    name: "Festive Diya",
    tag: "Diwali",
    background: bg({ type: "gradient", color: "#fff7e8", color2: "#ffe2b8", angle: 180, pattern: "icons", patternIcon: "flower", patternColor: "#e85d04", patternOpacity: 0.06 }),
    border: border({ width: 0.6, color: "#e85d04", inset: 3, radius: 3, style: "dashed" }),
    cornerRadius: 0,
    build: ({ a, L }) => {
      const garland = [];
      const count = L ? 9 : 6;
      for (let i = 0; i < count; i += 1) {
        const cx = (i + 0.5) / count;
        garland.push(
          IC(`marigold-${i + 1}`, "flower", cx, L ? 0.09 : 0.055, L ? 0.05 : 0.09, a, {
            color: i % 2 ? "#e85d04" : "#f59e0b",
            filled: true,
          }),
        );
      }
      return L
        ? [
            ...garland,
            LOGO(0.06, 0.2, 0.16, 0.12),
            T("title", "Happy Diwali", 0.05, 0.32, 0.48, 0.2, { font: "Great Vibes", weight: 400, size: 13, color: "#b4441b" }),
            T("subtitle", "Scan to explore our\nfestive menu", 0.07, 0.53, 0.44, 0.13, { size: 3.6, weight: 600, color: "#7a3e12" }),
            T("tableTitle", "{tableTitle}", 0.17, 0.69, 0.24, 0.08, { size: 3.8, weight: 700, color: "#ffffff", bg: "#e85d04", uppercase: true, letterSpacing: 0.08 }),
            IC("diya-1", "diya", 0.17, 0.87, 0.06, a, { color: "#e85d04" }),
            IC("diya-2", "diya", 0.29, 0.87, 0.06, a, { color: "#e85d04" }),
            IC("diya-3", "diya", 0.41, 0.87, 0.06, a, { color: "#e85d04" }),
            QR(0.765, 0.55, 0.3, a, { dark: "#3d1f0a", frameColor: "#e85d04", frameWidth: 0.018, radius: 0.06, moduleStyle: "rounded", eyeStyle: "rounded" }),
          ]
        : [
            ...garland,
            LOGO(0.38, 0.11, 0.24, 0.06),
            T("title", "Happy Diwali", 0.06, 0.17, 0.88, 0.11, { font: "Great Vibes", weight: 400, size: 13, color: "#b4441b" }),
            T("subtitle", "Scan to explore our festive menu", 0.1, 0.285, 0.8, 0.05, { size: 3.6, weight: 600, color: "#7a3e12" }),
            QR(0.5, 0.54, 0.56, a, { dark: "#3d1f0a", frameColor: "#e85d04", frameWidth: 0.018, radius: 0.06, moduleStyle: "rounded", eyeStyle: "rounded" }),
            T("tableTitle", "{tableTitle}", 0.3, 0.76, 0.4, 0.05, { size: 3.8, weight: 700, color: "#ffffff", bg: "#e85d04", uppercase: true, letterSpacing: 0.08 }),
            IC("diya-1", "diya", 0.3, 0.88, 0.12, a, { color: "#e85d04" }),
            IC("diya-2", "diya", 0.5, 0.88, 0.12, a, { color: "#e85d04" }),
            IC("diya-3", "diya", 0.7, 0.88, 0.12, a, { color: "#e85d04" }),
          ];
    },
  },
  {
    id: "spooky-night",
    name: "Spooky Night",
    tag: "Halloween",
    background: bg({ color: "#f6e9d7" }),
    border: border(),
    cornerRadius: 0,
    build: ({ a, L }) =>
      L
        ? [
            IC("bat-1", "bat", 0.1, 0.12, 0.06, a, { color: "#222222" }),
            IC("bat-2", "bat", 0.45, 0.1, 0.05, a, { color: "#222222", rotation: 12 }),
            T("title", "Scan for", 0.05, 0.2, 0.48, 0.14, { size: 9, weight: 700, color: "#2a2a2a" }),
            T("title-2", "our menu!", 0.05, 0.33, 0.48, 0.16, { size: 10, weight: 700, italic: true, color: "#e2762b" }),
            T("tableTitle", "{tableTitle}", 0.08, 0.52, 0.42, 0.08, { size: 4.2, weight: 700, color: "#2a2a2a", uppercase: true, letterSpacing: 0.1 }),
            IC("ghost-1", "ghost", 0.12, 0.72, 0.08, a, { color: "#444444" }),
            IC("pumpkin-1", "pumpkin", 0.27, 0.8, 0.09, a, { color: "#e2762b" }),
            IC("pumpkin-2", "pumpkin", 0.42, 0.8, 0.07, a, { color: "#e2762b" }),
            LOGO(0.05, 0.86, 0.14, 0.1),
            QR(0.76, 0.5, 0.33, a, { frameColor: "#e2762b", frameWidth: 0.02, radius: 0.06, centerLogo: true }),
            IC("spark-1", "sparkle", 0.56, 0.18, 0.03, a, { color: "#e2762b" }),
          ]
        : [
            IC("bat-1", "bat", 0.18, 0.07, 0.11, a, { color: "#222222" }),
            IC("bat-2", "bat", 0.82, 0.1, 0.09, a, { color: "#222222", rotation: 12 }),
            T("title", "Scan for", 0.1, 0.1, 0.8, 0.08, { size: 9.5, weight: 700, color: "#2a2a2a" }),
            T("title-2", "our menu!", 0.1, 0.18, 0.8, 0.09, { size: 10.5, weight: 700, italic: true, color: "#e2762b" }),
            IC("spark-1", "sparkle", 0.14, 0.33, 0.05, a, { color: "#e2762b" }),
            IC("spark-2", "sparkle", 0.86, 0.33, 0.05, a, { color: "#e2762b" }),
            QR(0.5, 0.5, 0.56, a, { frameColor: "#e2762b", frameWidth: 0.02, radius: 0.06, centerLogo: true }),
            IC("ghost-1", "ghost", 0.12, 0.62, 0.13, a, { color: "#444444" }),
            IC("ghost-2", "ghost", 0.88, 0.62, 0.13, a, { color: "#444444" }),
            T("tableTitle", "{tableTitle}", 0.1, 0.72, 0.8, 0.05, { size: 4.4, weight: 700, color: "#2a2a2a", uppercase: true, letterSpacing: 0.1 }),
            IC("pumpkin-1", "pumpkin", 0.2, 0.88, 0.16, a, { color: "#e2762b" }),
            LOGO(0.38, 0.84, 0.24, 0.08),
            IC("pumpkin-2", "pumpkin", 0.8, 0.88, 0.16, a, { color: "#e2762b" }),
          ],
  },
];

export const DEFAULT_TEMPLATE_ID = "classic";

export function getTemplate(id) {
  return QR_TEMPLATES.find((t) => t.id === id) ?? QR_TEMPLATES[0];
}

function layoutFor(template, design) {
  const { w, h } = getDesignDims(design);
  return template.build({ a: w / h, L: design.orientation === "landscape" });
}

/**
 * Creates a fresh design from a template, keeping the current card size,
 * orientation and uploaded logo if a previous design is supplied.
 */
export function createDesignFromTemplate(templateId, previous = null) {
  const template = getTemplate(templateId);
  const base = {
    version: 1,
    templateId: template.id,
    size: previous?.size ?? "a6",
    orientation: previous?.orientation ?? "portrait",
    widthMm: previous?.widthMm ?? 105,
    heightMm: previous?.heightMm ?? 148,
    cornerRadius: template.cornerRadius ?? 0,
    background: structuredClone(template.background),
    border: structuredClone(template.border),
    logoUrl: previous?.logoUrl ?? "",
  };
  return { ...base, elements: layoutFor(template, base) };
}

export function getDefaultDesign() {
  return createDesignFromTemplate(DEFAULT_TEMPLATE_ID);
}

/** Makes sure a saved/unknown design has every field the renderer expects. */
export function normalizeDesign(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.elements)) {
    return getDefaultDesign();
  }
  const fallback = createDesignFromTemplate(raw.templateId || DEFAULT_TEMPLATE_ID, raw);
  return {
    ...fallback,
    ...raw,
    background: { ...fallback.background, ...(raw.background || {}) },
    border: { ...fallback.border, ...(raw.border || {}) },
    elements: raw.elements.filter((el) => el && typeof el.type === "string"),
  };
}

/**
 * Applies a new size / orientation. Template elements are re-laid out for the
 * new shape while keeping the admin's text, colours and other edits; extra
 * elements the admin added keep their relative position.
 */
export function applyCardShape(design, patch) {
  const next = { ...design, ...patch };
  const before = getDesignDims(design);
  const after = getDesignDims(next);
  const orientationChanged = (design.orientation ?? "portrait") !== (next.orientation ?? "portrait");
  const aspectChanged = Math.abs(before.w / before.h - after.w / after.h) > 0.02;
  if (!orientationChanged && !aspectChanged) return next;

  const templateEls = layoutFor(getTemplate(design.templateId), next);
  const byId = new Map(templateEls.map((el) => [el.id, el]));
  const ratio = after.w / after.h;

  next.elements = design.elements.map((el) => {
    const t = byId.get(el.id);
    if (t && t.type === el.type) {
      const merged = { ...el, x: t.x, y: t.y, w: t.w, h: t.h, rotation: t.rotation ?? el.rotation };
      if (el.type === "text") merged.size = t.size;
      return merged;
    }
    if (isSquareElement(el)) {
      const cx = el.x + el.w / 2;
      const cy = el.y + el.h / 2;
      const h = el.w * ratio;
      return { ...el, h, x: cx - el.w / 2, y: Math.min(1 - h, Math.max(0, cy - h / 2)) };
    }
    return el;
  });
  return next;
}
