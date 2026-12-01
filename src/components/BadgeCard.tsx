import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { LEVEL_NAMES, type BadgeDef } from "../services/achievements/achievements";
import { useMedalTilt } from "../hooks/useMedalTilt";
import { BadgeArt, MedalDisc } from "./Medal";
import { toDateKey } from "../services/scheduling/dateKey";
import { formatDateRange } from "../lib/formatDate";

interface BadgeCardProps {
  badge: BadgeDef;
  /** From 1. */
  level: number;
  /** Absent while it isn't earned yet: the card then shows how far along it is. */
  earnedAt?: string;
  count: number;
  onClose: () => void;
}

const MEDAL_SIZE = 224;
/** One badge up close. An earned one is a medal: sliding a finger (or the mouse) over it tilts it and moves the light. */
export function BadgeCard({ badge, level, earnedAt, count, onClose }: BadgeCardProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { relightRef, handlers } = useMedalTilt();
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

  const goal = badge.levels[level - 1];
  const earnedKey = earnedAt && toDateKey(new Date(earnedAt));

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
        {...(earnedKey ? handlers : undefined)}
        className="w-full max-w-72 touch-none outline-none select-none"
      >
        <div className="overflow-hidden rounded-3xl border-2 border-ink bg-cream text-ink shadow-xl dark:border-white/30 dark:bg-ink dark:text-white">
          <div
            className="badge-medal-stage grid h-[min(17rem,44vh)] place-items-center bg-[radial-gradient(circle_at_50%_40%,#2b2f3d,#0e0f15)]"
            aria-hidden="true"
          >
            {earnedKey ? (
              <div className="badge-medal aspect-square h-[82%]">
                <MedalDisc badge={badge} level={level} size={MEDAL_SIZE} relightRef={relightRef} />
              </div>
            ) : (
              <div className="medal-recess grid size-[min(12rem,31vh)] place-items-center rounded-full text-white/30">
                <BadgeArt badge={badge} className="size-1/2" />
              </div>
            )}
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
            <p className="mt-1 text-sm font-bold">{badge.rule.replace("{n}", String(goal))}</p>
            <p className="mt-1 text-xs font-bold text-ink/70 dark:text-white/70">
              {earnedKey
                ? `${formatDateRange(earnedKey, earnedKey)} 拿到`
                : goal > 1
                  ? `現在 ${Math.min(count, goal)} ${badge.unit},還差 ${Math.max(0, goal - count)} ${badge.unit}`
                  : "還沒拿到"}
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
