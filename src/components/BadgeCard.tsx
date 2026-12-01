import { useEffect, useRef, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { LEVEL_NAMES, metalOf, type BadgeDef } from "../services/achievements/achievements";
import { RESTING_LIGHT, type Light } from "../services/achievements/medal";
import { Medal } from "./Medal";
import { toDateKey } from "../services/scheduling/dateKey";
import { formatDateRange } from "../lib/formatDate";

interface BadgeCardProps {
  badge: BadgeDef;
  /** The highest level earned, from 1. */
  level: number;
  earnedAt: string;
  onClose: () => void;
}

const MEDAL_SIZE = 224;
const EDGE_DEPTHS = [-12, -9, -6, -3];
const MAX_TILT_DEGREES = 14;
/**
 * How long the light takes to catch up, in ms. Slow enough that rubbing back and forth quickly doesn't
 * make the whole medal flash (WCAG 2.3.1), and the same on 60 Hz and 120 Hz screens.
 */
const LIGHT_LAG = 400;

/** One earned badge as a medal: sliding a finger (or the mouse) over it tilts it and moves the light. */
export function BadgeCard({ badge, level, earnedAt, onClose }: BadgeCardProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const relightRef = useRef<((light: Light) => void) | null>(null);
  const lightRef = useRef<{ now: Light; goal: Light; frame: number }>({
    now: RESTING_LIGHT,
    goal: RESTING_LIGHT,
    frame: 0,
  });
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
      // The close button is the only control, so Tab has nowhere else to go.
      if (event.key === "Tab") {
        event.preventDefault();
        panelRef.current?.querySelector("button")?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      opener?.focus();
    };
  }, []);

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

  const earnedKey = toDateKey(new Date(earnedAt));

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-ink/60 p-4"
      data-swipe-ignore
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="badge-card-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => {
          // A press on the close button must reach it, not be captured by the card.
          if ((event.target as HTMLElement).closest("button")) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          follow(event);
        }}
        onPointerMove={follow}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        className="w-full max-w-72 touch-none outline-none select-none"
      >
        <div className="overflow-hidden rounded-3xl border-2 border-ink bg-cream text-ink shadow-xl dark:border-white/30 dark:bg-ink dark:text-white">
          <div
            className="badge-medal-stage grid h-[min(17rem,44vh)] place-items-center bg-[radial-gradient(circle_at_50%_40%,#2b2f3d,#0e0f15)]"
            aria-hidden="true"
          >
            <div className="badge-medal aspect-square h-[82%]">
              {EDGE_DEPTHS.map((depth) => (
                <span
                  key={depth}
                  className={`badge-medal-edge medal-edge-${metalOf(badge, level)}`}
                  style={{ "--depth": `${depth}px` } as CSSProperties}
                />
              ))}
              <Medal
                badge={badge}
                level={level}
                size={MEDAL_SIZE}
                relightRef={relightRef}
                className="relative size-full"
              />
            </div>
          </div>
          <div className="px-5 pt-4 pb-3">
            <p id="badge-card-title" className="flex flex-wrap items-center gap-2 text-xl font-black">
              {badge.name}
              {badge.levels.length > 1 && (
                <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-black text-lime dark:bg-lime dark:text-ink">
                  {LEVEL_NAMES[level - 1]}
                </span>
              )}
            </p>
            <p className="mt-1 text-sm font-bold">{badge.rule.replace("{n}", String(badge.levels[level - 1]))}</p>
            <p className="mt-1 text-xs font-bold text-ink/70 dark:text-white/70">
              {formatDateRange(earnedKey, earnedKey)} 拿到
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                aria-label="關閉"
                className="-mr-2 grid size-11 place-items-center rounded-full text-2xl leading-none font-black"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
