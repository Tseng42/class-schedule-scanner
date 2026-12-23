import type { AttendanceStatus, Schedule } from "../../schema/schedule";
import type { AppSettings } from "../../schema/settings";
import { attendanceKey, attendanceOf, trackingStartKey } from "../scheduling/attendance";
import { parseDateKey, toDateKey } from "../scheduling/dateKey";
import { listEvents } from "../scheduling/events";
import { getHolidayName, getOccurrencesForDate } from "../scheduling/nextClass";
import { BLOCK_COLORS, mondayOf, shiftDays, weeksBetween } from "../scheduling/weekLayout";

/** Marks that count as being there, the same as the semester review. */
const ATTENDED = new Set<AttendanceStatus>(["present", "late", "official"]);

export interface MapSpace {
  id: string;
  kind: "class" | "exam";
  dateKey: string;
  time: string | null;
  courseName: string;
  /** The exam's own name; empty for a class. */
  title: string;
  colorIndex: number;
  /** A class that has ended, or an exam that is over. */
  passed: boolean;
  status: AttendanceStatus | undefined;
  attended: boolean;
}

export interface MapWeek {
  /** 1 is the semester's first week. */
  number: number;
  spaces: MapSpace[];
  /** Why there's nothing on, when the week is empty because of a holiday. */
  holiday: string | null;
}

export interface SemesterMap {
  weeks: MapWeek[];
  /** Every space in the order it is walked. */
  spaces: MapSpace[];
  /** The space the pawn stands on, or -1 at the start. */
  position: number;
  classesDone: number;
  classesLeft: number;
}

/**
 * The semester as a board-game track: a space for every class that meets and a big one for every exam,
 * in the order they finish. The pawn moves on when a class ends whether or not it was attended; the
 * space is what shows that. Null without an end date, as there would be no finish.
 */
export function buildSemesterMap(schedule: Schedule, settings: AppSettings, now: Date): SemesterMap | null {
  const startKey = trackingStartKey(schedule, settings);
  const endKey = settings.semesterEndDate;
  if (!startKey || !endKey || endKey < startKey) return null;
  const colorOf = new Map(schedule.courses.map((course, index) => [course.id, index % BLOCK_COLORS.length]));
  const first = mondayOf(parseDateKey(startKey));
  const weekCount = weeksBetween(first, mondayOf(parseDateKey(endKey))) + 1;
  const exams = listEvents(schedule).filter((item) => item.event.kind === "exam");

  const weeks: MapWeek[] = [];
  for (let week = 0; week < weekCount; week++) {
    const timed: { at: number; space: MapSpace }[] = [];
    let holiday: string | null = null;
    for (let day = 0; day < 7; day++) {
      const date = shiftDays(first, week * 7 + day);
      const dateKey = toDateKey(date);
      if (dateKey < startKey || dateKey > endKey) continue;
      holiday ??= getHolidayName(schedule, dateKey);
      for (const occurrence of getOccurrencesForDate(schedule, date, settings)) {
        const status = attendanceOf(schedule, occurrence)?.status;
        timed.push({
          at: occurrence.endAt.getTime(),
          space: {
            id: attendanceKey(occurrence),
            kind: "class",
            dateKey,
            time: occurrence.timeSlot.startTime,
            courseName: occurrence.course.name,
            title: "",
            colorIndex: colorOf.get(occurrence.course.id) ?? 0,
            passed: occurrence.endAt <= now,
            status,
            attended: status !== undefined && ATTENDED.has(status),
          },
        });
      }
      for (const { course, event, startAt, allDay } of exams) {
        if (event.date !== dateKey) continue;
        // An exam without a time is over when its day is.
        const at = allDay ? shiftDays(date, 1).getTime() : startAt.getTime();
        timed.push({
          at,
          space: {
            id: `exam|${event.id}`,
            kind: "exam",
            dateKey,
            time: event.time ?? null,
            courseName: course.name,
            title: event.title,
            colorIndex: colorOf.get(course.id) ?? 0,
            passed: at <= now.getTime(),
            status: undefined,
            attended: false,
          },
        });
      }
    }
    timed.sort((a, b) => a.at - b.at);
    weeks.push({ number: week + 1, spaces: timed.map((item) => item.space), holiday });
  }

  const spaces = weeks.flatMap((week) => week.spaces);
  const classes = spaces.filter((space) => space.kind === "class");
  const classesDone = classes.filter((space) => space.passed).length;
  return {
    weeks,
    spaces,
    position: spaces.findLastIndex((space) => space.passed),
    classesDone,
    classesLeft: classes.length - classesDone,
  };
}
