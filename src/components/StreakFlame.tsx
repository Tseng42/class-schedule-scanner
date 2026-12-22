import { useState } from "react";
import { flameTier, type ClassStreak } from "../services/achievements/classStreak";
import { RollingNumber } from "./RollingNumber";
import { FLAME_COLORS } from "../lib/flameColors";

/** Flame height in px on the chip for each tier; it grows as the run gets longer. */
const FLAME_HEIGHT = [17, 19, 22, 25, 28];

/**
 * A plump three-layer flame with two sparks floating off it, after the user's reference.
 * With `count`, the number sits in its belly (only drawn large enough to read).
 */
export function Flame({ tier, height, count }: { tier: number; height: number; count?: number }) {
  const [outer, middle, core] = FLAME_COLORS[tier];
  const lit = tier > 0;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 40"
      className={`streak-flame shrink-0 overflow-visible ${lit ? "streak-flame-lit" : ""}`}
      style={{ height, width: height * 0.8 }}
    >
      {tier === 4 && <circle cx="16" cy="26" r="15" fill={outer} opacity="0.22" />}
      {lit && (
        <g fill={outer}>
          <path d="M5.2 3.5 C6.4 5.2 6.6 6.8 5.4 7.6 C4.3 8.2 3.4 7 3.9 5.6 C4.2 4.8 4.8 4.2 5.2 3.5 Z" />
          <path d="M27.5 1 C28.3 2.2 28.4 3.3 27.6 3.8 C26.9 4.2 26.3 3.4 26.6 2.5 C26.8 1.9 27.2 1.5 27.5 1 Z" />
        </g>
      )}
      <path
        d="M16 2 C18.5 8 24 10.5 25.5 16.5 C27 13.5 26.8 10.8 26 8.5 C30 12.5 31.2 18.5 30.6 24.5 C29.9 33 23.8 39 16 39 C8.2 39 2.2 33 1.9 25.5 C1.6 19.5 4.2 14.5 7.2 11.5 C7.2 14.5 8.2 16.5 9.6 17.5 C9.6 11.5 12 6.5 16 2 Z"
        fill={outer}
      />
      <path
        d="M16.5 13.5 C18.2 18 22.8 20.5 23.3 26.5 C23.8 32.5 20.5 36.5 16 36.5 C11.5 36.5 8.4 32.8 8.8 27.5 C9.2 23.5 11.8 22 13 19 C14 21 14.8 22.2 15.6 22.8 C15.2 19.5 15.6 16.5 16.5 13.5 Z"
        fill={middle}
      />
      <path
        d="M16 24.5 C17.6 27.2 19.4 28.8 19.4 31.6 C19.4 34 17.8 35.4 16 35.4 C14.2 35.4 12.6 34 12.6 31.6 C12.6 28.8 14.4 27.2 16 24.5 Z"
        fill={core}
      />
      {count !== undefined && (
        <text
          x="16"
          y="33.5"
          textAnchor="middle"
          fontSize={count >= 100 ? 9 : 11.5}
          fontWeight="900"
          fill="#ffffff"
          stroke={outer}
          strokeWidth="2.4"
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          {count}
        </text>
      )}
    </svg>
  );
}

/**
 * 出席連勝: a flame on the corner of the next-class card with the classes in a row without a 沒去.
 * It jumps when the count goes up; when it's out, the semester's best is kept beside it.
 * Tapping it opens this week's classes (see StreakSheet).
 */
export function StreakFlame({
  streak,
  onOpen,
  className = "",
}: {
  streak: ClassStreak;
  onOpen: () => void;
  className?: string;
}) {
  const { current, best } = streak;
  const [seen, setSeen] = useState(current);
  const [bumps, setBumps] = useState(0);
  if (current !== seen) {
    if (current > seen) setBumps(bumps + 1);
    setSeen(current);
  }
  if (best === 0) return null;
  const tier = flameTier(current);

  return (
    <button
      type="button"
      onClick={onOpen}
      title={current > 0 ? `連續 ${current} 堂課沒有「沒去」` : "連勝斷了,下一堂有到就重新點燃"}
      aria-label={`出席連勝 ${current} 堂${current < best ? `,最長 ${best} 堂` : ""},看這週`}
      className={`flex items-center gap-1 rounded-full bg-ink py-1 pr-3 pl-2 text-sm font-black text-white shadow-[0_2px_6px_rgb(0_0_0/0.25)] ring-2 ring-white transition-transform active:scale-95 dark:bg-[#1c1f27] dark:ring-white/20 ${className}`}
    >
      <span key={bumps} className={`flex items-end ${bumps > 0 ? "streak-bump" : ""}`}>
        <Flame tier={tier} height={FLAME_HEIGHT[tier]} />
      </span>
      <span aria-hidden="true" className="tabular-nums">
        <RollingNumber value={String(current)} direction="up" />
        <span className="ml-0.5 text-xs text-white/70">堂</span>
        {current === 0 && <span className="ml-1.5 text-xs text-white/60">最長 {best}</span>}
      </span>
    </button>
  );
}
