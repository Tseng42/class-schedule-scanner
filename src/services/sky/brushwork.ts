import { strokeColor, type SkyLook } from "./sky";

/*
 * Van Gogh-style brush strokes: short curved dabs that follow a swirling flow. Where each stroke
 * sits never changes, so as the minutes pass only the colors move.
 */

export const SKY_HEIGHT = 240;
/** Square px of sky per stroke. */
const AREA_PER_STROKE = 40;
/** The title and date sit inside this; strokes there are calmer. */
const TEXT_RIGHT = 150;
const TEXT_BOTTOM = 130;

/** Centers as [fraction across, px down, spin, strength]. */
const SWIRLS = [
  [0.72, 62, 1, 90],
  [0.42, 112, -1, 70],
  [0.95, 138, -1, 60],
  [0.1, 26, 1, 50],
  [0.22, 190, 1, 70],
];

/** Moon paint: mostly the pale yellow it has always been, with a few warmer, whiter and shadowed strokes. */
const MOON_PAINT = ["#f4eccb", "#f4eccb", "#fbf6e0", "#f0dc9a", "#e3cf8c", "#d8c48c"];
const MOON_RADIUS = 0.43;

/** How strongly the unlit side shows: the glow the Earth throws on it, only just there. */
const EARTHSHINE = 0.16;

/** The moon, its lit part in short strokes that curl around its middle, in a square `size` px wide. */
export function paintMoon(context: CanvasRenderingContext2D, size: number, lit: number, waxing: boolean): void {
  const random = seededRandom(11);
  const radius = size * MOON_RADIUS;
  context.clearRect(0, 0, size, size);
  context.save();
  context.translate(size / 2, size / 2);
  // The lit side faces the sun, which is below the moon's right after sunset and below its left before sunrise.
  if (!waxing) context.scale(-1, 1);
  context.rotate(Math.PI / 9);
  context.globalAlpha = EARTHSHINE;
  context.fillStyle = MOON_PAINT[0];
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  context.beginPath();
  context.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
  context.ellipse(0, 0, radius * Math.abs(1 - 2 * lit), radius, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5);
  context.closePath();
  context.fill();
  context.clip();
  context.lineCap = "round";
  for (let index = 0; index < 110; index += 1) {
    const out = Math.sqrt(random()) * radius;
    const from = random() * Math.PI * 2;
    context.strokeStyle = MOON_PAINT[Math.floor(random() * MOON_PAINT.length)];
    context.lineWidth = size * (0.03 + random() * 0.035);
    context.beginPath();
    context.arc(0, 0, out, from, from + Math.min(1.6, (size * 0.16) / Math.max(out, 1)));
    context.stroke();
  }
  context.restore();
}

function seededRandom(start: number): () => number {
  let seed = start;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** How close a point is to the title: 1 on it, easing to 0 over 60px. */
function nearText(x: number, y: number): number {
  const away = Math.max(x - TEXT_RIGHT, y - TEXT_BOTTOM, 0);
  return Math.max(0, 1 - away / 60);
}

export function paintSky(context: CanvasRenderingContext2D, width: number, look: SkyLook, dark: boolean): void {
  const random = seededRandom(7);
  const ramp = dark ? look.dark : look.light;
  const base = context.createLinearGradient(0, 0, 0, SKY_HEIGHT);
  ramp.forEach((color, index) => base.addColorStop(index / (ramp.length - 1), color));
  context.fillStyle = base;
  context.fillRect(0, 0, width, SKY_HEIGHT);
  context.lineCap = "round";
  const count = Math.round((width * SKY_HEIGHT) / AREA_PER_STROKE);
  for (let index = 0; index < count; index += 1) {
    let x = random() * width;
    let y = random() * SKY_HEIGHT;
    const calm = nearText(x, y);
    const strength = 1 - 0.65 * calm;
    const shade = (random() - 0.45) * 0.42 * strength;
    const accent = random() < 0.14 ? 0.65 * strength : 0;
    const height = y / SKY_HEIGHT + (random() - 0.5) * 0.16;
    context.strokeStyle = strokeColor(look, dark, height, shade, accent);
    context.lineWidth = 2 + random() * 1.8;
    context.beginPath();
    context.moveTo(x, y);
    for (let step = 0; step < 6; step += 1) {
      let flowX = 1;
      let flowY = 0;
      for (const [across, down, spin, power] of SWIRLS) {
        const dx = x - across * width;
        const dy = y - down;
        const pull = (spin * power) / (dx * dx + dy * dy + 80);
        flowX -= dy * pull;
        flowY += dx * pull;
      }
      const length = Math.hypot(flowX, flowY) || 1;
      x += (flowX / length) * 3;
      y += (flowY / length) * 3;
      context.lineTo(x, y);
    }
    context.stroke();
  }
}
