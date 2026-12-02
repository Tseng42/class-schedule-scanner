import type { AttendanceStatus, Schedule } from "../../schema/schedule";
import type { AppSettings } from "../../schema/settings";
import { attendanceOf, periodsOf, trackingStartKey } from "../scheduling/attendance";
import { parseDateKey, toDateKey } from "../scheduling/dateKey";
import { getOccurrencesForDate } from "../scheduling/nextClass";
import { BLOCK_COLORS, mondayOf, shiftDays, weeksBetween } from "../scheduling/weekLayout";

/** Marks that count as being there, the same as the semester review. */
const ATTENDED = new Set<AttendanceStatus>(["present", "late", "official"]);

export interface SkylineClass {
  name: string;
  periods: number;
  colorIndex: number;
  /** Undefined while it hasn't been marked. */
  status: AttendanceStatus | undefined;
}

export interface SkylineLot {
  dateKey: string;
  /** 0 is the semester's first week. */
  week: number;
  /** 0 is Monday. */
  weekday: number;
  /** Still to come: an empty lot. */
  future: boolean;
  /** One floor per attended period, bottom first, as timetable color slots. */
  floors: number[];
  classes: SkylineClass[];
}

export interface Skyline {
  startKey: string;
  endKey: string;
  weeks: number;
  lots: SkylineLot[];
  /** Attended periods: the number of floors in the whole city. */
  totalFloors: number;
  tallest: number;
}

/**
 * The semester as a city: a lot for every day from the semester's first Monday to its last
 * Sunday (or this week's, without an end date), and on each, one floor per period attended.
 */
export function buildSkyline(schedule: Schedule, settings: AppSettings, now: Date): Skyline | null {
  const startKey = trackingStartKey(schedule, settings);
  if (!startKey) return null;
  const todayKey = toDateKey(now);
  const first = mondayOf(parseDateKey(startKey));
  const lastDay = settings.semesterEndDate && settings.semesterEndDate >= startKey ? settings.semesterEndDate : todayKey;
  if (lastDay < startKey) return null;
  const weeks = weeksBetween(first, mondayOf(parseDateKey(lastDay))) + 1;
  const colorIndexByCourseId = new Map(schedule.courses.map((course, index) => [course.id, index % BLOCK_COLORS.length]));

  const lots: SkylineLot[] = [];
  let totalFloors = 0;
  let tallest = 0;
  for (let day = 0; day < weeks * 7; day++) {
    const date = shiftDays(first, day);
    const dateKey = toDateKey(date);
    const inSemester = dateKey >= startKey && dateKey <= lastDay;
    const classes: SkylineClass[] = [];
    const floors: number[] = [];
    if (inSemester && dateKey <= todayKey) {
      const occurrences = getOccurrencesForDate(schedule, date, settings).filter((occurrence) => occurrence.endAt <= now);
      for (const occurrence of occurrences) {
        const colorIndex = colorIndexByCourseId.get(occurrence.course.id) ?? 0;
        const periods = periodsOf(occurrence.timeSlot);
        const status = attendanceOf(schedule, occurrence)?.status;
        classes.push({ name: occurrence.course.name, periods, colorIndex, status });
        if (status && ATTENDED.has(status)) floors.push(...Array<number>(periods).fill(colorIndex));
      }
    }
    totalFloors += floors.length;
    tallest = Math.max(tallest, floors.length);
    lots.push({
      dateKey,
      week: Math.floor(day / 7),
      weekday: day % 7,
      future: dateKey > todayKey,
      floors,
      classes,
    });
  }
  return { startKey, endKey: lastDay, weeks, lots, totalFloors, tallest };
}
