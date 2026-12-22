import type { AttendanceStatus, Schedule } from "../../schema/schedule";
import type { AppSettings } from "../../schema/settings";
import { attendanceOf, trackingStartKey } from "../scheduling/attendance";
import { parseDateKey, toDateKey } from "../scheduling/dateKey";
import { getOccurrencesForDate } from "../scheduling/nextClass";
import { mondayOf, shiftDays } from "../scheduling/weekLayout";
import type { DayOfWeek } from "../../schema/course";

/** Marks that keep the flame going. 請假 and unmarked classes neither add nor break; only 沒去 puts it out. */
const KEEPS = new Set<AttendanceStatus>(["present", "late", "official"]);

export interface ClassStreak {
  /** Classes in a row, this semester, without a 沒去. */
  current: number;
  /** The longest run this semester. */
  best: number;
}

/** 出席連勝: walks this semester's classes that have ended, oldest first. */
export function classStreak(schedule: Schedule, settings: AppSettings, now: Date): ClassStreak {
  const streak: ClassStreak = { current: 0, best: 0 };
  const startKey = trackingStartKey(schedule, settings);
  if (!startKey) return streak;
  const todayKey = toDateKey(now);
  const end = settings.semesterEndDate;
  const endKey = end && end < todayKey ? end : todayKey;

  for (let date = parseDateKey(startKey); toDateKey(date) <= endKey; date = shiftDays(date, 1)) {
    const occurrences = [...getOccurrencesForDate(schedule, date, settings)].sort(
      (a, b) => a.startAt.getTime() - b.startAt.getTime(),
    );
    for (const occurrence of occurrences) {
      if (occurrence.endAt > now) continue;
      const status = attendanceOf(schedule, occurrence)?.status;
      if (status === "absent") streak.current = 0;
      else if (status && KEEPS.has(status)) streak.current += 1;
      streak.best = Math.max(streak.best, streak.current);
    }
  }
  return streak;
}

/** 0 out, 1 small red-orange, 2 orange from 4, 3 gold from 8, 4 blue-white from 16 (the 不翹課 badge's 銅/銀/金 counts). */
export function flameTier(current: number): 0 | 1 | 2 | 3 | 4 {
  if (current >= 16) return 4;
  if (current >= 8) return 3;
  if (current >= 4) return 2;
  if (current >= 1) return 1;
  return 0;
}

/** How one of this week's classes stands for the flame. */
export type StreakMark = "kept" | "broke" | "neutral" | "unmarked" | "upcoming";

export interface StreakDay {
  dateKey: string;
  day: DayOfWeek;
  isToday: boolean;
  classes: { key: string; name: string; mark: StreakMark }[];
}

/** This week, Monday to Friday (and the weekend when it has classes), each class and how it counts. */
export function streakWeek(schedule: Schedule, settings: AppSettings, now: Date): StreakDay[] {
  const todayKey = toDateKey(now);
  const days: StreakDay[] = [];
  for (let index = 0; index < 7; index += 1) {
    const date = shiftDays(mondayOf(now), index);
    const occurrences = [...getOccurrencesForDate(schedule, date, settings)].sort(
      (a, b) => a.startAt.getTime() - b.startAt.getTime(),
    );
    if (index >= 5 && occurrences.length === 0) continue;
    days.push({
      dateKey: toDateKey(date),
      day: occurrences[0]?.timeSlot.dayOfWeek ?? (["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as DayOfWeek[])[index],
      isToday: toDateKey(date) === todayKey,
      classes: occurrences.map((occurrence) => {
        const status = attendanceOf(schedule, occurrence)?.status;
        const mark: StreakMark =
          occurrence.endAt > now
            ? "upcoming"
            : status === "absent"
              ? "broke"
              : status && KEEPS.has(status)
                ? "kept"
                : status
                  ? "neutral"
                  : "unmarked";
        return { key: `${occurrence.dateKey}|${occurrence.course.id}|${occurrence.timeSlot.id}`, name: occurrence.course.name, mark };
      }),
    });
  }
  return days;
}
