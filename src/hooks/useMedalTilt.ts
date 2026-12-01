import { useEffect, useRef, type PointerEvent } from "react";
import { RESTING_LIGHT, type Light } from "../services/achievements/medal";

const MAX_TILT_DEGREES = 14;
/**
 * How long the light takes to catch up, in ms. Slow enough that rubbing back and forth quickly doesn't
 * make the whole medal flash (WCAG 2.3.1), and the same on 60 Hz and 120 Hz screens.
 */
const LIGHT_LAG = 400;

/** Tilts the medal inside an element, and moves the light on it, as a finger (or the mouse) slides over. */
export function useMedalTilt() {
  const relightRef = useRef<((light: Light) => void) | null>(null);
  const lightRef = useRef<{ now: Light; goal: Light; frame: number }>({
    now: RESTING_LIGHT,
    goal: RESTING_LIGHT,
    frame: 0,
  });

  const moveLight = (goal: Light) => {
    const light = lightRef.current;
    light.goal = goal;
    if (light.frame) return;
    let last = performance.now();
    const step = (time: number) => {
      const ease = 1 - Math.exp(-Math.max(0, time - last) / LIGHT_LAG);
      last = time;
      const dx = light.goal.x - light.now.x;
      const dy = light.goal.y - light.now.y;
      const arrived = Math.abs(dx) + Math.abs(dy) < 0.01;
      light.now = arrived ? light.goal : { x: light.now.x + dx * ease, y: light.now.y + dy * ease };
      relightRef.current?.(light.now);
      light.frame = arrived ? 0 : requestAnimationFrame(step);
    };
    light.frame = requestAnimationFrame(step);
  };

  useEffect(() => {
    const light = lightRef.current;
    return () => {
      cancelAnimationFrame(light.frame);
      light.frame = 0;
    };
  }, []);

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const panel = event.currentTarget;
    const box = panel.getBoundingClientRect();
    const across = Math.min(1, Math.max(-1, ((event.clientX - box.left) / box.width) * 2 - 1));
    const up = Math.min(1, Math.max(-1, 1 - ((event.clientY - box.top) / box.height) * 2));
    panel.dataset.held = "";
    panel.style.setProperty("--tilt-x", `${up * MAX_TILT_DEGREES}deg`);
    panel.style.setProperty("--tilt-y", `${across * MAX_TILT_DEGREES}deg`);
    moveLight({ x: across, y: up });
  };

  const release = (event: PointerEvent<HTMLDivElement>) => {
    const panel = event.currentTarget;
    delete panel.dataset.held;
    panel.style.removeProperty("--tilt-x");
    panel.style.removeProperty("--tilt-y");
    if (lightRef.current.now !== RESTING_LIGHT) moveLight(RESTING_LIGHT);
  };

  const handlers = {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      // A press on a button must reach it, not be captured here.
      if ((event.target as HTMLElement).closest("button")) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      follow(event);
    },
    onPointerMove: follow,
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
  };

  return { relightRef, handlers };
}
