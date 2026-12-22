import { useEffect, useMemo, useRef, useState } from "react";
import type { CourseOccurrence } from "../services/scheduling/nextClass";
import {
  formatDuration,
  formatDurationWithSeconds,
  formatOccurrenceDay,
  isClassSoon,
} from "../services/scheduling/nextClass";
import { ROW_DOTS, dotAt, loadBoardFont, rasterize, type DotColor, type DotRow } from "../services/board/dotMatrix";
import { NextClassRing } from "./NextClassRing";
import { RollingNumber } from "./RollingNumber";

interface DepartureBoardProps {
  occurrence: CourseOccurrence;
  now: Date;
  /** The course's timetable color slot. */
  colorIndex: number;
  notes: string[];
  /** When today's wait for it began, for the ring; null when it isn't today. */
  waitFrom: Date | null;
}

const SLOTS = ["lime", "pink", "sky", "mint"];
/** CSS pixels from one dot to the next. */
const PITCH = 3.6;
/** Blank dot rows between lines. */
const LINE_GAP = 4;
const LINES = 3;
const OFF = "#2c333e";
const WHITE = "#f4f2ea";
/** A dot takes this long to turn over; each column starts a little after the one to its left. */
const FLIP_MS = 160;
const COLUMN_DELAY_MS = 11;
const LINE_DELAY_MS = 60;
/** One column every this long: about 14 dots a second, a bus-sign pace. */
const SCROLL_STEP_MS = 70;

/** The class the board last turned over for, so coming back to 課表 doesn't replay it. */
let lastFlipped: string | null = null;

