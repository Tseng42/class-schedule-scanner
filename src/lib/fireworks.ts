import { accentHex } from "./theme";

/*
 * 下課煙火: a few rockets rise from the bottom of the screen and burst into the timetable's colors,
 * then the sparks fall and fade. About 3 seconds, silent, and drawn on a canvas you can tap through.
 * Nothing flashes the whole screen (WCAG 2.3.1): only the sparks themselves are bright.
 */

/** A warm gold among the timetable colors, the classic firework color. */
const GOLD = "#f2ac00";
const ROCKETS = 5;
const SPARKS = 56;
/** ms between one rocket and the next. */
const LAUNCH_GAP = 220;
const RISE_MS = 700;
const BURST_MS = 1500;
/** px per ms², pulling the sparks down. */
const GRAVITY = 0.00018;
/** How much of their speed sparks keep each ms. */
const DRAG = 0.9975;

interface Spark {
  angle: number;
  speed: number;
  size: number;
  white: boolean;
}

interface Rocket {
  x: number;
  fromY: number;
  toY: number;
  launchAt: number;
  color: string;
  edge: string;
  sparks: Spark[];
}

/** The color a little darker, for the outline that keeps pale sparks visible on a light page. */
function darker(hex: string): string {
  const value = parseInt(hex.slice(1, 7), 16);
  const channel = (shift: number) => Math.round(((value >> shift) & 255) * 0.6);
  return `rgb(${channel(16)} ${channel(8)} ${channel(0)})`;
}

/** Where a spark is `t` ms after its burst, under drag and gravity. */
function sparkAt(spark: Spark, t: number): { dx: number; dy: number } {
  // Distance with velocity decaying as DRAG^t: v0 * (1 - DRAG^t) / -ln(DRAG).
  const travel = (spark.speed * (1 - DRAG ** t)) / -Math.log(DRAG);
  return {
    dx: Math.cos(spark.angle) * travel,
    dy: Math.sin(spark.angle) * travel + 0.5 * GRAVITY * t * t,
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

  const colors = [...accentHex(), GOLD];
  const reach = Math.min(width, height);
  // Each rocket gets its own slice of the width, in shuffled order, so they don't bunch up.
  const slices = Array.from({ length: ROCKETS }, (_, index) => index).sort(() => Math.random() - 0.5);
  const rockets: Rocket[] = Array.from({ length: ROCKETS }, (_, index) => {
    const color = colors[index % colors.length];
    return {
      x: width * (0.12 + ((slices[index] + 0.2 + Math.random() * 0.6) / ROCKETS) * 0.76),
      fromY: height + 10,
      toY: height * (0.12 + Math.random() * 0.23),
      launchAt: index * LAUNCH_GAP + Math.random() * 80,
      color,
      edge: darker(color),
      sparks: Array.from({ length: SPARKS }, (_, sparkIndex) => ({
        angle: (sparkIndex / SPARKS) * Math.PI * 2 + Math.random() * 0.2,
        speed: (0.16 + Math.random() * 0.12) * (reach / 400),
        size: 2 + Math.random() * 1.6,
        white: Math.random() < 0.12,
      })),
    };
  });
  const end = Math.max(...rockets.map((rocket) => rocket.launchAt)) + RISE_MS + BURST_MS;

  const started = performance.now();
  const draw = (now: number) => {
    const elapsed = now - started;
    context.clearRect(0, 0, width, height);
    for (const rocket of rockets) {
      const since = elapsed - rocket.launchAt;
      if (since < 0) continue;
      if (since < RISE_MS) {
        // Rising: a short tail that slows near the top.
        const eased = 1 - (1 - since / RISE_MS) ** 2;
        const y = rocket.fromY + (rocket.toY - rocket.fromY) * eased;
        context.strokeStyle = rocket.edge;
        context.lineWidth = 3;
        context.lineCap = "round";
        context.beginPath();
        context.moveTo(rocket.x, y);
        context.lineTo(rocket.x, y + 22 * (1 - eased) + 6);
        context.stroke();
        continue;
      }
      const t = since - RISE_MS;
      if (t > BURST_MS) continue;
      const fade = 1 - (t / BURST_MS) ** 2;
      context.globalAlpha = fade;
      for (const spark of rocket.sparks) {
        const { dx, dy } = sparkAt(spark, t);
        const before = sparkAt(spark, Math.max(0, t - 60));
        const x = rocket.x + dx;
        const y = rocket.toY + dy;
        context.strokeStyle = spark.white ? "#ffffff" : rocket.color;
        context.lineWidth = spark.size;
        context.lineCap = "round";
        context.beginPath();
        context.moveTo(rocket.x + before.dx, rocket.toY + before.dy);
        context.lineTo(x, y);
        context.stroke();
        context.fillStyle = spark.white ? "#ffffff" : rocket.color;
        context.strokeStyle = rocket.edge;
        context.lineWidth = 0.75;
        context.beginPath();
        context.arc(x, y, spark.size * 0.8, 0, Math.PI * 2);
        context.fill();
        context.stroke();
      }
      context.globalAlpha = 1;
    }
    if (elapsed < end) requestAnimationFrame(draw);
    else canvas.remove();
  };
  requestAnimationFrame(draw);
  // In case frames stop (a hidden tab), don't leave the canvas behind.
  window.setTimeout(() => canvas.remove(), end + 1000);
}
