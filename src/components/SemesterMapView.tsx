import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { accentHex } from "../lib/theme";
import { ATTENDANCE_LABELS } from "../services/scheduling/attendance";
import { parseDateKey, toDateKey } from "../services/scheduling/dateKey";
import { EXAM_RADIUS, MAP_WIDTH, SPACE_RADIUS, layoutMap, type Point } from "../services/semesterMap/mapLayout";
import type { MapSpace, SemesterMap } from "../services/semesterMap/semesterMap";
import { FinishFlag, FinishLand, Pawn, WeekLand } from "./MapScenery";

const INK = "#3b342b";
const PAPER = "#fffaf0";
/** Where the pawn stood when the map was last open. Only for the walk, so it stays on this device. */
const SEEN_KEY = "class-schedule-scanner:map-seen";
/** However long it's been, the pawn walks at most this many spaces, so nobody waits for it. */
const LONGEST_WALK = 10;
const HOP_MS = 240;
const WEEKDAYS = "日一二三四五六";

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

function writeSeen(id: string): void {
  try {
    localStorage.setItem(SEEN_KEY, id);
  } catch {
    // Without storage the pawn just doesn't walk next time.
  }
}

function dateLabel(space: MapSpace): string {
  const date = parseDateKey(space.dateKey);
  return `${date.getMonth() + 1}/${date.getDate()} 週${WEEKDAYS[date.getDay()]}${space.time ? ` ${space.time}` : ""}`;
}

function examState(space: MapSpace): string {
  if (space.passed) return "考完了";
  const today = parseDateKey(toDateKey(new Date()));
  const days = Math.round((parseDateKey(space.dateKey).getTime() - today.getTime()) / 86400000);
  return days <= 0 ? "今天考" : days === 1 ? "明天考" : `還有 ${days} 天`;
}

function spaceState(space: MapSpace): string {
  if (space.kind === "exam") return examState(space);
  if (space.status) return ATTENDANCE_LABELS[space.status];
  return space.passed ? "還沒點名" : "還沒上";
}

function shorten(text: string, length: number): string {
  const letters = [...text];
  return letters.length > length ? `${letters.slice(0, length - 1).join("")}…` : text;
}

/** One printed space: colored in when attended, empty with a broken edge when not, faint while still ahead. */
function Space({ space, x, y, color, selected }: Point & { space: MapSpace; color: string; selected: boolean }) {
  const ring = selected && (
    <circle r={(space.kind === "exam" ? EXAM_RADIUS : SPACE_RADIUS) + 5} fill="none" stroke="#d9532c" strokeWidth="3" />
  );
  if (space.kind === "exam") {
    return (
      <g transform={`translate(${x} ${y})`} textAnchor="middle" fontWeight="900">
        {ring}
        <circle r={EXAM_RADIUS} fill={PAPER} stroke={INK} strokeWidth="2.5" />
        <circle r={EXAM_RADIUS - 5} fill={space.passed ? color : PAPER} stroke={INK} strokeWidth="1.5" />
        <text y="6" fontSize="17" fill={INK}>
          考
        </text>
        <rect x="-36" y={EXAM_RADIUS - 1} width="72" height="29" rx="6" fill={INK} />
        <text y={EXAM_RADIUS + 11} fontSize="11" fill={PAPER}>
          {shorten(space.courseName, 6)}
        </text>
        <text y={EXAM_RADIUS + 23} fontSize="10" fill="#ffd27a">
          {examState(space)}
        </text>
      </g>
    );
  }
  const missed = space.status !== undefined && !space.attended;
  const unmarked = space.passed && !space.status;
  return (
    <g transform={`translate(${x} ${y})`} textAnchor="middle" fontWeight="900">
      {ring}
      <circle r={SPACE_RADIUS} fill={PAPER} />
      <circle
        r={SPACE_RADIUS}
        fill={missed || unmarked ? PAPER : color}
        fillOpacity={space.attended || missed || unmarked ? 1 : 0.28}
        stroke={INK}
        strokeWidth={space.attended ? 2.4 : 1.6}
        strokeOpacity={space.attended || unmarked ? 1 : 0.55}
        strokeDasharray={missed ? "4 4" : undefined}
      />
      <text y="6" fontSize="16" fill={INK} fillOpacity={space.attended || unmarked ? 1 : missed ? 0.35 : 0.6}>
        {unmarked ? "?" : [...space.courseName][0]}
      </text>
    </g>
  );
}

const LEGEND = [
  { label: "有到", className: "bg-lime border-2 border-[#3b342b]" },
  { label: "沒去、請假", className: "bg-white border-2 border-dashed border-[#3b342b]/60" },
  { label: "還沒點名", className: "bg-white border-2 border-[#3b342b]", mark: "?" },
  { label: "還沒上", className: "bg-[color-mix(in_srgb,var(--color-lime)_28%,#fffaf0)] border border-[#3b342b]/50" },
];

