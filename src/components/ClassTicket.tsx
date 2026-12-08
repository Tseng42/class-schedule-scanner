import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { AttendanceStatus, Mood } from "../schema/schedule";
import { ATTENDANCE_LABELS, describeMeeting } from "../services/scheduling/attendance";
import type { CourseOccurrence } from "../services/scheduling/nextClass";
import { tapHaptic } from "../lib/haptics";
import { AttendanceButtons } from "./AttendanceButtons";
import { MoodPicker } from "./MoodFace";
import { asksMood } from "../services/mood/moodJournal";
import { stampSeconds } from "../hooks/useStampedTickets";

interface ClassTicketProps {
  occurrence: CourseOccurrence;
  now: Date;
  /** The course's timetable color, 0–3. */
  colorIndex: number;
  /** Set once it's marked, while that can still be undone. */
  stamp?: AttendanceStatus;
  /** Returns whether it was saved. */
  onMark: (status: AttendanceStatus) => boolean;
  onUndo: () => void;
  /** The mood picked for it, if any. */
  mood?: Mood;
  /** 心情點名: offered under the ticket while it's stamped as attended. */
  onMood?: (mood: Mood) => void;
}

/** Px the finger travels from the paper going taut to the stub coming off. */
const TEAR_DISTANCE = 96;
/** Let go past this share of the way and it tears; before it, it springs back. */
const TEAR_AT = 0.5;
/** The first share of the way only pulls the paper tight. */
const TAUT = 0.2;
const TAP_SLOP = 8;
const OTHER_STATUSES: AttendanceStatus[] = ["late", "leave", "official", "absent"];

const GLOWS = [
  ["lime", "mint", "sky"],
  ["pink", "pink", "lime"],
  ["sky", "sky", "pink"],
  ["mint", "lime", "sky"],
];

