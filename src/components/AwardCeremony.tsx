import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LEVEL_NAMES, parseLevelKey, type BadgeDef } from "../services/achievements/achievements";
import { RESTING_LIGHT } from "../services/achievements/medal";
import { useMedalTilt } from "../hooks/useMedalTilt";
import { burstConfetti } from "../lib/confetti";
import { MedalDisc } from "./Medal";

interface AwardCeremonyProps {
  /** Newly earned badge levels (see levelKey), in the order to award them. */
  keys: string[];
  /** Called as each one is put away, and with all that are left when skipping. */
  onTaken: (keys: string[]) => void;
}

/** ms from the start of one medal's turn; keep in step with the award-* animations in index.css. */
const FACING = 3000;
const SWEEP = 650;
const DONE = 4000;
/** Taps this soon after something changed were meant for what was there before. */
const TAP_GRACE = 400;
const MEDAL_SIZE = 256;

function prefersStill(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface AwardProps {
  badge: BadgeDef;
  level: number;
  /** How many come after this one. */
  remaining: number;
  onTake: () => void;
  onSkipAll: () => void;
}

/** One medal's turn: it rises slowly turning, holds, spins to face you, and the light sweeps across once. */
function Award({ badge, level, remaining, onTake, onSkipAll }: AwardProps) {
  const [done, setDone] = useState(prefersStill);
  const { relightRef, handlers } = useMedalTilt();
  const panelRef = useRef<HTMLDivElement>(null);
  const takeRef = useRef<HTMLButtonElement>(null);
  const cheeredRef = useRef(false);
  const changedAtRef = useRef(0);
  const onTakeRef = useRef(onTake);
  onTakeRef.current = onTake;

  useEffect(() => {
    changedAtRef.current = performance.now();
    if (done) {
      relightRef.current?.(RESTING_LIGHT);
      takeRef.current?.focus({ preventScroll: true });
      if (!cheeredRef.current) burstConfetti();
      cheeredRef.current = true;
      return;
    }
    panelRef.current?.focus();
    const startedAt = performance.now();
    let frame = 0;
    const sweep = (time: number) => {
      const across = (time - startedAt - FACING) / SWEEP;
      if (across >= 0 && across <= 1) relightRef.current?.({ x: across * 2.4 - 1.2, y: 0.3 });
      if (across <= 1) frame = requestAnimationFrame(sweep);
      else relightRef.current?.(RESTING_LIGHT);
    };
    frame = requestAnimationFrame(sweep);
    const cheer = window.setTimeout(() => {
      cheeredRef.current = true;
      burstConfetti();
    }, FACING);
    const finish = window.setTimeout(() => setDone(true), DONE);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(cheer);
      window.clearTimeout(finish);
    };
  }, [done, relightRef]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onTakeRef.current();
      if (event.key === "Tab") {
        event.preventDefault();
        const buttons = [...(panelRef.current?.querySelectorAll("button") ?? [])].filter((button) => !button.disabled);
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.shiftKey ? (at <= 0 ? buttons.length - 1 : at - 1) : (at + 1) % buttons.length;
        buttons[next]?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const settled = () => performance.now() - changedAtRef.current > TAP_GRACE;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="award-title"
      tabIndex={-1}
      data-swipe-ignore
      data-playing={done ? undefined : ""}
      onClick={() => settled() && (done ? onTake() : setDone(true))}
      className="award flex size-full flex-col items-center justify-center p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white outline-none select-none"
    >
      <div
        {...(done ? handlers : undefined)}
        onClick={(event) => {
          if (done) event.stopPropagation();
        }}
        className="badge-medal-stage aspect-square h-[min(17rem,36vh)] touch-none"
        aria-hidden="true"
      >
        <div className="award-rise size-full">
          <div className="award-spin size-full">
            <div className="badge-medal size-full">
              <MedalDisc badge={badge} level={level} size={MEDAL_SIZE} relightRef={relightRef} />
            </div>
          </div>
        </div>
      </div>
      <div className="award-words mt-[min(2rem,4vh)] flex flex-col items-center text-center">
        <p className="text-xs font-black text-lime">拿到新徽章</p>
        <p id="award-title" className="mt-1 flex items-center gap-2 text-2xl font-black">
          {badge.name}
          {badge.levels.length > 1 && (
            <span className="rounded-full bg-lime px-2 py-0.5 text-xs text-ink">{LEVEL_NAMES[level - 1]}</span>
          )}
        </p>
        <p className="mt-1 text-sm font-bold text-white/80">
          {badge.rule.replace("{n}", String(badge.levels[level - 1]))}
        </p>
        <button
          ref={takeRef}
          type="button"
          disabled={!done}
          onClick={(event) => {
            event.stopPropagation();
            if (settled()) onTake();
          }}
          className="mt-[min(1.5rem,3vh)] rounded-full bg-lime px-10 py-3 text-base font-black text-ink transition-transform active:scale-95 disabled:pointer-events-none"
        >
          收下
        </button>
      </div>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          if (settled()) onSkipAll();
        }}
        className={`mt-2 min-h-11 px-4 text-sm font-black text-white/70 ${remaining > 0 ? "" : "hidden"}`}
      >
        全部跳過(還有 {remaining} 個)
      </button>
    </div>
  );
}

/** Awards new badges one by one over a darkened screen. */
export function AwardCeremony({ keys, onTaken }: AwardCeremonyProps) {
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => opener?.focus();
  }, []);

  const award = parseLevelKey(keys[0]);
  useEffect(() => {
    // A badge this version doesn't know, e.g. from a newer one: nothing to show.
    if (!award) onTaken([keys[0]]);
  }, [award, keys, onTaken]);
  if (!award) return null;

  return createPortal(
    <div className="award-curtain fixed inset-0 z-50 overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#2b2f3d,#0e0f15)]">
      <Award
        key={keys[0]}
        {...award}
        remaining={keys.length - 1}
        onTake={() => onTaken([keys[0]])}
        onSkipAll={() => onTaken(keys)}
      />
    </div>,
    document.body,
  );
}
