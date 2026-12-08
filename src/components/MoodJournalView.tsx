import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { parseDateKey } from "../services/scheduling/dateKey";
import { MOODS, MOOD_COLORS, MOOD_LABELS, type MoodJournal } from "../services/mood/moodJournal";
import type { Mood } from "../schema/schedule";
import { MoodFace } from "./MoodFace";

const DOT_COLORS = ["bg-lime", "bg-pink", "bg-sky", "bg-mint"];

function shortDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

/**
 * 心情記錄, full screen: each course's moods as a row of colored squares, one per class in date
 * order, so a run of grey-blue in 期中 stands out. With the average face beside the name.
 */
export function MoodJournalView({ journal, onClose }: { journal: MoodJournal; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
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

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mood-journal-title"
      data-expand-target
      data-swipe-ignore
      className="fixed inset-0 z-[60] flex flex-col overscroll-none bg-cream text-ink dark:bg-ink dark:text-white"
    >
      <div className="flex items-start gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0 flex-1">
          <h2 id="mood-journal-title" className="text-2xl font-black">
            心情記錄
          </h2>
          <p className="mt-1 text-sm font-bold text-ink/60 dark:text-white/60">點名時選的心情,一格是一堂課</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="關閉心情記錄"
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-2xl leading-none font-black"
        >
          ×
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <ul aria-label="顏色代表的心情" className="flex flex-wrap gap-x-3 gap-y-1 px-1 pb-3">
          {MOODS.map(({ mood, label, color }) => (
            <li key={mood} className="flex items-center gap-1 text-xs font-bold text-ink/70 dark:text-white/70">
              <span className="size-3 rounded-[3px] border border-ink/30" style={{ background: color }} />
              {label}
            </li>
          ))}
        </ul>

        {journal.total === 0 ? (
          <div className="mt-6 flex flex-col items-center gap-4 rounded-3xl border-2 border-ink/10 bg-white p-6 text-center dark:border-white/10 dark:bg-white/5">
            <div className="flex gap-1" aria-hidden="true">
              {MOODS.map(({ mood }) => (
                <MoodFace key={mood} mood={mood} size={32} />
              ))}
            </div>
            <p className="text-sm font-bold text-ink/70 dark:text-white/70">
              下課點「有到」之後,選一個小臉,
              <br />
              這裡就會開始記下每門課的心情。
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {journal.courses.map((course) => {
              const rounded = Math.min(5, Math.max(1, Math.round(course.average))) as Mood;
              return (
                <li
                  key={course.courseId}
                  className="rounded-3xl border-2 border-ink/10 bg-white p-4 dark:border-white/10 dark:bg-white/5"
                >
                  <div className="flex items-center gap-3">
                    <span className={`size-3 shrink-0 rounded-full ${DOT_COLORS[course.colorIndex]}`} aria-hidden="true" />
                    <p className="min-w-0 flex-1 truncate text-base font-black">{course.name}</p>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs font-bold text-ink/60 dark:text-white/60">
                      平均 {MOOD_LABELS[rounded]}
                      <MoodFace mood={rounded} size={24} />
                    </span>
                  </div>
                  <ol aria-label={`${course.name} 每堂課的心情`} className="mt-3 flex flex-wrap gap-1">
                    {course.entries.map((entry) => (
                      <li
                        key={entry.key}
                        title={`${shortDate(entry.dateKey)} ${MOOD_LABELS[entry.mood]}`}
                        className="size-5 rounded-[5px] border border-ink/20"
                        style={{ background: MOOD_COLORS[entry.mood] }}
                      >
                        <span className="sr-only">
                          {shortDate(entry.dateKey)} {MOOD_LABELS[entry.mood]}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 text-xs font-bold text-ink/50 dark:text-white/50">
                    {shortDate(course.entries[0].dateKey)} 到 {shortDate(course.entries[course.entries.length - 1].dateKey)} · {course.entries.length} 堂
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>,
    document.body,
  );
}
