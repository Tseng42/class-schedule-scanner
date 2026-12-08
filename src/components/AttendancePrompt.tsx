import { RollingNumber } from "./RollingNumber";
import { useState } from "react";
import type { AttendanceStatus, Mood, MoodRecord } from "../schema/schedule";
import { attendanceKey } from "../services/scheduling/attendance";
import type { CourseOccurrence } from "../services/scheduling/nextClass";
import type { StampedTicket } from "../hooks/useStampedTickets";
import { ClassTicket } from "./ClassTicket";

const INITIAL_VISIBLE = 3;
const SHOW_MORE_STEP = 10;

interface AttendancePromptProps {
  /** Ended classes nobody has marked yet, most recent first. */
  unmarked: CourseOccurrence[];
  /** Just marked, and still undoable: they keep their place, stamped. */
  stamped: StampedTicket[];
  colorIndexOf: (courseId: string) => number;
  now: Date;
  onMark: (occurrence: CourseOccurrence, status: AttendanceStatus) => boolean;
  onUndo: (key: string) => void;
  moods?: Record<string, MoodRecord>;
  onMood: (key: string, mood: Mood) => void;
  error: string | null;
}

/** The home screen's "還沒點名" card: every ended class waits here until it's marked. */
export function AttendancePrompt({
  unmarked,
  stamped,
  colorIndexOf,
  now,
  onMark,
  onUndo,
  moods,
  onMood,
  error,
}: AttendancePromptProps) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const stampOf = new Map(stamped.map((ticket) => [ticket.key, ticket]));
  const tickets = [
    ...unmarked.filter((occurrence) => !stampOf.has(attendanceKey(occurrence))),
    ...stamped.map((ticket) => ticket.occurrence),
  ].sort((a, b) => b.startAt.getTime() - a.startAt.getTime());
  if (tickets.length === 0) return null;

  const shown = tickets.slice(0, visibleCount);
  const hiddenCount = tickets.length - shown.length;

  return (
    <section className="rounded-3xl border-2 border-ink/10 bg-white p-4 dark:border-white/10 dark:bg-white/5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-black text-ink dark:text-white">還沒點名</h2>
        <span className="text-xs font-bold text-ink/60 dark:text-white/60">
          <RollingNumber value={`${unmarked.length} 堂`} />
        </span>
      </div>

      <ul className="mt-2 flex flex-col">
        {shown.map((occurrence) => {
          const key = attendanceKey(occurrence);
          const stamp = stampOf.get(key);
          return (
            <li key={key} className="ticket-row" data-leaving={stamp?.leaving ? "" : undefined}>
              <div className="min-h-0 py-2.5">
                <ClassTicket
                  occurrence={occurrence}
                  now={now}
                  colorIndex={colorIndexOf(occurrence.course.id)}
                  stamp={stamp?.status}
                  onMark={(status) => onMark(occurrence, status)}
                  onUndo={() => onUndo(key)}
                  mood={moods?.[key]?.mood}
                  onMood={(mood) => onMood(key, mood)}
                />
              </div>
            </li>
          );
        })}
      </ul>

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setVisibleCount((count) => count + SHOW_MORE_STEP)}
          className="mt-4 w-full rounded-full border-2 border-ink/15 py-2 text-xs font-black text-ink transition-transform active:scale-95 dark:border-white/15 dark:text-white"
        >
          <RollingNumber value={`再顯示 ${Math.min(SHOW_MORE_STEP, hiddenCount)} 堂(還有 ${hiddenCount} 堂)`} />
        </button>
      )}

      {error && <p className="card-error mt-3 text-xs font-bold">{error}</p>}
    </section>
  );
}