function prefersStill(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Where the stub is when pulled `progress` of the way: tight first, then opening from the top. */
function stubTransform(progress: number): string {
  const open = Math.max(0, (progress - TAUT) / (1 - TAUT));
  return `translateX(${Math.min(progress / TAUT, 1) * 3 + open * 5}px) rotate(${open * 13}deg)`;
}

/** Bars whose widths come from the text. Decoration only: there's nothing to scan. */
function Barcode({ text }: { text: string }) {
  let seed = [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 2147483647, 7);
  const bars: [number, number][] = [];
  for (let y = 3; y < 96;) {
    seed = (seed * 16807) % 2147483647;
    const height = 1 + (seed % 5);
    bars.push([y, height]);
    y += height + 2 + (seed % 3);
  }
  return (
    <svg viewBox="0 0 10 100" preserveAspectRatio="none" className="h-full w-7 bg-white" aria-hidden="true">
      {bars.map(([y, height]) => (
        <rect key={y} y={y} width="10" height={Math.min(height, 98 - y)} fill="#0b0b0d" />
      ))}
    </svg>
  );
}

/** Latin letters and digits in the ticket's typeface; Chinese stays upright, as slanting it would only distort it. */
function Printed({ text }: { text: string }) {
  return text
    .split(/([A-Za-zÀ-ÿ\d/:–][A-Za-zÀ-ÿ\d/:–&.,'’+()\- ]*)/)
    .filter(Boolean)
    .map((part, index) =>
      /^[A-Za-zÀ-ÿ\d/:–]/.test(part) ? (
        <span key={index} className="ticket-latin">
          {part}
        </span>
      ) : (
        part
      ),
    );
}

/** One ended class as a boarding pass: tearing off the stub (or tapping it) marks 有到. */
export function ClassTicket({ occurrence, now, colorIndex, stamp, onMark, onUndo, mood, onMood }: ClassTicketProps) {
  const { course } = occurrence;
  const when = describeMeeting(occurrence, now);
  const splitAt = when.lastIndexOf(" ");
  const stubRef = useRef<HTMLButtonElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ id: number; x: number; moved: boolean; progress: number } | null>(null);
  /** A drag also ends in a click, which isn't a tap. */
  const skipClickRef = useRef(false);
  const [tearing, setTearing] = useState(false);
  const [othersOpen, setOthersOpen] = useState(false);
  const [byKeyboard, setByKeyboard] = useState(false);

  useEffect(() => {
    if (!stamp) return;
    setOthersOpen(false);
    if (byKeyboard) undoRef.current?.focus({ preventScroll: true });
  }, [stamp, byKeyboard]);

  const springBack = () => {
    const stub = stubRef.current;
    if (!stub) return;
    const from = stub.style.transform;
    stub.style.transform = "";
    if (from && !prefersStill()) {
      stub.animate([{ transform: from }, { transform: "none" }], {
        duration: 320,
        easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
      });
    }
  };

  const tear = () => {
    const stub = stubRef.current;
    if (!stub || tearing) return;
    if (prefersStill()) {
      stub.style.transform = "";
      tapHaptic();
      onMark("present");
      return;
    }
    const from = stub.style.transform || "none";
    setTearing(true);
    tapHaptic();
    const torn = stubTransform(1);
    const flight = stub.animate(
      [
        { transform: from, opacity: 1, offset: 0, easing: "ease-in" },
        { transform: torn, opacity: 1, offset: 0.4, easing: "cubic-bezier(0.3, 0, 0.8, 0.6)" },
        { transform: "translate(70px, 60px) rotate(38deg)", opacity: 0, offset: 1 },
      ],
      { duration: 460, fill: "forwards" },
    );
    const finish = () => {
      setTearing(false);
      flight.cancel();
      if (!stub.isConnected) return;
      stub.style.transform = "";
    };
    // Saved at once, so closing the app during the flight loses nothing.
    if (!onMark("present")) {
      finish();
      return;
    }
    // Not `flight.finished`: animations stall while the page is in the background.
    window.setTimeout(finish, 460);
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (stamp || tearing || event.button !== 0) return;
    skipClickRef.current = false;
    dragRef.current = { id: event.pointerId, x: event.clientX, moved: false, progress: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > TAP_SLOP) drag.moved = true;
    drag.progress = Math.min(1, Math.max(0, dx / TEAR_DISTANCE));
    if (!prefersStill()) event.currentTarget.style.transform = stubTransform(drag.progress);
  };
  const endDrag = (event: PointerEvent<HTMLButtonElement>, released: boolean) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.id) return;
    dragRef.current = null;
    if (!drag.moved) {
      if (!released) springBack();
      return;
    }
    skipClickRef.current = true;
    if (released && drag.progress >= TEAR_AT) tear();
    else springBack();
  };

  const nameSize = course.name.length <= 8 ? "text-2xl" : course.name.length <= 12 ? "text-xl" : "text-base";
  const glow = GLOWS[colorIndex] ?? GLOWS[0];
  // The stub stays until it has flown off, even though the mark is already saved.
  const showStub = !stamp || tearing;

  return (
    <div>
      <div
        className="class-ticket"
        style={
          Object.fromEntries(glow.map((name, index) => [`--glow-${index}`, `var(--color-${name})`])) as CSSProperties
        }
      >
        <div className="ticket-glow" aria-hidden="true" />
        <div className="ticket-main">
          <p className="ticket-label" aria-hidden="true">
            CLASS PASS*
          </p>
          <p className={`ticket-name mt-2 line-clamp-2 leading-tight font-black ${nameSize}`}>
            <Printed text={course.name} />
          </p>
          <dl className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-2">
            {course.location && (
              <div className="max-w-full shrink-0">
                <dt>教室</dt>
                <dd className="leading-tight break-words">
                  <Printed text={course.location} />
                </dd>
              </div>
            )}
            <div className="shrink-0">
              <dt>日期</dt>
              <dd>
                <Printed text={when.slice(0, splitAt)} />
              </dd>
            </div>
            <div className="shrink-0">
              <dt>時間</dt>
              <dd>
                <Printed text={when.slice(splitAt + 1)} />
              </dd>
            </div>
          </dl>
          {stamp && (
            <span className="ticket-stamp" aria-hidden="true">
              {ATTENDANCE_LABELS[stamp]}
            </span>
          )}
        </div>
        <div className="relative w-22 shrink-0">
          {stamp && (
            <button
              ref={undoRef}
              type="button"
              onClick={onUndo}
              aria-label={`復原 ${course.name} ${when} 的點名`}
              className="absolute inset-y-0 right-0 left-2 rounded-xl text-sm font-black text-ink dark:text-white"
            >
              <span className="rounded-full border-2 border-ink bg-white px-3 py-2 text-ink">復原</span>
            </button>
          )}
          {showStub && (
            <button
              ref={stubRef}
              type="button"
              data-swipe-ignore
              aria-label={`${course.name} ${when} 有到`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(event) => endDrag(event, true)}
              onPointerCancel={(event) => endDrag(event, false)}
              onClick={(event) => {
                if (skipClickRef.current) {
                  skipClickRef.current = false;
                  return;
                }
                setByKeyboard(event.detail === 0);
                tear();
              }}
              className={`ticket-stub ${tearing ? "pointer-events-none" : ""}`}
            >
              <span className="flex flex-1 flex-col items-center justify-between py-3 pl-1">
                <span className="ticket-label [writing-mode:vertical-rl]" aria-hidden="true">
                  CHECK IN
                </span>
                <span className="text-xs font-black">有到</span>
              </span>
              <Barcode text={course.name} />
            </button>
          )}
        </div>
      </div>
      <p role="status" className="sr-only">
        {stamp ? `${course.name} 已記為${ATTENDANCE_LABELS[stamp]},${stampSeconds(stamp)} 秒內可以復原` : ""}
      </p>
      {stamp && onMood && asksMood(stamp) ? (
        // Same height as the 其他 row it takes the place of, so nothing below moves.
        <div className="mt-1 flex items-center justify-end gap-2">
          <span className="text-xs font-black text-ink/70 dark:text-white/70">心情如何?</span>
          <MoodPicker label={`${course.name} ${when} 心情`} selected={mood} onSelect={onMood} />
        </div>
      ) : (
      // Keeps its room once stamped, so the next ticket doesn't jump under the finger.
      <div className={`mt-1 flex flex-col items-end ${stamp ? "invisible" : ""}`}>
        <button
          type="button"
          aria-expanded={othersOpen}
          aria-label={`${course.name} ${when} 其他狀態`}
          onClick={() => setOthersOpen((open) => !open)}
          className="relative min-h-9 px-2 text-xs font-black text-ink/70 dark:text-white/70"
        >
          其他 {othersOpen ? "▴" : "▾"}
        </button>
        {othersOpen && (
          <div className="relative w-full">
            <AttendanceButtons
              label={`${course.name} ${when} 出缺席`}
              statuses={OTHER_STATUSES}
              onSelect={(status) => onMark(status)}
            />
          </div>
        )}
      </div>
      )}
    </div>
  );
}
