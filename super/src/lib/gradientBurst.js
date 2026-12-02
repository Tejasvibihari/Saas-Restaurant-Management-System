/**
 * Framework-free core of the click "water wave" effect.
 *
 * On click, ONE soft ring of color leaves the cursor in every direction, like
 * a ripple on water, and travels until it reaches the walls of the host
 * element, where it dissolves. The ring has a bright, glassy crest with a
 * short luminous trail behind it.
 *
 * The host element must be `position: relative` (the function sets it),
 * ideally with `isolation: isolate` + `overflow: hidden` so the wave is
 * clipped by rounded corners and sits behind the host's content. The UI
 * components in src/components/ui already do this.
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

// Where the bright crest sits inside the wave layer (0-1 of its radius).
const CREST = 0.86;

// Water decelerates gently as it spreads: calm start, long soft landing.
const WAVE_EASING = "cubic-bezier(0.25, 0.46, 0.45, 0.94)";

/**
 * @param {HTMLElement} host
 * @param {number} clientX
 * @param {number} clientY
 * @param {{ opacity?: number, duration?: number }} options
 *   opacity   peak strength of the wave (0-1)
 *   duration  ms; by default it scales with the distance the wave must
 *             travel, so big cards and small buttons feel equally fast
 */
export function spawnGradientBurst(host, clientX, clientY, { opacity = 0.6, duration } = {}) {
  const rect = host.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;

  // Distance from the cursor to the farthest corner: the wave must reach it.
  const reach = Math.hypot(
    Math.max(x, rect.width - x),
    Math.max(y, rect.height - y),
  );
  // Layer radius so the crest lands exactly on that corner at the end.
  const radius = (reach / CREST) * 1.02;
  const ms = duration ?? Math.min(1900, Math.max(800, 600 + reach * 2.2));

  const hueA = pickHue();
  const hueB = (hueA + 35 + Math.random() * 35) % 360;

  // On the light theme pastel colors vanish against white surfaces, so the
  // wave uses deeper colors and a tinted (instead of white) crest.
  const light = document.documentElement.getAttribute("data-theme") === "light";
  const lumTrail = light ? 56 : 68;
  const lumCrest = light ? 52 : 66;
  const crestColor = light
    ? `hsl(${hueA} 90% 44% / 0.55)`
    : "rgb(255 255 255 / 0.80)";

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
    // Transparent middle -> soft luminous trail -> colored crest with a thin
    // white highlight (the "glass" edge) -> quick fade just beyond it.
    background:
      `radial-gradient(circle closest-side, ` +
      `hsl(${hueB} 95% ${lumTrail}% / 0) 0%, ` +
      `hsl(${hueB} 95% ${lumTrail}% / 0) 36%, ` +
      `hsl(${hueB} 95% ${lumTrail}% / 0.10) 56%, ` +
      `hsl(${hueB} 95% ${lumTrail}% / 0.28) 72%, ` +
      `hsl(${hueA} 95% ${lumCrest}% / 0.70) 82%, ` +
      `${crestColor} ${CREST * 100}%, ` +
      `hsl(${hueA} 95% ${lumCrest}% / 0.30) 91%, ` +
      `hsl(${hueA} 95% ${lumCrest}% / 0) 97%)`,
  });
  host.appendChild(layer);

  // Size and brightness are animated separately so the wave can decelerate
  // like water while its brightness fades on a calmer, linear curve.
  layer.animate(
    [{ transform: "scale(0.04)" }, { transform: "scale(1)" }],
    { duration: ms, fill: "forwards", easing: WAVE_EASING },
  );

  const fade = layer.animate(
    [
      { opacity: 0 },
      { opacity, offset: 0.08 },
      { opacity: opacity * 0.85, offset: 0.65 },
      { opacity: 0 },
    ],
    { duration: ms, fill: "forwards", easing: "linear" },
  );

  fade.onfinish = () => layer.remove();
  fade.oncancel = () => layer.remove();
}