/** The printed board itself with the pawn on it. */
function Board({
  map,
  selected,
  onSelect,
  pawnRef,
}: {
  map: SemesterMap;
  selected: MapSpace | null;
  onSelect: (space: MapSpace) => void;
  pawnRef: React.RefObject<SVGGElement | null>;
}) {
  const layout = useMemo(() => layoutMap(map), [map]);
  const colors = accentHex();
  const { places, start, finish } = layout;
  // Read once, before this visit is written over it below.
  const [seen] = useState(readSeen);

  useLayoutEffect(() => {
    const pawn = pawnRef.current;
    if (!pawn) return;
    const pointAt = (index: number) => (index < 0 ? start : places[index]);
    const put = (x: number, y: number) => pawn.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    const goal = map.position;
    const seenIndex = seen === null ? -1 : places.findIndex(({ space }) => space.id === seen);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = still ? goal : Math.min(goal, Math.max(seenIndex, goal - LONGEST_WALK));
    put(pointAt(from).x, pointAt(from).y);
    pawn.scrollIntoView({ block: "center" });
    if (from === goal) return;

    // The page keeps the pawn in the middle as it walks, until it's touched.
    const board = pawn.ownerSVGElement;
    const scroller = board?.closest<HTMLElement>("[data-map-scroller]");
    let following = true;
    const stopFollowing = () => {
      following = false;
    };
    scroller?.addEventListener("pointerdown", stopFollowing);
    scroller?.addEventListener("wheel", stopFollowing, { passive: true });
    const follow = (y: number) => {
      if (!following || !scroller || !board) return;
      const box = board.getBoundingClientRect();
      const view = scroller.getBoundingClientRect();
      scroller.scrollTop += box.top + (y / MAP_WIDTH) * box.width - (view.top + view.height / 2);
    };

    let frame = 0;
    let startedAt = 0;
    // Let the page finish opening before setting off.
    const timer = window.setTimeout(() => {
      const walk = (time: number) => {
        startedAt ||= time;
        const walked = (time - startedAt) / HOP_MS;
        const step = Math.min(Math.floor(walked), goal - from);
        if (step >= goal - from) {
          put(pointAt(goal).x, pointAt(goal).y);
          follow(pointAt(goal).y);
          return;
        }
        const t = walked - step;
        const a = pointAt(from + step);
        const b = pointAt(from + step + 1);
        put(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 16);
        follow(a.y + (b.y - a.y) * t);
        frame = requestAnimationFrame(walk);
      };
      frame = requestAnimationFrame(walk);
    }, 450);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      scroller?.removeEventListener("pointerdown", stopFollowing);
      scroller?.removeEventListener("wheel", stopFollowing);
    };
  }, [map, places, start, pawnRef, seen]);

  useEffect(() => {
    if (map.position >= 0) writeSeen(map.spaces[map.position].id);
  }, [map]);

  return (
    <div
      className="relative mx-auto w-full max-w-[30rem] overflow-hidden rounded-3xl border-2 border-[#3b342b] bg-[#f3e3bd]"
      style={{ aspectRatio: `${MAP_WIDTH} / ${layout.height}` }}
    >
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${layout.height}`}
        aria-hidden="true"
        className="absolute inset-0 size-full"
        style={{ fontFamily: "inherit" }}
      >
        <rect width={MAP_WIDTH} height={layout.height} fill="#f3e3bd" />
        {layout.weeks.map((week) => (
          <WeekLand key={week.number} week={week} />
        ))}
        <FinishLand top={finish.y - 70} bottom={layout.height} />
        <path d={layout.road} fill="none" stroke={INK} strokeWidth="17" strokeLinecap="round" />
        <path d={layout.road} fill="none" stroke={PAPER} strokeWidth="13" strokeLinecap="round" />
        <path d={layout.road} fill="none" stroke={INK} strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="2 7" strokeLinecap="round" />

        {layout.weeks.map((week) => {
          const text = week.empty ? `第 ${week.number} 週 · ${shorten(week.holiday ?? "沒有課", 5)}` : `第 ${week.number} 週`;
          const width = week.empty ? 118 : 64;
          return (
            <g
              key={week.number}
              transform={`translate(${week.labelSide === "left" ? 12 : MAP_WIDTH - 12 - width} ${week.top + 11})`}
            >
              <rect width={width} height="22" rx="11" fill={INK} />
              <text x={width / 2} y="15.5" textAnchor="middle" fontSize="12" fontWeight="900" fill={PAPER}>
                {text}
              </text>
            </g>
          );
        })}

        <g transform={`translate(${start.x} ${start.y})`} textAnchor="middle" fontWeight="900">
          <circle r="27" fill="#d9532c" stroke={INK} strokeWidth="2.5" />
          <text y="5.5" fontSize="16" fill={PAPER}>
            開學
          </text>
        </g>
        <FinishFlag x={finish.x} y={finish.y} />
        <text x={finish.x} y={finish.y + 38} textAnchor="middle" fontSize="18" fontWeight="900" fill={INK}>
          學期結束
        </text>

        {places.map(({ space, x, y }) => (
          <Space
            key={space.id}
            space={space}
            x={x}
            y={y}
            color={colors[space.colorIndex]}
            selected={space.id === selected?.id}
          />
        ))}
        <g ref={pawnRef}>
          <Pawn />
        </g>
      </svg>

      <ol aria-label="每一堂課">
        {places.map(({ space, x, y }, index) => (
          <li key={space.id}>
            <button
              type="button"
              onClick={() => onSelect(space)}
              aria-current={index === map.position ? "step" : undefined}
              aria-label={`${dateLabel(space)} ${space.courseName}${space.kind === "exam" ? ` 考試 ${space.title}` : ""},${spaceState(space)}`}
              className="absolute aspect-square w-[14%] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${(x / MAP_WIDTH) * 100}%`, top: `${(y / layout.height) * 100}%` }}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * 學期地圖, full screen: the semester as a paper board game. A space per class, a big one per exam,
 * and a pawn that walks on from where it stood last time.
 */
