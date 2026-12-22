import { accentHex } from "./theme";

/*
 * 下課煙火, after the user's reference (a Japanese illustrated night of 菊 fireworks): the screen
 * slowly dims to a deep-blue night, a few thin lines rise and open into rays of fine lines with a dot
 * at each tip, then the night lifts again. About 4 seconds, silent, and drawn on a canvas you can tap
 * through. The dimming is one slow fade in and out, not a flash (WCAG 2.3.1 allows up to 3 a second).
 */

const NIGHT = "#22397f";
/** How dark the night gets at its deepest. */
const NIGHT_ALPHA = 0.84;
const FADE_IN_MS = 500;
const FADE_OUT_MS = 700;
const ROCKETS = 6;
const RAYS = 44;
/** ms between one rocket and the next, after the night has come in. */
const LAUNCH_GAP = 260;
const RISE_MS = 750;
const BURST_MS = 1500;
/** px per ms², pulling the rays down a little as they fade. */
const GRAVITY = 0.00006;
/** How much of their speed rays keep each ms. */
const DRAG = 0.9972;

interface Ray {
  angle: number;
  speed: number;
}

interface Rocket {
  x: number;
  fromY: number;
  toY: number;
  launchAt: number;
  color: string;
  rays: Ray[];
  /** Fine white dots scattered in the burst, as in the reference. */
  glints: { angle: number; distance: number }[];
}

/** How far a ray has gone `t` ms after its burst, under drag, and how much gravity has pulled it. */
function rayAt(ray: Ray, t: number): { dx: number; dy: number } {
  const travel = (ray.speed * (1 - DRAG ** t)) / -Math.log(DRAG);
  return {
    dx: Math.cos(ray.angle) * travel,
    dy: Math.sin(ray.angle) * travel + 0.5 * GRAVITY * t * t,
  };
}

/** One-off fireworks over the whole screen. No-ops under reduced motion. */
export function launchFireworks(): void {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;";
  const width = window.innerWidth;
  const height = window.innerHeight;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) return;
  context.scale(scale, scale);
  document.body.appendChild(canvas);

  const colors = [...accentHex(), "#ffffff"];
  const reach = Math.min(width, height);
  // Each rocket gets its own slice of the width, in shuffled order, so they don't bunch up.
  const slices = Array.from({ length: ROCKETS }, (_, index) => index).sort(() => Math.random() - 0.5);
  const rockets: Rocket[] = Array.from({ length: ROCKETS }, (_, index) => {
    // A mix of big and small bursts, like the reference.
    const size = index % 3 === 2 ? 0.45 + Math.random() * 0.15 : 0.8 + Math.random() * 0.35;
    const speed = 0.27 * size * (reach / 400);
    return {
      x: width * (0.1 + ((slices[index] + 0.2 + Math.random() * 0.6) / ROCKETS) * 0.8),
      fromY: height + 10,
      toY: height * (size < 0.7 ? 0.35 + Math.random() * 0.15 : 0.16 + Math.random() * 0.18),
      launchAt: FADE_IN_MS * 0.6 + index * LAUNCH_GAP + Math.random() * 90,
      color: colors[index % colors.length],
      rays: Array.from({ length: RAYS }, (_, rayIndex) => ({
        angle: (rayIndex / RAYS) * Math.PI * 2 + Math.random() * 0.12,
        speed: speed * (0.88 + Math.random() * 0.24),
      })),
      glints: Array.from({ length: 10 }, () => ({
        angle: Math.random() * Math.PI * 2,
        distance: 0.3 + Math.random() * 0.9,
      })),
    };
  });
  const lastBurstEnds = Math.max(...rockets.map((rocket) => rocket.launchAt)) + RISE_MS + BURST_MS;
  const end = lastBurstEnds + FADE_OUT_MS * 0.5;

  const started = performance.now();
  const draw = (now: number) => {
    const elapsed = now - started;
    context.clearRect(0, 0, width, height);

    // The night: in slowly, out slowly once the last burst is fading.
    const fadeOutFrom = end - FADE_OUT_MS;
    const night =
      elapsed < FADE_IN_MS
        ? elapsed / FADE_IN_MS
        : elapsed > fadeOutFrom
          ? Math.max(0, 1 - (elapsed - fadeOutFrom) / FADE_OUT_MS)
          : 1;
    context.globalAlpha = NIGHT_ALPHA * night * night * (3 - 2 * night);
    context.fillStyle = NIGHT;
    context.fillRect(0, 0, width, height);
    context.lineCap = "round";

    for (const rocket of rockets) {
      const since = elapsed - rocket.launchAt;
      if (since < 0) continue;
      const rise = Math.min(1, since / RISE_MS);
      const eased = 1 - (1 - rise) ** 2;
      const y = rocket.fromY + (rocket.toY - rocket.fromY) * eased;
      const t = since - RISE_MS;
      const fade = t <= 0 ? 1 : Math.max(0, 1 - (t / BURST_MS) ** 2);
      if (fade <= 0) continue;

      // The thin rising line, left hanging under the burst and fading with it.
      const tailTop = y + 4;
      const tailBottom = Math.min(rocket.fromY, y + 40 + eased * height * 0.12);
      const tail = context.createLinearGradient(0, tailTop, 0, tailBottom);
      tail.addColorStop(0, rocket.color);
      tail.addColorStop(1, "rgba(255,255,255,0)");
      context.globalAlpha = (t <= 0 ? 0.9 : 0.6 * fade) * night;
      context.strokeStyle = tail;
      context.lineWidth = 1.2;
      context.beginPath();
      context.moveTo(rocket.x, tailTop);
      context.lineTo(rocket.x, tailBottom);
      context.stroke();
      if (t <= 0) continue;

      // 菊: fine rays whose inner end follows behind, each with a dot at its tip.
      context.globalAlpha = fade * night;
      context.strokeStyle = rocket.color;
      context.fillStyle = rocket.color;
      context.lineWidth = 1.4;
      for (const ray of rocket.rays) {
        const tip = rayAt(ray, t);
        const inner = rayAt(ray, t * 0.15);
        context.beginPath();
        context.moveTo(rocket.x + inner.dx, rocket.toY + inner.dy);
        context.lineTo(rocket.x + tip.dx, rocket.toY + tip.dy);
        context.stroke();
        context.beginPath();
        context.arc(rocket.x + tip.dx, rocket.toY + tip.dy, 1.6, 0, Math.PI * 2);
        context.fill();
      }
      const spread = rayAt(rocket.rays[0], t);
      const radius = Math.hypot(spread.dx, spread.dy - 0.5 * GRAVITY * t * t);
      context.fillStyle = "#ffffff";
      for (const glint of rocket.glints) {
        context.beginPath();
        context.arc(
          rocket.x + Math.cos(glint.angle) * radius * glint.distance,
          rocket.toY + Math.sin(glint.angle) * radius * glint.distance + 0.5 * GRAVITY * t * t,
          1.1,
          0,
          Math.PI * 2,
        );
        context.fill();
      }
    }
    context.globalAlpha = 1;
    if (elapsed < end) requestAnimationFrame(draw);
    else canvas.remove();
  };
  requestAnimationFrame(draw);
  // In case frames stop (a hidden tab), don't leave the canvas behind.
  window.setTimeout(() => canvas.remove(), end + 1000);
}
