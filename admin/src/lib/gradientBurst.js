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

let waveConfig = {
  waveEnabled: true,
  waveOpacity: 0.6,
  waveMode: "random",
  waveColor: "#8ab4ff",
  waveGradient: { colors: ["#8ab4ff", "#a78bfa"], angle: 135 },
};

/** Updates the live click-wave appearance settings from AdminSetting. */
export function setWaveConfig(next) {
  if (!next || typeof next !== "object") return;
  waveConfig = { ...waveConfig, ...next };
}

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
  if (waveConfig.waveEnabled === false) return;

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

  const light = document.documentElement.getAttribute("data-theme") === "light";
  const lumTrail = light ? 56 : 68;
  const lumCrest = light ? 52 : 66;

  let colorA;
  let colorB;
  if (waveConfig.waveMode === "solid" && waveConfig.waveColor) {
    colorA = waveConfig.waveColor;
    colorB = waveConfig.waveColor;
  } else if (
    waveConfig.waveMode === "gradient" &&
    Array.isArray(waveConfig.waveGradient?.colors) &&
    waveConfig.waveGradient.colors.length > 0
  ) {
    colorA = waveConfig.waveGradient.colors[0];
    colorB = waveConfig.waveGradient.colors[1] ?? colorA;
  } else {
    const hueA = pickHue();
    const hueB = (hueA + 35 + Math.random() * 35) % 360;
    colorA = `hsl(${hueA} 95% ${lumCrest}%)`;
    colorB = `hsl(${hueB} 95% ${lumTrail}%)`;
  }

  const crestColor = light
    ? `color-mix(in srgb, ${colorA} 55%, transparent)`
    : "rgb(255 255 255 / 0.80)";
  const effectiveOpacity = Math.min(1, Math.max(0, opacity * ((waveConfig.waveOpacity ?? 0.6) / 0.6)));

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
      `transparent 0%, ` +
      `transparent 36%, ` +
      `color-mix(in srgb, ${colorB} 10%, transparent) 56%, ` +
      `color-mix(in srgb, ${colorB} 28%, transparent) 72%, ` +
      `color-mix(in srgb, ${colorA} 70%, transparent) 82%, ` +
      `${crestColor} ${CREST * 100}%, ` +
      `color-mix(in srgb, ${colorA} 30%, transparent) 91%, ` +
      `transparent 97%)`,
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
      { opacity: effectiveOpacity, offset: 0.08 },
      { opacity: effectiveOpacity * 0.85, offset: 0.65 },
      { opacity: 0 },
    ],
    { duration: ms, fill: "forwards", easing: "linear" },
  );

  fade.onfinish = () => layer.remove();
  fade.oncancel = () => layer.remove();
}
