import { useState } from "react";
import { flameTier, type ClassStreak } from "../services/achievements/classStreak";
import { RollingNumber } from "./RollingNumber";

/** Outer and inner colors for each tier: out, red-orange, orange, gold, blue-white. */
const FLAME_COLORS: [string, string][] = [
  ["#8a8f99", "#c3c6cc"],
  ["#e8542c", "#ffb347"],
  ["#ff7a1a", "#ffd25e"],
  ["#f2ac00", "#fff3a6"],
  ["#3d8bff", "#e6f4ff"],
];
/** Flame height in px for each tier; it grows as the run gets longer. */
const FLAME_HEIGHT = [16, 18, 21, 24, 27];

/** A hand-drawn flame: one licking outer tongue and a brighter core. */
function Flame({ tier }: { tier: number }) {
  const [outer, inner] = FLAME_COLORS[tier];
  const height = FLAME_HEIGHT[tier];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 32"
      className={`streak-flame shrink-0 overflow-visible ${tier > 0 ? "streak-flame-lit" : ""}`}
      style={{ height, width: (height * 24) / 32 }}
    >
      {tier === 4 && <circle cx="12" cy="21" r="12" fill={outer} opacity="0.25" />}
      <path
        d="M12 1 C 14 7, 22 11, 21 20 C 20.5 27, 16.5 31, 12 31 C 7.5 31, 3.5 27, 3 20 C 2.6 14, 7 12, 8 7 C 9.5 10, 10 11, 11 12 C 11.5 8, 11 4, 12 1 Z"
        fill={outer}
      />
      <path
        d="M12 14 C 14 18, 17 20, 16.5 24.5 C 16 28, 14 30, 12 30 C 10 30, 8 28, 7.5 24.5 C 7.2 21, 10 19, 12 14 Z"
        fill={inner}
      />
    </svg>
  );
}

/**
 * 出席連勝: a flame on the corner of the next-class card with the classes in a row without a 沒去.
 * It jumps when the count goes up; when it's out, the semester's best is kept beside it.
 */
export function StreakFlame({ streak, className = "" }: { streak: ClassStreak; className?: string }) {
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
    <div
      title={current > 0 ? `連續 ${current} 堂課沒有「沒去」` : "連勝斷了,下一堂有到就重新點燃"}
      className={`flex items-center gap-1 rounded-full bg-ink py-1 pr-3 pl-2 text-sm font-black text-white shadow-[0_2px_6px_rgb(0_0_0/0.25)] ring-2 ring-white dark:bg-[#1c1f27] dark:ring-white/20 ${className}`}
    >
      <span key={bumps} className={`flex items-end ${bumps > 0 ? "streak-bump" : ""}`}>
        <Flame tier={tier} />
      </span>
      <span aria-hidden="true" className="tabular-nums">
        <RollingNumber value={String(current)} direction="up" />
        <span className="ml-0.5 text-xs text-white/70">堂</span>
        {current === 0 && <span className="ml-1.5 text-xs text-white/60">最長 {best}</span>}
      </span>
      <span className="sr-only">
        出席連勝 {current} 堂{current < best ? `,最長 ${best} 堂` : ""}
      </span>
    </div>
  );
}
