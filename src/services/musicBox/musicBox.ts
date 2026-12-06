import type { DayOfWeek } from "../../schema/course";
import type { Schedule } from "../../schema/schedule";
import { BLOCK_COLORS } from "../scheduling/weekLayout";

/*
 * 課表音樂盒: the weekly timetable read as a score. A line sweeps Monday to Sunday, and each class
 * rings as it's passed. Earlier classes ring higher, and every pitch is on the major pentatonic
 * scale, so any timetable sounds pleasant.
 */

/** Seconds for the line to cross the whole week. */
export const SWEEP_SECONDS = 8;
/** Pitches in the scale, low to high. */
export const DEGREES = 10;
/** Semitones above C5 for C D E G A, two octaves. */
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const C5 = 523.25;
const WEEK: DayOfWeek[] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
/** Each day's part of the sweep covers these hours. */
const DAY_START = 7 * 60;
const DAY_END = 22 * 60;

export interface MusicNote {
  key: string;
  name: string;
  colorIndex: number;
  day: DayOfWeek;
  startTime: string;
  /** 0 is the lowest pitch, DEGREES - 1 the highest. */
  degree: number;
  /** Where in the sweep it rings, 0–1. */
  at: number;
}

export interface MusicScore {
  /** Monday to Friday, plus the weekend when there are classes then. */
  days: DayOfWeek[];
  /** In the order they ring. */
  notes: MusicNote[];
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function buildScore(schedule: Schedule): MusicScore {
  const slots = schedule.courses.flatMap((course, index) =>
    course.timeSlots.map((slot) => ({ course, slot, colorIndex: index % BLOCK_COLORS.length })),
  );
  const weekend = slots.some(({ slot }) => slot.dayOfWeek === "SA" || slot.dayOfWeek === "SU");
  const days = weekend ? WEEK : WEEK.slice(0, 5);
  const starts = slots.map(({ slot }) => minutesOf(slot.startTime));
  const earliest = Math.min(...starts);
  const latest = Math.max(...starts);

  const notes = slots
    .filter(({ slot }) => days.includes(slot.dayOfWeek))
    .map(({ course, slot, colorIndex }) => {
      const start = minutesOf(slot.startTime);
      const within = Math.min(0.92, Math.max(0.08, (start - DAY_START) / (DAY_END - DAY_START)));
      return {
        key: `${course.id}|${slot.id}`,
        name: course.name,
        colorIndex,
        day: slot.dayOfWeek,
        startTime: slot.startTime,
        degree: latest === earliest ? Math.floor(DEGREES / 2) : Math.round(((latest - start) / (latest - earliest)) * (DEGREES - 1)),
        at: (days.indexOf(slot.dayOfWeek) + within) / days.length,
      };
    })
    .sort((a, b) => a.at - b.at);
  return { days, notes };
}

/** One music-box tine: a sine with two quick metallic overtones, struck and left to ring out. */
function strike(context: AudioContext, output: AudioNode, frequency: number, when: number) {
  const partials: [number, number, number][] = [
    // [frequency ratio, loudness, seconds to fade]
    [1, 0.5, 1.8],
    [3.01, 0.12, 0.45],
    [6.2, 0.05, 0.12],
  ];
  for (const [ratio, loudness, fade] of partials) {
    const oscillator = context.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency * ratio;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(loudness, when + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + fade);
    oscillator.connect(gain).connect(output);
    oscillator.start(when);
    oscillator.stop(when + fade + 0.05);
  }
}

export interface MusicBoxPlayback {
  context: AudioContext;
  /** AudioContext time when the line is at the start of the week. */
  startsAt: number;
}

/** Schedules the whole week at once on a fresh AudioContext. Call from a tap: browsers only allow sound after one. */
export function playScore(score: MusicScore): MusicBoxPlayback {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = 0.35;
  const compressor = context.createDynamicsCompressor();
  master.connect(compressor).connect(context.destination);
  // A short echo for the shimmer of a music box's wooden case.
  const echo = context.createDelay();
  echo.delayTime.value = 0.18;
  const feedback = context.createGain();
  feedback.gain.value = 0.25;
  const wet = context.createGain();
  wet.gain.value = 0.2;
  master.connect(echo).connect(feedback).connect(echo);
  echo.connect(wet).connect(compressor);

  const startsAt = context.currentTime + 0.15;
  for (const note of score.notes) {
    const frequency = C5 * 2 ** (PENTATONIC[note.degree] / 12);
    strike(context, master, frequency, startsAt + note.at * SWEEP_SECONDS);
  }
  return { context, startsAt };
}
