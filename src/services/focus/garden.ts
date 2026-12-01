import type { Schedule } from "../../schema/schedule";
import { toDateKey } from "../scheduling/dateKey";
import type { FocusRun } from "./focusTimer";

/*
 * 專注小植物: every logged focus session is one plant, worked out from the session itself,
 * so nothing extra is stored and past sessions have plants too.
 */

/** 0 is a seed, only ever seen while a round is running. */
export type PlantStage = 0 | 1 | 2 | 3 | 4;

export const STAGE_NAMES = ["種子", "嫩芽", "小苗", "開花", "大樹"] as const;

/** What a session of this many minutes grows into. */
export function stageForMinutes(minutes: number): PlantStage {
  if (minutes >= 50) return 4;
  if (minutes >= 25) return 3;
  if (minutes >= 10) return 2;
  return minutes >= 1 ? 1 : 0;
}

/**
 * The plant on screen during a run. It grows in even steps and reaches its final stage as the
 * round ends, so ending early never plants something smaller than what was showing.
 */
export function runStage(run: FocusRun, now: number): PlantStage {
  const final = stageForMinutes(run.focusMinutes);
  if (run.phase !== "focus") return final;
  const progress = (now - run.phaseStartedAt) / (run.focusMinutes * 60000);
  return Math.floor(Math.min(1, Math.max(0, progress)) * final) as PlantStage;
}

export interface Plant {
  id: string;
  dateKey: string;
  startedAt: Date;
  minutes: number;
  stage: PlantStage;
  /** The course's timetable color; null for no course, or one that's gone. */
  colorIndex: number | null;
  courseLabel: string;
}

const COLOR_COUNT = 4;

export function courseColorIndex(schedule: Schedule, courseId: string | undefined): number | null {
  const index = schedule.courses.findIndex((course) => course.id === courseId);
  return index < 0 ? null : index % COLOR_COUNT;
}

function courseLabel(schedule: Schedule, courseId: string | undefined): string {
  if (!courseId) return "沒有指定課程";
  const past = Object.values(schedule.pastSemesters ?? {}).flatMap((semester) => semester.courses);
  return [...schedule.courses, ...past].find((course) => course.id === courseId)?.name ?? "已刪除的課";
}

/** Plants from one month ("2026-12"), oldest first. */
export function plantsInMonth(schedule: Schedule, monthKey: string): Plant[] {
  return Object.entries(schedule.focusSessions ?? {})
    .map(([id, session]) => {
      const startedAt = new Date(session.startedAt);
      return {
        id,
        dateKey: toDateKey(startedAt),
        startedAt,
        minutes: session.minutes,
        stage: stageForMinutes(session.minutes),
        colorIndex: courseColorIndex(schedule, session.courseId),
        courseLabel: courseLabel(schedule, session.courseId),
      };
    })
    .filter((plant) => plant.dateKey.startsWith(monthKey))
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
}

export function shiftMonth(monthKey: string, months: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  return toDateKey(new Date(year, month - 1 + months, 1)).slice(0, 7);
}

/** The month of the earliest session, as far back as the garden goes; null when it's empty. */
export function firstGardenMonth(schedule: Schedule): string | null {
  const months = Object.values(schedule.focusSessions ?? {}).map((session) =>
    toDateKey(new Date(session.startedAt)).slice(0, 7),
  );
  return months.length > 0 ? months.sort()[0] : null;
}
