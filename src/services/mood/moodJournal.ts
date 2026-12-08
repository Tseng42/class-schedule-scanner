import type { AttendanceStatus, Mood, Schedule } from "../../schema/schedule";
import { BLOCK_COLORS } from "../scheduling/weekLayout";

/*
 * 心情點名: after marking a class one went to, one optional tap on how it felt. 5 levels on a
 * single 不愉快–愉快 scale, the one-item kind of momentary mood check that is quick enough to keep up.
 */

export const MOODS: { mood: Mood; label: string; color: string }[] = [
  { mood: 1, label: "很差", color: "#6f7fa6" },
  { mood: 2, label: "不太好", color: "#93b4d8" },
  { mood: 3, label: "普通", color: "#c9c4b8" },
  { mood: 4, label: "不錯", color: "#ffc94d" },
  { mood: 5, label: "很好", color: "#ff8f3d" },
];

export const MOOD_LABELS = Object.fromEntries(MOODS.map((item) => [item.mood, item.label])) as Record<Mood, string>;
export const MOOD_COLORS = Object.fromEntries(MOODS.map((item) => [item.mood, item.color])) as Record<Mood, string>;

/** Only classes one was in get a mood: not 請假 or 沒去. */
const ATTENDED = new Set<AttendanceStatus>(["present", "late", "official"]);
export function asksMood(status: AttendanceStatus | undefined): boolean {
  return status !== undefined && ATTENDED.has(status);
}

export interface MoodEntry {
  key: string;
  dateKey: string;
  startTime: string;
  mood: Mood;
}

export interface CourseMoods {
  courseId: string;
  name: string;
  colorIndex: number;
  /** Oldest first. */
  entries: MoodEntry[];
  /** Mean mood, 1–5. */
  average: number;
}

export interface MoodJournal {
  courses: CourseMoods[];
  total: number;
}

/**
 * Every class this semester with a mood, grouped by course in timetable order. A mood whose
 * class was later re-marked 請假 or 沒去 is left out, as is one for a course since deleted.
 */
export function buildMoodJournal(schedule: Schedule): MoodJournal {
  const byCourse = new Map<string, MoodEntry[]>();
  for (const [key, record] of Object.entries(schedule.moods ?? {})) {
    if (!asksMood(schedule.attendance?.[key]?.status)) continue;
    const [dateKey, courseId, slotId] = key.split("|");
    const course = schedule.courses.find((item) => item.id === courseId);
    if (!course) continue;
    const slot = course.timeSlots.find((item) => item.id === slotId);
    const entries = byCourse.get(courseId) ?? [];
    entries.push({ key, dateKey, startTime: slot?.startTime ?? "", mood: record.mood });
    byCourse.set(courseId, entries);
  }

  const courses: CourseMoods[] = [];
  schedule.courses.forEach((course, index) => {
    const entries = byCourse.get(course.id);
    if (!entries) return;
    entries.sort((a, b) => (a.dateKey + a.startTime).localeCompare(b.dateKey + b.startTime));
    courses.push({
      courseId: course.id,
      name: course.name,
      colorIndex: index % BLOCK_COLORS.length,
      entries,
      average: entries.reduce((sum, entry) => sum + entry.mood, 0) / entries.length,
    });
  });
  return { courses, total: courses.reduce((sum, course) => sum + course.entries.length, 0) };
}
