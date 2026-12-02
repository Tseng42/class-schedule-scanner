import type { AttendanceStatus, Schedule } from "../../schema/schedule";
import type { AppSettings } from "../../schema/settings";
import { focusMinutesByCourse, focusSessionsBetween } from "../focus/focusTimer";
import { attendanceOf, trackingStartKey } from "../scheduling/attendance";
import { parseDateKey, toDateKey } from "../scheduling/dateKey";
import { getOccurrencesForDate } from "../scheduling/nextClass";
import { BLOCK_COLORS, shiftDays } from "../scheduling/weekLayout";

/** Marks that earn a stamp, the same ones that build floors in the semester city. */
export type StampStatus = Extract<AttendanceStatus, "present" | "late" | "official">;
const STAMPED = new Set<AttendanceStatus>(["present", "late", "official"]);

export interface PassportStamp {
  dateKey: string;
  startTime: string;
  status: StampStatus;
}

export interface PassportPage {
  courseId: string;
  name: string;
  colorIndex: number;
  /** Oldest first. */
  stamps: PassportStamp[];
  /** Minutes of class behind the stamps. */
  minutes: number;
  lateCount: number;
  officialCount: number;
  focusMinutes: number;
}

export interface Passport {
  startKey: string;
  endKey: string;
  pages: PassportPage[];
  totalStamps: number;
  totalMinutes: number;
}

/** 學期護照: one page per course, a stamp for every class marked 有到, 遲到 or 公假 so far. */
export function buildPassport(schedule: Schedule, settings: AppSettings, now: Date): Passport | null {
  const startKey = trackingStartKey(schedule, settings);
  if (!startKey) return null;
  const todayKey = toDateKey(now);
  const endKey = settings.semesterEndDate && settings.semesterEndDate >= startKey ? settings.semesterEndDate : todayKey;
  const lastKey = endKey < todayKey ? endKey : todayKey;
  const focus = focusMinutesByCourse(focusSessionsBetween(schedule, startKey, endKey));

  const pages = new Map<string, PassportPage>(
    schedule.courses.map((course, index) => [
      course.id,
      {
        courseId: course.id,
        name: course.name,
        colorIndex: index % BLOCK_COLORS.length,
        stamps: [],
        minutes: 0,
        lateCount: 0,
        officialCount: 0,
        focusMinutes: focus.get(course.id) ?? 0,
      },
    ]),
  );

  for (let date = parseDateKey(startKey); toDateKey(date) <= lastKey; date = shiftDays(date, 1)) {
    for (const occurrence of getOccurrencesForDate(schedule, date, settings)) {
      if (occurrence.endAt > now) continue;
      const status = attendanceOf(schedule, occurrence)?.status;
      const page = pages.get(occurrence.course.id);
      if (!page || !status || !STAMPED.has(status)) continue;
      page.stamps.push({
        dateKey: occurrence.dateKey,
        startTime: occurrence.timeSlot.startTime,
        status: status as StampStatus,
      });
      page.minutes += Math.round((occurrence.endAt.getTime() - occurrence.startAt.getTime()) / 60000);
      if (status === "late") page.lateCount += 1;
      if (status === "official") page.officialCount += 1;
    }
  }

  const list = [...pages.values()];
  return {
    startKey,
    endKey,
    pages: list,
    totalStamps: list.reduce((sum, page) => sum + page.stamps.length, 0),
    totalMinutes: list.reduce((sum, page) => sum + page.minutes, 0),
  };
}

/** "12 小時", "1 小時 30 分", "45 分鐘". */
export function formatClassTime(minutes: number): string {
  if (minutes < 60) return `${minutes} 分鐘`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} 小時${rest > 0 ? ` ${rest} 分` : ""}`;
}