export function SemesterMapView({ map, onClose }: { map: SemesterMap | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const pawnRef = useRef<SVGGElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [selected, setSelected] = useState<MapSpace | null>(null);
  const playable = map !== null && map.spaces.length > 0;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      root?.removeAttribute("inert");
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="semester-map-title"
      data-expand-target
      data-swipe-ignore
      className="fixed inset-0 z-[60] flex flex-col overscroll-none bg-cream text-ink dark:bg-ink dark:text-white"
    >
      <div className="flex items-start gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0 flex-1">
          <h2 id="semester-map-title" className="text-2xl font-black">
            學期地圖
          </h2>
          {playable && (
            <p className="mt-1 text-sm font-bold text-ink/60 dark:text-white/60">
              走了 {map.classesDone} 格,還有 {map.classesLeft} 格
            </p>
          )}
        </div>
        {playable && (
          <button
            type="button"
            onClick={() =>
              pawnRef.current?.scrollIntoView({
                block: "center",
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
              })
            }
            className="mt-1 shrink-0 rounded-full bg-ink px-4 py-2 text-sm font-black text-lime transition-transform active:scale-95 dark:bg-lime dark:text-ink"
          >
            找棋子
          </button>
        )}
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="關閉學期地圖"
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-2xl leading-none font-black"
        >
          ×
        </button>
      </div>

      {playable ? (
        <>
          <ul aria-label="格子的意思" className="flex flex-wrap gap-x-3 gap-y-1 px-5 pb-3">
            {LEGEND.map(({ label, className, mark }) => (
              <li key={label} className="flex items-center gap-1 text-xs font-bold text-ink/70 dark:text-white/70">
                <span
                  aria-hidden="true"
                  className={`grid size-4 place-items-center rounded-full text-[0.6rem] leading-none font-black text-ink ${className}`}
                >
                  {mark}
                </span>
                {label}
              </li>
            ))}
          </ul>
          <div data-map-scroller className="min-h-0 flex-1 overflow-y-auto px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Board map={map} selected={selected} onSelect={setSelected} pawnRef={pawnRef} />
          </div>
          <div aria-live="polite">
            {selected && (
              <div className="flex items-center gap-3 border-t-2 border-ink/10 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-white/10 dark:bg-[#1c1f27]">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-black">
                    {selected.courseName}
                    {selected.kind === "exam" && ` · ${selected.title || "考試"}`}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-ink/60 dark:text-white/60">{dateLabel(selected)}</p>
                </div>
                <p className="shrink-0 text-sm font-black">{spaceState(selected)}</p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="收起說明"
                  className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-xl leading-none font-black"
                >
                  ×
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        <p className="mx-4 mt-4 rounded-3xl border-2 border-ink/10 bg-white p-6 text-center text-sm font-bold text-ink/70 dark:border-white/10 dark:bg-white/5 dark:text-white/70">
          {map ? "這學期還沒有課,先新增課程就會有地圖。" : "先到「設定」填學期結束日,地圖才知道終點在哪裡。"}
        </p>
      )}
    </div>,
    document.body,
  );
}
