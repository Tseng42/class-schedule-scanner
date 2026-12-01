import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Schedule } from "../schema/schedule";
import { formatFocusTime } from "../services/focus/focusTimer";
import { firstGardenMonth, plantsInMonth, shiftMonth, STAGE_NAMES } from "../services/focus/garden";
import { FocusPlant } from "./FocusPlant";

interface FocusGardenProps {
  schedule: Schedule;
  /** This month, "2026-12". */
  currentMonth: string;
  onClose: () => void;
}

/** 花園: one month of focus sessions as plants. */
export function FocusGarden({ schedule, currentMonth, onClose }: FocusGardenProps) {
  const [month, setMonth] = useState(currentMonth);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById("root");
    const previousOverflow = document.body.style.overflow;
    root?.setAttribute("inert", "");
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      root?.removeAttribute("inert");
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, []);

  const plants = plantsInMonth(schedule, month);
  const selected = plants.find((plant) => plant.id === selectedId);
  const first = firstGardenMonth(schedule) ?? currentMonth;
  const [year, monthNumber] = month.split("-").map(Number);
  const total = plants.reduce((sum, plant) => sum + plant.minutes, 0);

  const go = (months: number) => {
    setMonth(shiftMonth(month, months));
    setSelectedId(null);
  };
  const navClass = "grid size-10 place-items-center rounded-full text-xl font-black disabled:opacity-25";

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="garden-title"
        tabIndex={-1}
        data-swipe-ignore
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-sm flex-col rounded-3xl border-2 border-ink bg-cream p-5 text-ink outline-none dark:border-white/20 dark:bg-ink dark:text-white"
      >
        <div className="flex items-center justify-between">
          <h2 id="garden-title" className="text-lg font-black">
            花園
          </h2>
          <button type="button" onClick={onClose} aria-label="關閉花園" className={navClass}>
            ×
          </button>
        </div>
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => go(-1)} disabled={month <= first} aria-label="上個月" className={navClass}>
            ‹
          </button>
          <div className="text-center" aria-live="polite">
            <p className="text-sm font-black">
              {year} 年 {monthNumber} 月
            </p>
            <p className="text-xs font-bold opacity-60">
              {plants.length > 0 ? `${plants.length} 株 · 專注 ${formatFocusTime(total)}` : "還沒有植物"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => go(1)}
            disabled={month >= currentMonth}
            aria-label="下個月"
            className={navClass}
          >
            ›
          </button>
        </div>

        <div className="mt-3 min-h-32 overflow-y-auto rounded-2xl bg-mint/40 p-2 dark:bg-white/10">
          {plants.length === 0 ? (
            <p className="grid min-h-28 place-items-center text-center text-sm font-bold opacity-70">
              {month === currentMonth ? "專注一次,就會種下一株" : "這個月沒有專注紀錄"}
            </p>
          ) : (
            <ul className="grid grid-cols-5 gap-1">
              {plants.map((plant) => (
                <li key={plant.id}>
                  <button
                    type="button"
                    aria-pressed={plant.id === selectedId}
                    aria-label={`${plant.startedAt.getMonth() + 1} 月 ${plant.startedAt.getDate()} 日,${plant.courseLabel},${STAGE_NAMES[plant.stage]},${plant.minutes} 分鐘`}
                    onClick={() => setSelectedId(plant.id === selectedId ? null : plant.id)}
                    className={`block w-full rounded-xl p-0.5 ${plant.id === selectedId ? "bg-white dark:bg-white/20" : ""}`}
                  >
                    <FocusPlant stage={plant.stage} colorIndex={plant.colorIndex} className="aspect-square w-full" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="mt-3 min-h-10 text-center text-xs font-bold" aria-live="polite">
          {selected ? (
            <>
              <span className="font-black">
                {selected.startedAt.getMonth() + 1}/{selected.startedAt.getDate()} · {STAGE_NAMES[selected.stage]}
              </span>
              <br />
              {selected.courseLabel} · {formatFocusTime(selected.minutes)}
            </>
          ) : plants.length > 0 ? (
            "點一株看看是哪一次專注"
          ) : null}
        </p>
      </div>
    </div>,
    document.body,
  );
}