function prefersStill(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The next class on a dot-matrix board: time, course, room. Lines too long for it run round in a loop. */
export function DepartureBoard({ occurrence, now, colorIndex, notes, waitFrom }: DepartureBoardProps) {
  const { course, timeSlot } = occurrence;
  const day = formatOccurrenceDay(occurrence, now);
  const key = `${course.id}@${occurrence.startAt.getTime()}`;
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [columns, setColumns] = useState(0);
  /** null while the bitmap typeface loads; false when it couldn't be fetched. */
  const [fontReady, setFontReady] = useState<boolean | null>(null);
  const [paused, setPaused] = useState(prefersStill);

  useEffect(() => {
    let alive = true;
    void loadBoardFont().then((ready) => alive && setFontReady(ready));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setColumns(Math.floor(entry.contentRect.width / PITCH)));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const lines = useMemo<DotRow[] | null>(() => {
    if (fontReady === null) return null;
    return [
      rasterize(timeSlot.startTime, fontReady),
      rasterize(course.name, fontReady, false),
      rasterize(course.location?.trim() || `~${timeSlot.endTime}`, fontReady),
    ];
  }, [fontReady, timeSlot.startTime, timeSlot.endTime, course.name, course.location]);

  const scrolls = lines !== null && columns > 0 && lines.some((line) => line.width > columns);

  // What the board showed before, so a new class turns over from the old one rather than from blank.
  const shownRef = useRef<DotRow[] | null>(null);
  const motionRef = useRef({ flipFrom: -1, offset: 0, lastStep: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || columns === 0) return;
    const ratio = window.devicePixelRatio || 1;
    const height = (ROW_DOTS * LINES + LINE_GAP * (LINES - 1)) * PITCH;
    canvas.width = Math.round(columns * PITCH * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.height = `${height}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const previous = shownRef.current;
    const motion = motionRef.current;
    if (lines && lastFlipped !== key) {
      lastFlipped = key;
      motion.flipFrom = prefersStill() ? -1 : performance.now();
      motion.offset = 0;
    }
    const flipEnds = () => motion.flipFrom + columns * COLUMN_DELAY_MS + LINES * LINE_DELAY_MS + FLIP_MS;

    const draw = (time: number) => {
      const accent = getComputedStyle(canvas).getPropertyValue(`--color-${SLOTS[colorIndex] ?? SLOTS[0]}`) || WHITE;
      const paint = (color: DotColor) => (color === 0 ? OFF : color === 1 ? WHITE : accent);
      const dot = PITCH * 0.8;
      context.clearRect(0, 0, columns * PITCH, height);
      for (let line = 0; line < LINES; line++) {
        const top = line * (ROW_DOTS + LINE_GAP) * PITCH;
        const next = lines?.[line];
        const old = previous?.[line];
        for (let column = 0; column < columns; column++) {
          const progress =
            motion.flipFrom < 0
              ? 1
              : Math.min(
                  1,
                  Math.max(0, (time - motion.flipFrom - column * COLUMN_DELAY_MS - line * LINE_DELAY_MS) / FLIP_MS),
                );
          // A disc turning over: it narrows to an edge, then opens on its other face.
          const face = Math.max(0.12, Math.abs(Math.cos(Math.PI * progress)));
          const width = dot * face;
          for (let row = 0; row < ROW_DOTS; row++) {
            const source = progress < 0.5 ? old : next;
            const color = source ? dotAt(source, column, row, progress < 0.5 ? 0 : motion.offset, columns) : 0;
            context.fillStyle = paint(color);
            context.fillRect(column * PITCH + (dot - width) / 2, top + row * PITCH, width, dot);
          }
        }
      }
    };

    let frame = 0;
    const tick = (time: number) => {
      const flipping = motion.flipFrom >= 0 && time < flipEnds();
      const running = scrolls && !paused && !flipping;
      if (running) {
        if (motion.lastStep === 0) motion.lastStep = time;
        const steps = Math.floor((time - motion.lastStep) / SCROLL_STEP_MS);
        if (steps > 0) {
          motion.offset += steps;
          motion.lastStep += steps * SCROLL_STEP_MS;
        }
      }
      draw(time);
      if (flipping || running) frame = requestAnimationFrame(tick);
      else motion.lastStep = 0;
    };
    frame = requestAnimationFrame(tick);
    if (lines) shownRef.current = lines;
    return () => {
      cancelAnimationFrame(frame);
      motion.lastStep = 0;
    };
  }, [lines, columns, colorIndex, key, scrolls, paused]);

  const spoken = `${course.name}${course.location ? `,${course.location}` : ""}`;
  const board = <canvas ref={canvasRef} aria-hidden="true" className="block w-full" />;

  return (
    <section className="rounded-3xl bg-[#232a35] p-5 text-white">
      {waitFrom ? (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-black">下一堂課</h2>
            <p className="mt-1 text-sm font-bold text-white/70">
              {day} {timeSlot.startTime} 上課
              <span className="sr-only">,還有 {formatDuration(occurrence.startAt.getTime() - now.getTime())}</span>
            </p>
            {isClassSoon(occurrence.startAt, now) && (
              <p className="mt-1 text-sm font-black text-[#ffb020]">快上課了</p>
            )}
          </div>
          <NextClassRing waitFrom={waitFrom} startAt={occurrence.startAt} now={now} on="board" />
        </div>
      ) : (
        <>
          <h2 className="text-lg font-black">下一堂課</h2>
          <p className="mt-1 text-sm font-bold text-white/70">
            {day} {timeSlot.startTime} 上課,還有{" "}
            <span className="tabular-nums">
              <RollingNumber
                value={formatDurationWithSeconds(occurrence.startAt.getTime() - now.getTime())}
                direction="down"
              />
            </span>
          </p>
        </>
      )}
      <p className="sr-only">{spoken}</p>
      <div className="mt-4 rounded-2xl bg-[#1a1f27] p-2.5 shadow-[inset_0_0_0_4px_#1f252e]">
        <div ref={boxRef}>
          {scrolls ? (
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              aria-label={paused ? "讓看板繼續捲動" : "暫停看板捲動"}
              className="block w-full rounded-lg"
            >
              {board}
            </button>
          ) : (
            board
          )}
        </div>
      </div>
      {scrolls && <p className="mt-2 text-xs font-bold text-white/50">{paused ? "點看板繼續捲動" : "點看板暫停"}</p>}
      {notes.map((text, index) => (
        <p key={index} className="mt-2 text-sm font-bold">
          備註:{text}
        </p>
      ))}
    </section>
  );
}
