import { useEffect, useRef, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { LEVEL_NAMES, foilOf, type BadgeDef } from "../services/achievements/achievements";
import { toDateKey } from "../services/scheduling/dateKey";
import { formatDateRange } from "../lib/formatDate";

interface BadgeCardProps {
  badge: BadgeDef;
  /** The highest level earned, from 1. */
  level: number;
  earnedAt: string;
  onClose: () => void;
}

const MAX_TILT_DEGREES = 14;

/** One earned badge as a foil card: sliding a finger (or the mouse) over it tilts it and moves the shine. */
export function BadgeCard({ badge, level, earnedAt, onClose }: BadgeCardProps) {
  const panelRef = useRef<HTMLDivElement>(null);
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

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const panel = event.currentTarget;
    // The frame doesn't tilt, so measuring it instead of the card keeps the shine steady.
    const box = panel.getBoundingClientRect();
    const across = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const down = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
    panel.dataset.held = "";
    panel.style.setProperty("--foil-x", `${across * 100}%`);
    panel.style.setProperty("--foil-y", `${down * 100}%`);
    panel.style.setProperty("--tilt-x", `${(0.5 - down) * 2 * MAX_TILT_DEGREES}deg`);
    panel.style.setProperty("--tilt-y", `${(across - 0.5) * 2 * MAX_TILT_DEGREES}deg`);
  };

  const release = (event: PointerEvent<HTMLDivElement>) => {
    const panel = event.currentTarget;
    delete panel.dataset.held;
    for (const name of ["--foil-x", "--foil-y", "--tilt-x", "--tilt-y"]) panel.style.removeProperty(name);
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
        className="badge-card w-full max-w-72 touch-none outline-none select-none"
      >
        <div className="badge-card-face overflow-hidden rounded-3xl border-2 border-ink bg-cream text-ink shadow-xl dark:border-white/30 dark:bg-ink dark:text-white">
          <div
            className={`relative grid h-[min(15rem,40vh)] place-items-center foil-${foilOf(badge, level)}`}
            aria-hidden="true"
          >
            <span className="text-[min(6.5rem,24vh)] leading-none">{badge.emoji}</span>
            <span className="badge-card-glare absolute inset-0" />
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
