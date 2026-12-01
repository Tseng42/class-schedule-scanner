import { useEffect, useRef } from "react";
import { SKY_HEIGHT, paintMoon, paintSky } from "../services/sky/brushwork";
import type { SkyLook } from "../services/sky/sky";

/** Percent across, px down, px wide. On the left they stay above the title, so they never sit behind the text. */
const STARS: [number, number, number][] = [
  [4, 12, 1.5],
  [13, 22, 1],
  [22, 9, 2],
  [31, 24, 1],
  [38, 14, 1.5],
  [46, 34, 1],
  [49, 82, 1.5],
  [52, 12, 1],
  [56, 58, 2],
  [61, 28, 1],
  [64, 96, 1],
  [67, 70, 1.5],
  [70, 14, 2],
  [74, 46, 1],
  [77, 88, 1],
  [80, 26, 1.5],
  [83, 64, 1],
  [86, 10, 1],
  [89, 42, 2],
  [92, 78, 1.5],
  [95, 22, 1],
  [97, 56, 1],
];

const MOON_SIZE = 32;
/** Less lit than this, within a day or so of new moon, there's nothing to see. */
const MOON_MIN_LIT = 0.02;

function Moon({ lit, waxing, left, top }: { lit: number; waxing: boolean; left: string; top: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const scale = Math.max(2, Math.ceil(window.devicePixelRatio || 1));
    canvas.width = MOON_SIZE * scale;
    canvas.height = MOON_SIZE * scale;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    paintMoon(context, MOON_SIZE, lit, waxing);
  }, [lit, waxing]);

  return <canvas ref={canvasRef} className="absolute size-8 -translate-x-1/2 -translate-y-1/2" style={{ left, top }} />;
}

function layer(colors: string[]): string {
  return `linear-gradient(to bottom, ${colors.join(", ")})`;
}

/**
 * The sky behind the home screen's title, fading into the page below it. The sun and moon keep
 * to the right half, clear of the title and date.
 */
export function HomeSky({ look }: { look: SkyLook }) {
  const { isDay } = look.sun;
  const { moon } = look;
  const moonShows = !isDay && moon.isUp && moon.lit >= MOON_MIN_LIT;
  const progress = isDay ? look.sun.progress : moon.progress;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const across = 56 + progress * 34;
  const left = `${across}%`;
  const top = 84 - Math.sin(progress * Math.PI) * 46;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const darkMode = window.matchMedia("(prefers-color-scheme: dark)");
    const paint = () => {
      const width = canvas.clientWidth;
      if (width === 0) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = SKY_HEIGHT * scale;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      paintSky(context, width, look, darkMode.matches);
    };
    paint();
    const resize = new ResizeObserver(paint);
    resize.observe(canvas);
    darkMode.addEventListener("change", paint);
    return () => {
      resize.disconnect();
      darkMode.removeEventListener("change", paint);
    };
  }, [look]);

  return (
    <div
      aria-hidden="true"
      data-home-sky
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-60 overflow-hidden"
      style={{
        maskImage: "linear-gradient(to bottom, black 50%, transparent)",
        WebkitMaskImage: "linear-gradient(to bottom, black 50%, transparent)",
      }}
    >
      <div className="absolute inset-0 dark:hidden" style={{ background: layer(look.light) }} />
      <div className="absolute inset-0 hidden dark:block" style={{ background: layer(look.dark) }} />
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      {look.stars > 0 &&
        STARS.filter(
          // The moon's dark side still hides what's behind it.
          ([x, y]) => !moonShows || Math.hypot(((x - across) / 100) * window.innerWidth, y - top) > MOON_SIZE / 2,
        ).map(([x, y, size]) => (
          <span
            key={`${x}-${y}`}
            className="absolute rounded-full bg-white"
            style={{ left: `${x}%`, top: y, width: size, height: size, opacity: look.stars * 0.8 }}
          />
        ))}
      {isDay && (
        <span
          className="absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ffe9a3] dark:bg-[#d9a441]"
          style={{ left, top, boxShadow: "0 0 24px 6px rgb(255 225 140 / 0.45)" }}
        />
      )}
      {moonShows && <Moon lit={moon.lit} waxing={moon.waxing} left={left} top={top} />}
    </div>
  );
}
