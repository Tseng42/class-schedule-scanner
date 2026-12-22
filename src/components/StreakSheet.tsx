import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { DAY_OF_WEEK_LABELS } from "../schema/course";
import { flameTier, type ClassStreak, type StreakDay, type StreakMark } from "../services/achievements/classStreak";
import { Flame } from "./StreakFlame";
import { FLAME_COLORS } from "../lib/flameColors";

const MARK_LABELS: Record<StreakMark, string> = {
  kept: "有到",
  broke: "沒去",
  neutral: "請假",
  unmarked: "還沒點名",
  upcoming: "還沒上",
};

/** One class this week as a circle: filled with a check when it kept the flame going. */
function MarkDot({ mark, color }: { mark: StreakMark; color: string }) {
  const base = "grid size-8 place-items-center rounded-full text-xs font-black";
  if (mark === "kept") {
    return (
      <span className={`${base} text-white`} style={{ background: color }}>
        <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
          <path d="M3.5 8.5 L6.8 11.5 L12.5 4.8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  if (mark === "broke") return <span className={`${base} border-2 border-[#d64545] text-[#d64545]`}>✕</span>;
  if (mark === "neutral") return <span className={`${base} bg-ink/10 text-ink/60 dark:bg-white/15 dark:text-white/70`}>假</span>;
  if (mark === "unmarked") {
    return <span className={`${base} border-2 border-dashed border-ink/30 text-ink/50 dark:border-white/30 dark:text-white/60`}>?</span>;
  }
  return <span className={`${base} border-2 border-ink/15 dark:border-white/20`} />;
}

/**
 * 出席連勝, opened from the flame: the flame large with the count in it, and this week's classes
 * as circles under their weekday, after the user's reference.
 */
export function StreakSheet({ streak, week, onClose }: { streak: ClassStreak; week: StreakDay[]; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    panelRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      root?.removeAttribute("inert");
      opener?.focus();
    };
  }, []);

  const { current, best } = streak;
  const tier = flameTier(current);
  const color = FLAME_COLORS[Math.max(1, tier)][0];
  const kept = week.reduce((sum, day) => sum + day.classes.filter((item) => item.mark === "kept").length, 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="streak-sheet-title"
        data-expand-target
        onClick={(event) => event.stopPropagation()}
        className="flex w-full max-w-sm flex-col items-center rounded-3xl border-2 border-ink bg-white p-5 text-center text-ink dark:border-white/20 dark:bg-ink dark:text-white"
      >
        <div className="mt-2">
          <Flame tier={tier} height={128} count={current} />
        </div>
        <h2 id="streak-sheet-title" className="mt-4 text-2xl font-black">
          {current > 0 ? `連續 ${current} 堂有到!` : "連勝斷了"}
        </h2>
        <p className="mt-1 text-sm font-bold text-ink/70 dark:text-white/70">
          {current > 0
            ? current >= best
              ? "這是這學期最長的一次,下一堂也去吧。"
              : `這學期最長是 ${best} 堂,再 ${best - current + 1} 堂就破紀錄。`
            : `這學期最長是 ${best} 堂。下一堂有到,就重新點燃。`}
        </p>

        <div className="mt-5 w-full rounded-2xl border-2 border-ink/10 p-3 dark:border-white/10">
          <p className="text-left text-xs font-black text-ink/60 dark:text-white/60">這週 · 有到 {kept} 堂</p>
          <div className="mt-2 flex justify-between gap-1">
            {week.map((day) => (
              <div key={day.dateKey} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                <span
                  className={`text-xs font-black ${day.isToday ? "" : "text-ink/50 dark:text-white/50"}`}
                  style={day.isToday ? { color } : undefined}
                >
                  {DAY_OF_WEEK_LABELS[day.day].slice(1)}
                </span>
                {day.classes.length === 0 ? (
                  <span className="text-xs font-bold text-ink/30 dark:text-white/30">–</span>
                ) : (
                  <ul className="flex flex-col items-center gap-1.5">
                    {day.classes.map((item) => (
                      <li key={item.key} title={`${item.name} · ${MARK_LABELS[item.mark]}`}>
                        <MarkDot mark={item.mark} color={color} />
                        <span className="sr-only">
                          {DAY_OF_WEEK_LABELS[day.day]} {item.name} {MARK_LABELS[item.mark]}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-left text-[11px] leading-snug font-bold text-ink/50 dark:text-white/50">
            有到、遲到、公假會加一堂;沒去會斷掉;請假和還沒點名不算。
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-full py-3 text-base font-black text-white transition-transform active:scale-95"
          style={{ background: color }}
        >
          好
        </button>
      </div>
    </div>,
    document.body,
  );
}
