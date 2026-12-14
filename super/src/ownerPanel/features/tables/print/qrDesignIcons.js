/**
 * Decorative icon library for the QR Print Studio.
 *
 * Every icon is drawn on a 24×24 grid with canvas Path2D, so rendering is
 * synchronous and identical in the editor preview, thumbnails and print.
 * Each part is `{ d, fill? }` – parts with `fill: true` are always filled,
 * others are stroked (and filled too when the element is set to "filled").
 */

const circle = (cx, cy, r) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

function flowerPetals() {
  const parts = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI * 2 * i) / 8;
    parts.push(circle(12 + Math.cos(a) * 5.6, 12 + Math.sin(a) * 5.6, 3));
  }
  return parts.join(" ");
}

export const DESIGN_ICONS = {
  coffee: {
    label: "Coffee",
    parts: [
      { d: "M5 9h11v4.5A5.5 5.5 0 0 1 10.5 19h0A5.5 5.5 0 0 1 5 13.5V9Z" },
      { d: "M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16" },
      { d: "M8.5 2.8c-.7.9-.7 1.9 0 2.8M12 2.8c-.7.9-.7 1.9 0 2.8" },
      { d: "M3 21.5h15" },
    ],
  },
  tea: {
    label: "Tea",
    parts: [
      { d: "M4 10h13v3a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-3Z" },
      { d: "M17 11h1.5a2.5 2.5 0 0 1 0 5H16.5" },
      { d: "M10 10V6.5M10 6.5l-1.6-1.4M10 6.5l1.6-1.4" },
      { d: "M2.5 21.5h17" },
    ],
  },
  utensils: {
    label: "Fork & knife",
    parts: [
      { d: "M6 3v6a3 3 0 0 0 6 0V3M9 3v18" },
      { d: "M18 21V3c-2.2 1.3-3.5 4.3-3.5 8 0 .8.6 1.5 1.5 1.5H18" },
    ],
  },
  chefHat: {
    label: "Chef hat",
    parts: [
      {
        d: "M6.5 14A4 4 0 0 1 6 6.1 5 5 0 0 1 12 3a5 5 0 0 1 6 3.1 4 4 0 0 1-.5 7.9V20h-11Z",
      },
      { d: "M6.5 17h11" },
    ],
  },
  pizza: {
    label: "Pizza",
    parts: [
      { d: "M12 3 3.5 19.5c5.3 2.3 11.7 2.3 17 0L12 3Z" },
      { d: "M5.6 15.6c4.1 1.6 8.7 1.6 12.8 0" },
      { d: circle(11, 10.5, 1.1), fill: true },
      { d: circle(14, 15, 1.1), fill: true },
      { d: circle(9.5, 15.5, 1.1), fill: true },
    ],
  },
  burger: {
    label: "Burger",
    parts: [
      { d: "M4 10a8 6 0 0 1 16 0Z" },
      { d: "M3 13.2h18" },
      { d: "M4 16.2c1.3 0 1.3-1 2.7-1s1.3 1 2.6 1 1.3-1 2.7-1 1.3 1 2.7 1 1.3-1 2.6-1 1.4 1 2.7 1" },
      { d: "M5 17.5v.5A3 3 0 0 0 8 21h8a3 3 0 0 0 3-3v-.5" },
    ],
  },
  noodles: {
    label: "Noodle bowl",
    parts: [
      { d: "M3 12h18a9 8 0 0 1-18 0Z" },
      { d: "M8 21h8" },
      { d: "M15 2.5 10 12M20 4l-7 8" },
      { d: "M7 12c0-2 1.5-2 1.5-4M10.5 12c0-1.5 1-2 1-3.5" },
    ],
  },
  chili: {
    label: "Chili",
    parts: [
      { d: "M6.5 20.5c6.5 0 11.5-5 11.5-11 0-1-.3-2-1-2.6-1.9 1.5-3.9 2.6-5.9 4.6S7.1 15.6 5 17.6c-1 1-.5 2.9 1.5 2.9Z" },
      { d: "M17 6.9c0-1.6.8-3 2.2-3.6" },
    ],
  },
  iceCream: {
    label: "Ice cream",
    parts: [
      { d: "M8 11.5 12 22l4-10.5" },
      { d: "M7 11.5a5 5 0 1 1 10 0Z" },
    ],
  },
  cake: {
    label: "Cake",
    parts: [
      { d: "M4 12h16v9H4Z" },
      { d: "M4 15.5c1.3 1 2.7 1 4 0s2.7-1 4 0 2.7 1 4 0 2.7-1 4 0" },
      { d: "M12 12V8.5" },
      { d: "M12 3.2c-1.3 1.6-1.3 2.9 0 3.8 1.3-.9 1.3-2.2 0-3.8Z", fill: true },
    ],
  },
  wine: {
    label: "Glass",
    parts: [
      { d: "M7.5 3h9c0 5.2-1.6 8.5-4.5 8.5S7.5 8.2 7.5 3Z" },
      { d: "M12 11.5v9M8 21h8" },
    ],
  },
  sprig: {
    label: "Leaf sprig",
    parts: [
      { d: "M12 22V3" },
      { d: "M12 7.5C9.5 7.5 8 5.8 7.5 3.2c2.6.4 4.3 1.9 4.5 4.3Z" },
      { d: "M12 7.5c2.5 0 4-1.7 4.5-4.3-2.6.4-4.3 1.9-4.5 4.3Z" },
      { d: "M12 12.5c-2.8 0-4.5-1.9-5-4.8 2.9.4 4.8 2.1 5 4.8Z" },
      { d: "M12 12.5c2.8 0 4.5-1.9 5-4.8-2.9.4-4.8 2.1-5 4.8Z" },
      { d: "M12 17.5c-3 0-4.9-2-5.4-5.1 3.1.5 5.1 2.2 5.4 5.1Z" },
      { d: "M12 17.5c3 0 4.9-2 5.4-5.1-3.1.5-5.1 2.2-5.4 5.1Z" },
    ],
  },
  leaf: {
    label: "Leaf",
    parts: [
      { d: "M5 19C5 10 11 4 20 4c0 9-6 15-15 15Z" },
      { d: "M5 19 14 10" },
    ],
  },
  flower: {
    label: "Marigold",
    parts: [{ d: flowerPetals() }, { d: circle(12, 12, 2.6), fill: true }],
  },
  star: {
    label: "Star",
    parts: [
      { d: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6l-5.4 2.9 1.2-6-4.5-4.2 6.1-.7Z" },
    ],
  },
  sparkle: {
    label: "Sparkle",
    parts: [
      {
        d: "M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7Z",
        fill: true,
      },
    ],
  },
  heart: {
    label: "Heart",
    parts: [{ d: "M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z" }],
  },
  gift: {
    label: "Gift",
    parts: [
      { d: "M4.5 11.5h15V21h-15Z" },
      { d: "M3 7.5h18v4H3Z" },
      { d: "M12 7.5V21" },
      { d: "M12 7.5C11 4.5 7 3.6 7 6c0 1.5 2.5 1.5 5 1.5Z" },
      { d: "M12 7.5c1-3 5-3.9 5-1.5 0 1.5-2.5 1.5-5 1.5Z" },
    ],
  },
  holly: {
    label: "Holly",
    parts: [
      { d: "M11.5 13C8.5 13.3 4 12 3 8c1.6.1 2.6-.6 2.9-1.8 2 1 4.6 3 5.6 6.8Z" },
      { d: "M12.5 13c3 .3 7.5-1 8.5-5-1.6.1-2.6-.6-2.9-1.8-2 1-4.6 3-5.6 6.8Z" },
      { d: circle(10.6, 15.6, 1.6), fill: true },
      { d: circle(13.6, 15.6, 1.6), fill: true },
      { d: circle(12.1, 18.2, 1.6), fill: true },
    ],
  },
  snowflake: {
    label: "Snowflake",
    parts: [
      { d: "M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" },
      { d: "M9.5 3.8 12 6.3l2.5-2.5M9.5 20.2l2.5-2.5 2.5 2.5" },
      { d: "M3.6 10.2 7 9.3l-.9-3.4M20.4 13.8 17 14.7l.9 3.4" },
      { d: "M6.1 18.1 7 14.7l-3.4-.9M17.9 5.9 17 9.3l3.4.9" },
    ],
  },
  tree: {
    label: "Xmas tree",
    parts: [{ d: "M12 2.5 6.5 9.5h3l-4 6h4L6 21h12l-3.5-5.5h4l-4-6h3Z" }, { d: "M12 21v1.5" }],
  },
  pumpkin: {
    label: "Pumpkin",
    parts: [
      { d: "M12 7c-5 0-8.5 3.2-8.5 7S7 21 12 21s8.5-3.2 8.5-7S17 7 12 7Z" },
      { d: "M12 7c-2.2 0-3.6 3.2-3.6 7s1.4 7 3.6 7 3.6-3.2 3.6-7S14.2 7 12 7Z" },
      { d: "M12 7V4.5c0-1 .8-1.8 2-1.8" },
    ],
  },
  ghost: {
    label: "Ghost",
    parts: [
      { d: "M6 21V10a6 6 0 0 1 12 0v11l-2-2-2 2-2-2-2 2-2-2Z" },
      { d: circle(10, 10.5, 1.1), fill: true },
      { d: circle(14, 10.5, 1.1), fill: true },
    ],
  },
  bat: {
    label: "Bat",
    parts: [
      {
        d: "M12 9.5c-.6-.6-1-1.5-.8-2.5l.8.8.8-.8c.2 1-.2 1.9-.8 2.5ZM12 9.5c1.6-1.4 3.6-2 5.5-1.5 1.5.4 2.8 1.3 4.5 1.3-1.3 1.2-1.6 3-1 4.7-1.5-1-3.3-1-4.5.2-.6-1-1.8-1.3-2.8-.8-.7.4-1.3 1.2-1.7 2.1-.4-.9-1-1.7-1.7-2.1-1-.5-2.2-.2-2.8.8-1.2-1.2-3-1.2-4.5-.2.6-1.7.3-3.5-1-4.7 1.7 0 3-.9 4.5-1.3 1.9-.5 3.9.1 5.5 1.5Z",
        fill: true,
      },
    ],
  },
  diya: {
    label: "Diya",
    parts: [
      { d: "M3 13.5h18c-1 4-5 6.5-9 6.5s-8-2.5-9-6.5Z" },
      { d: "M12 3c-2 3-2.2 5.3 0 7.5 2.2-2.2 2-4.5 0-7.5Z", fill: true },
    ],
  },
  moon: {
    label: "Crescent",
    parts: [{ d: "M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z" }],
  },
  scan: {
    label: "Scan",
    parts: [
      { d: "M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" },
      { d: "M7 12h10" },
    ],
  },
  phone: {
    label: "Smartphone",
    parts: [{ d: "M7.5 2h9A2.5 2.5 0 0 1 19 4.5v15a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 19.5v-15A2.5 2.5 0 0 1 7.5 2Z" }, { d: "M11 18.5h2" }],
  },
  wifi: {
    label: "Wi-Fi",
    parts: [
      { d: "M2 9a14.5 14.5 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" },
      { d: circle(12, 19.5, 1.2), fill: true },
    ],
  },
  camera: {
    label: "Camera",
    parts: [
      { d: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z" },
      { d: circle(12, 12, 4) },
      { d: circle(17.3, 6.7, 0.9), fill: true },
    ],
  },
  at: {
    label: "@ handle",
    parts: [{ d: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm0 0v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1" }],
  },
  location: {
    label: "Location",
    parts: [{ d: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" }, { d: circle(12, 9.5, 2.5) }],
  },
};

export const DESIGN_ICON_KEYS = Object.keys(DESIGN_ICONS);

const pathCache = new Map();

function getPaths(name) {
  if (pathCache.has(name)) return pathCache.get(name);
  const icon = DESIGN_ICONS[name] ?? DESIGN_ICONS.star;
  const paths = icon.parts.map((p) => ({ path: new Path2D(p.d), fill: Boolean(p.fill) }));
  pathCache.set(name, paths);
  return paths;
}

/**
 * Draws an icon centred at (cx, cy) with the given pixel `size`.
 */
export function drawDesignIcon(ctx, name, cx, cy, size, { color = "#000", strokeWidth = 1.6, filled = false } = {}) {
  const paths = getPaths(name);
  const scale = size / 24;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = strokeWidth;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (const p of paths) {
    if (p.fill || filled) ctx.fill(p.path);
    if (!p.fill) ctx.stroke(p.path);
  }
  ctx.restore();
}
