/**
 * Framework-free core of the click-gradient effect.
 * A soft gradient in a random color starts at the click point, grows until it
 * covers the whole host element, then fades out.
 *
 * The host element must be `position: relative` (or the function sets it),
 * ideally with `isolation: isolate` + `overflow: hidden` so the gradient stays
 * inside rounded corners and behind the host's content. The UI components in
 * src/components/ui already do this.
 */

// Curated hues keep the colors vivid but harmonious on the dark theme.
const HUES = [210, 160, 275, 325, 28, 190, 48, 350];
let lastHue = -1;

function pickHue() {
  let hue;
  do {
    hue = HUES[Math.floor(Math.random() * HUES.length)];
  } while (hue === lastHue);
  lastHue = hue;
  return hue + Math.round(Math.random() * 16 - 8); // small jitter
}

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function spawnGradientBurst(host, clientX, clientY, { opacity, duration }) {
  const rect = host.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;

  // Radius needed to reach the farthest corner from the click point.
  const radius = Math.hypot(
    Math.max(x, rect.width - x),
    Math.max(y, rect.height - y),
  );

  const hueA = pickHue();
  const hueB = (hueA + 40 + Math.random() * 40) % 360;

  if (getComputedStyle(host).position === "static") {
    host.style.position = "relative";
  }

  const layer = document.createElement("span");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, {
    position: "absolute",
    left: `${x}px`,
    top: `${y}px`,
    width: `${radius * 2}px`,
    height: `${radius * 2}px`,
    marginLeft: `${-radius}px`,
    marginTop: `${-radius}px`,
    borderRadius: "9999px",
    pointerEvents: "none",
    zIndex: "-1", // above the host background, below its content
    opacity: "0",
    willChange: "transform, opacity",
    background:
      `radial-gradient(circle closest-side, ` +
      `hsl(${hueA} 90% 62% / 0.95) 0%, ` +
      `hsl(${hueB} 90% 58% / 0.7) 55%, ` +
      `hsl(${hueB} 90% 58% / 0) 100%)`,
  });
  host.appendChild(layer);

  const animation = layer.animate(
    [
      {
        transform: "scale(0)",
        opacity,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      { transform: "scale(1)", opacity, offset: 0.55, easing: "ease-in" },
      { transform: "scale(1)", opacity: 0 },
    ],
    { duration, fill: "forwards" },
  );

  animation.onfinish = () => layer.remove();
  animation.oncancel = () => layer.remove();
}
