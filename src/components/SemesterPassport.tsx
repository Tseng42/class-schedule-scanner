import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { formatDateRange } from "../lib/formatDate";
import { accentHex } from "../lib/theme";
import { formatFocusTime } from "../services/focus/focusTimer";
import {
  formatClassTime,
  type Passport,
  type PassportPage,
  type PassportStamp,
} from "../services/passport/passportData";
import { parseDateKey } from "../services/scheduling/dateKey";
import { mondayOf } from "../services/scheduling/weekLayout";
import type { Skyline } from "../services/skyline/skylineData";
import { drawFlatCity } from "../services/skyline/skylineCard";
import { SkylineScene } from "../services/skyline/skylineScene";

interface SemesterPassportProps {
  passport: Passport;
  /** Open at this course's page instead of the cover. */
  courseId?: string;
  /** The semester city, cut out and pasted on the cover. */
  skyline?: Skyline | null;
  onClose: () => void;
}

const PAPER = "#f5efe0";

/** Steady 0–1 from a string, so a stamp lands the same way every time. */
function hash(text: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let index = 0; index < text.length; index++) h = Math.imul(h ^ text.charCodeAt(index), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** A course color pushed toward dark ink, so pale theme colors still read as a stamp on paper. */
function inkOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (channel: number, dark: number) => Math.round(channel * 0.5 + dark * 0.5);
  return `rgb(${mix((n >> 16) & 255, 0x1d)} ${mix((n >> 8) & 255, 0x24)} ${mix(n & 255, 0x33)})`;
}

/** Short enough to fit across a stamp. */
function shortName(name: string): string {
  const latin = /^[\x20-\x7e]+$/.test(name);
  const limit = latin ? 11 : 6;
  return name.length > limit ? `${name.slice(0, limit - 1)}…` : name;
}

/** The speckled, uneven ink every stamp is printed with. */
function InkFilter() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <filter id="passport-ink">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="noise" />
        <feColorMatrix
          in="noise"
          type="matrix"
          values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.95"
          result="speckle"
        />
        <feComposite in="SourceGraphic" in2="speckle" operator="in" />
      </filter>
    </svg>
  );
}

const DARK_INKS = ["#26272b", "#3a4150", "#4a4540", "#2e3a4a"];
const LATE_INK = "#b23a32";
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONO = '"Courier New", Courier, ui-monospace, monospace';
const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Mostly dark post-office ink, now and then the course's color; a late class is always stamped red. */
function inkFor(stamp: PassportStamp, key: string, courseInk: string): string {
  if (stamp.status === "late") return LATE_INK;
  if (hash(key, 6) < 0.25) return courseInk;
  return DARK_INKS[Math.floor(hash(key, 7) * DARK_INKS.length)];
}

/**
 * One postmark: a round date stamp with the course around the rim (sometimes double-ringed, sometimes
 * a box), the date in the middle, and on some, wavy cancellation lines trailing off to the right.
 */
function Postmark({
  stamp,
  page,
  courseInk,
  week,
  fresh,
  style,
}: {
  stamp: PassportStamp;
  page: PassportPage;
  courseInk: string;
  week: number;
  fresh: boolean;
  style: CSSProperties;
}) {
  const id = useId();
  const key = `${page.courseId}|${stamp.dateKey}|${stamp.startTime}`;
  const ink = inkFor(stamp, key, courseInk);
  const roll = hash(key, 1);
  const kind = roll < 0.62 ? "round" : roll < 0.8 ? "double" : "box";
  const wavy = kind !== "box" && hash(key, 8) < 0.4;
  const bars = kind === "round" && hash(key, 9) < 0.35;
  const tilt = (hash(key, 2) - 0.5) * (stamp.status === "late" ? 44 : 28);
  const date = parseDateKey(stamp.dateKey);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = String(date.getFullYear());
  const formats = [
    { text: `${dd} ${MONTHS[date.getMonth()]} ${yyyy.slice(2)}`, size: 13 },
    { text: `${yyyy}.${mm}.${dd}`, size: 12.5 },
    { text: `${mm}·${dd}`, size: 19 },
  ];
  const format = formats[Math.floor(hash(key, 10) * formats.length)];
  const mark = stamp.status === "late" ? "遲到" : stamp.status === "official" ? "公假" : null;
  const paint = { fill: ink } as const;
  const [top, bottom] = kind === "double" ? [37, 42] : [34, 40];

  return (
    <div
      className={`passport-stamp absolute ${fresh ? "passport-stamp-fresh" : ""}`}
      style={{ ...style, transform: `rotate(${tilt}deg)`, opacity: 0.72 + hash(key, 5) * 0.23 }}
    >
      <svg viewBox="0 0 100 100" className="size-full overflow-visible">
        <g filter="url(#passport-ink)" stroke={ink} fill="none">
          {kind === "box" ? (
            <>
              <rect
                x="4"
                y="20"
                width="92"
                height="60"
                strokeWidth="2.5"
                strokeDasharray={hash(key, 11) < 0.5 ? "5 2" : undefined}
              />
              <text x="50" y="38" textAnchor="middle" fontSize="10" fontWeight="700" stroke="none" style={paint}>
                {shortName(page.name)}
              </text>
              <text
                x="50"
                y="57"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                stroke="none"
                style={{ ...paint, fontFamily: MONO }}
              >
                {yyyy}.{mm}.{dd}
              </text>
              <text
                x="50"
                y="72"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                stroke="none"
                style={{ ...paint, fontFamily: MONO }}
              >
                第{week}週 {stamp.startTime}
                {mark ? ` ${mark}` : ""}
              </text>
            </>
          ) : (
            <>
              <circle cx="50" cy="50" r={kind === "double" ? 46 : 45} strokeWidth={kind === "double" ? 2 : 3} />
              {kind === "double" && <circle cx="50" cy="50" r="31" strokeWidth="1.5" />}
              {bars && (
                <>
                  <line x1="12" y1="38" x2="88" y2="38" strokeWidth="1.6" />
                  <line x1="12" y1="66" x2="88" y2="66" strokeWidth="1.6" />
                </>
              )}
              <path id={`${id}-top`} d={`M ${50 - top} 50 A ${top} ${top} 0 0 1 ${50 + top} 50`} stroke="none" />
              <path
                id={`${id}-bottom`}
                d={`M ${50 - bottom} 50 A ${bottom} ${bottom} 0 0 0 ${50 + bottom} 50`}
                stroke="none"
              />
              <text
                fontSize="11"
                fontWeight="800"
                letterSpacing="1"
                stroke="none"
                style={{ ...paint, fontFamily: SANS }}
              >
                <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">
                  {shortName(page.name)}
                </textPath>
              </text>
              <text
                fontSize="8.5"
                fontWeight="700"
                letterSpacing="1"
                stroke="none"
                style={{ ...paint, fontFamily: SANS }}
              >
                <textPath href={`#${id}-bottom`} startOffset="50%" textAnchor="middle">
                  第 {week} 週
                </textPath>
              </text>
              {kind === "double" && (
                <>
                  <text x="9.5" y="53" textAnchor="middle" fontSize="7" stroke="none" style={paint}>
                    ★
                  </text>
                  <text x="90.5" y="53" textAnchor="middle" fontSize="7" stroke="none" style={paint}>
                    ★
                  </text>
                </>
              )}
              <text
                x="50"
                y="55"
                textAnchor="middle"
                fontSize={kind === "double" ? format.size * 0.85 : format.size}
                fontWeight="700"
                stroke="none"
                style={{ ...paint, fontFamily: MONO }}
              >
                {format.text}
              </text>
              <text
                x="50"
                y="64"
                textAnchor="middle"
                fontSize="7.5"
                fontWeight="700"
                stroke="none"
                style={{ ...paint, fontFamily: MONO }}
              >
                {stamp.startTime}
                {mark ? ` ${mark}` : ""}
              </text>
            </>
          )}
          {wavy &&
            [32, 41, 50, 59, 68].map((y) => (
              <path key={y} d={`M 94 ${y} q 10 -6 20 0 t 20 0 t 20 0 t 20 0`} strokeWidth="2.2" />
            ))}
        </g>
      </svg>
    </div>
  );
}

const COLUMNS = 3;
/** Rows sit a little closer than columns, and alternate rows shift sideways, so edges just touch. */
const ROW_STEP = 0.86;

/** Where each postmark lands on the page, in grid cells: scattered but never over another's date. */
function scatter(page: PassportPage) {
  const rows = Math.ceil(page.stamps.length / COLUMNS);
  const height = rows * ROW_STEP + 0.35;
  const items = page.stamps.map((stamp, index) => {
    const key = `${page.courseId}|${stamp.dateKey}|${stamp.startTime}`;
    const row = Math.floor(index / COLUMNS);
    const column = index % COLUMNS;
    const size = 0.82 + hash(key, 12) * 0.22;
    const loose = column + 0.5 + (row % 2 ? 0.15 : -0.15) + (hash(key, 3) - 0.5) * 0.16;
    // Only a sliver of an edge stamp runs off the page.
    const x = Math.min(COLUMNS - size / 2 + 0.06, Math.max(size / 2 - 0.06, loose));
    const y = row * ROW_STEP + 0.6 + (hash(key, 4) - 0.5) * 0.16;
    return {
      stamp,
      style: {
        left: `${((x - size / 2) / COLUMNS) * 100}%`,
        top: `${((y - size / 2) / height) * 100}%`,
        width: `${(size / COLUMNS) * 100}%`,
        aspectRatio: "1",
      } satisfies CSSProperties,
    };
  });
  return { height, items };
}

const SCRIBBLE = '"Scribble", "Segoe Print", "Bradley Hand", cursive';
const COLLAGE_RED = "#c8352e";
const COLLAGE_PAPER = "#e9e6df";
/** Paper grain, drawn once as a tiny SVG noise tile. */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.28  0 0 0 0 0.25  0 0 0 0.18 0"/></filter><rect width="160" height="160" filter="url(#g)"/></svg>',
)}")`;

/** A torn-paper outline as a clip-path, jagged on the sides given (in % of the piece's size). */
function tornClip(seed: string, edges: { top?: number; right?: number; bottom?: number; left?: number }): string {
  const steps = 24;
  const points: string[] = [];
  const jag = (side: number, index: number, depth = 0) => (depth ? hash(seed, side * 100 + index) * depth : 0);
  for (let i = 0; i <= steps; i++) points.push(`${(i / steps) * 100}% ${jag(1, i, edges.top)}%`);
  for (let i = 1; i <= steps; i++) points.push(`${100 - jag(2, i, edges.right)}% ${(i / steps) * 100}%`);
  for (let i = 1; i <= steps; i++) points.push(`${100 - (i / steps) * 100}% ${100 - jag(3, i, edges.bottom)}%`);
  for (let i = 1; i < steps; i++) points.push(`${jag(4, i, edges.left)}% ${100 - (i / steps) * 100}%`);
  return `polygon(${points.join(", ")})`;
}

/** The semester city by day as a cut-out picture with a clear sky; the flat drawing where WebGL is missing. */
function useCitySnapshot(skyline: Skyline | null | undefined): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!skyline || skyline.totalFloors === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 540;
    const colors = accentHex();
    const scene = SkylineScene.create(canvas, true);
    if (scene) {
      scene.setLight({ elevation: 45, isDay: true, progress: 0.35, rising: true });
      scene.setCity(skyline, colors);
      scene.render(10, 0);
      setSrc(canvas.toDataURL());
      scene.dispose();
      canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawFlatCity(ctx, skyline, colors, 20, 20, 680, 500);
    setSrc(canvas.toDataURL());
  }, [skyline]);
  return src;
}

/** A red-pen arrow, drawn as one loose stroke with a two-line head. */
function PenArrow({
  d,
  head,
  className,
  style,
}: {
  d: string;
  head: string;
  className: string;
  style?: CSSProperties;
}) {
  return (
    <svg viewBox="0 0 100 100" className={`pointer-events-none absolute overflow-visible ${className}`} style={style}>
      <path d={d} fill="none" stroke={COLLAGE_RED} strokeWidth="3" strokeLinecap="round" />
      <path d={head} fill="none" stroke={COLLAGE_RED} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The cover as a paper collage: torn grey paper, a big red circle, and cut-outs of this semester's own
 * things (the city by day, the latest ticket, a few postmarks) with red-pen notes on top.
 */
function Cover({ passport, skyline, colors }: { passport: Passport; skyline?: Skyline | null; colors: string[] }) {
  const city = useCitySnapshot(skyline);
  // The newest stamps from different courses, for the postmarks pasted on the cover.
  const recent = passport.pages
    .filter((page) => page.stamps.length > 0)
    .map((page) => ({ page, stamp: page.stamps[page.stamps.length - 1] }))
    .sort((a, b) => `${b.stamp.dateKey}${b.stamp.startTime}`.localeCompare(`${a.stamp.dateKey}${a.stamp.startTime}`));
  const latest = recent[0];
  const firstMonday = mondayOf(parseDateKey(passport.startKey)).getTime();
  const weekOf = (dateKey: string) => Math.floor((parseDateKey(dateKey).getTime() - firstMonday) / (7 * 86400000)) + 1;
  const hours = Math.round(passport.totalMinutes / 60);
  const pasted: CSSProperties[] = [
    { right: "3%", top: "29%", width: "27%", aspectRatio: "1" },
    { left: "3%", top: "60%", width: "25%", aspectRatio: "1" },
    { left: "8%", top: "31%", width: "21%", aspectRatio: "1" },
  ];

  return (
    <div
      className="relative h-full overflow-hidden rounded-[1.75rem] text-[#2b2b2b]"
      style={{ background: COLLAGE_PAPER, backgroundImage: GRAIN }}
    >
      {/* Newspaper and graph-paper scraps along the top. */}
      <div
        aria-hidden="true"
        className="absolute top-0 -left-[2%] h-[8%] w-[58%] opacity-70"
        style={{
          background: "#d3d0c8",
          backgroundImage:
            "repeating-linear-gradient(transparent 0 5px, rgb(60 60 60 / 0.28) 5px 6px), linear-gradient(90deg, transparent 48%, rgb(60 60 60 / 0.2) 48% 49%, transparent 49%)",
          clipPath: tornClip("news", { bottom: 22, right: 4 }),
        }}
      />
      <div
        aria-hidden="true"
        className="absolute top-0 right-0 h-[6%] w-[46%] opacity-60"
        style={{
          background: "#f2f0ea",
          backgroundImage:
            "linear-gradient(rgb(90 90 90 / 0.25) 1px, transparent 1px), linear-gradient(90deg, rgb(90 90 90 / 0.25) 1px, transparent 1px)",
          backgroundSize: "9px 9px",
          clipPath: tornClip("grid", { bottom: 26, left: 5 }),
        }}
      />

      {/* Title on a torn white strip, circled in pen, with red notes. */}
      <p
        className="absolute top-[9.5%] left-[9%] -rotate-3 text-xl font-bold"
        style={{ fontFamily: SCRIBBLE, color: COLLAGE_RED }}
      >
        my semester in stamps
      </p>
      <div
        className="absolute top-[14%] left-[5%] w-[78%] -rotate-2 bg-[#f8f7f3] px-[8%] py-2.5 shadow-[0_2px_4px_rgb(0_0_0/0.15)]"
        style={{ clipPath: tornClip("title", { left: 6, right: 6, top: 6, bottom: 6 }) }}
      >
        <h3 className="text-4xl font-black tracking-[0.12em] text-[#3a3a3a]">學期護照</h3>
      </div>
      <svg
        aria-hidden="true"
        viewBox="0 0 200 90"
        className="pointer-events-none absolute top-[11%] left-[38%] w-[58%] overflow-visible"
      >
        <path
          d="M30 52 C 20 20, 150 8, 185 30 C 205 48, 170 78, 95 80 C 40 82, 8 66, 22 40 C 30 26, 60 16, 92 14"
          fill="none"
          stroke="#1f1f1f"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
      <p
        className="absolute top-[24%] right-[7%] rotate-[-4deg] text-2xl font-bold"
        style={{ fontFamily: SCRIBBLE, color: COLLAGE_RED }}
      >
        Semester Passport
      </p>

      {/* The red circle with the city cut out in front of it. */}
      <div
        aria-hidden="true"
        className="absolute top-[34%] left-1/2 aspect-square w-[70%] -translate-x-1/2 rounded-full"
        style={{ background: COLLAGE_RED, backgroundImage: GRAIN }}
      />
      {city && (
        <img
          src={city}
          alt=""
          className="absolute top-[37%] left-1/2 w-[104%] max-w-none -translate-x-1/2"
          style={{ filter: "grayscale(0.75) contrast(1.08) drop-shadow(0 8px 6px rgb(0 0 0 / 0.28))" }}
        />
      )}

      {recent.slice(0, 3).map(({ page, stamp }, index) => (
        <Postmark
          key={page.courseId}
          stamp={stamp}
          page={page}
          courseInk={inkOf(colors[page.colorIndex] ?? colors[0])}
          week={weekOf(stamp.dateKey)}
          fresh={false}
          style={pasted[index]}
        />
      ))}

      {latest && (
        <div
          className="absolute right-[4%] bottom-[17%] w-[46%] rotate-[5deg]"
          style={{ filter: "drop-shadow(0 6px 6px rgb(0 0 0 / 0.3))" }}
        >
          <div
            className="rounded-xl bg-[#151515] px-3 py-2.5 text-white"
            style={{ clipPath: tornClip("ticket", { left: 3 }) }}
          >
            <p className="ticket-label text-[0.6rem] text-white/60">BOARDING PASS</p>
            <p className="mt-1 truncate text-base font-black">{latest.page.name}</p>
            <p className="ticket-latin mt-0.5 text-xs text-white/75">
              {latest.stamp.dateKey.replaceAll("-", ".")} · {latest.stamp.startTime}
            </p>
          </div>
        </div>
      )}

      {/* Red-pen notes with arrows to what they count. */}
      <p
        className="absolute bottom-[17%] left-[6%] rotate-[-6deg] text-3xl leading-none font-bold"
        style={{ fontFamily: SCRIBBLE, color: COLLAGE_RED }}
      >
        {passport.totalStamps} stamps!
      </p>
      <PenArrow
        className="bottom-[22%] left-[22%] w-[12%]"
        d="M10 90 C 0 60, 20 30, 60 12"
        head="M44 6 L 62 11 L 52 26"
      />
      <p
        className="absolute bottom-[9%] left-[8%] rotate-[-3deg] text-2xl leading-none font-bold"
        style={{ fontFamily: SCRIBBLE, color: COLLAGE_RED }}
      >
        {hours} hrs of class
      </p>
      <PenArrow
        className="bottom-[9.5%] left-[50%] w-[10%]"
        d="M0 70 C 30 80, 70 60, 92 20"
        head="M76 24 L 93 18 L 96 36"
      />

      <p className="absolute inset-x-0 bottom-[3%] text-center text-xs font-bold text-[#555]">
        {formatDateRange(passport.startKey, passport.endKey)} · {passport.pages.length} 門課 · 往左滑翻頁
      </p>
    </div>
  );
}

function CoursePage({
  page,
  number,
  color,
  current,
  startKey,
}: {
  page: PassportPage;
  startKey: string;
  number: number;
  color: string;
  current: boolean;
}) {
  const ink = inkOf(color);
  const layout = useMemo(() => scatter(page), [page]);
  const firstMonday = useMemo(() => mondayOf(parseDateKey(startKey)).getTime(), [startKey]);
  const weekOf = (dateKey: string) => Math.floor((parseDateKey(dateKey).getTime() - firstMonday) / (7 * 86400000)) + 1;
  // The newest stamp lands with a thud the first time its page is turned to.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (current) setSeen(true);
  }, [current]);
  const stats = [`${page.stamps.length} 次`, formatClassTime(page.minutes)];
  if (page.lateCount > 0) stats.push(`遲到 ${page.lateCount} 次`);
  if (page.officialCount > 0) stats.push(`公假 ${page.officialCount} 次`);
  if (page.focusMinutes > 0) stats.push(`專注 ${formatFocusTime(page.focusMinutes)}`);

  return (
    <div
      className="flex h-full flex-col overflow-hidden rounded-[1.75rem] text-ink"
      style={{
        background: PAPER,
        backgroundImage:
          "repeating-radial-gradient(circle at 50% 120%, transparent 0 14px, rgb(31 58 52 / 0.035) 14px 15px), linear-gradient(rgb(255 255 255 / 0.4), transparent)",
      }}
    >
      <div className="flex items-end justify-between gap-3 border-b-2 border-dashed border-ink/15 px-5 pt-5 pb-3">
        <h3 className="min-w-0 truncate text-2xl font-black">{page.name}</h3>
        <span
          className="shrink-0 pb-1 text-xs font-black text-ink/50"
          style={{ fontFamily: '"Ticket", sans-serif', fontStyle: "italic" }}
        >
          PAGE {String(number).padStart(2, "0")}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {page.stamps.length === 0 ? (
          <p className="pt-10 text-center text-sm font-bold text-ink/50">還沒有章。點名「有到」就會蓋上第一個。</p>
        ) : (
          <div
            role="list"
            aria-label={`${page.name}的章`}
            className="relative w-full overflow-hidden"
            style={{ aspectRatio: `${COLUMNS} / ${layout.height}` }}
          >
            {layout.items.map(({ stamp, style }, index) => (
              <div key={`${stamp.dateKey}|${stamp.startTime}`} role="listitem" className="contents">
                <span className="sr-only">
                  {stamp.dateKey} {stamp.startTime}
                  {stamp.status === "late" ? " 遲到" : stamp.status === "official" ? " 公假" : ""}
                </span>
                <Postmark
                  stamp={stamp}
                  page={page}
                  courseInk={ink}
                  week={weekOf(stamp.dateKey)}
                  fresh={current && !seen && index === page.stamps.length - 1}
                  style={style}
                />
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="border-t-2 border-dashed border-ink/15 px-5 py-3 text-sm font-black">{stats.join(" · ")}</p>
    </div>
  );
}

/** 學期護照, full screen: a cover, then a page per course stamped for every class attended. */
export function SemesterPassport({ passport, courseId, skyline, onClose }: SemesterPassportProps) {
  const colors = useMemo(() => accentHex(), []);
  const startPage = Math.max(0, passport.pages.findIndex((page) => page.courseId === courseId) + 1);
  const [current, setCurrent] = useState(startPage);
  const startPageRef = useRef(startPage);
  const pagerRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const count = passport.pages.length + 1;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const pager = pagerRef.current;
    if (pager) pager.scrollLeft = startPageRef.current * pager.clientWidth;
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
    // Only on open: later page turns scroll on their own.
  }, []);

  const turnTo = (index: number) => {
    const pager = pagerRef.current;
    if (!pager) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    pager.scrollTo({ left: index * pager.clientWidth, behavior: still ? "auto" : "smooth" });
  };

  const handleScroll = () => {
    const pager = pagerRef.current;
    if (!pager || pager.clientWidth === 0) return;
    setCurrent(Math.round(pager.scrollLeft / pager.clientWidth));
  };

  const buttonClass =
    "grid size-11 place-items-center rounded-full border-2 border-white/60 text-lg font-black transition-transform active:scale-95 disabled:opacity-30";
  const label = current === 0 ? "封面" : (passport.pages[current - 1]?.name ?? "");

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="學期護照"
      data-expand-target
      data-swipe-ignore
      className="fixed inset-0 z-[60] flex flex-col overscroll-none bg-[#18202c] text-white"
    >
      <InkFilter />
      <div className="flex items-center gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <h2 className="min-w-0 flex-1 text-2xl font-black">學期護照</h2>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="關閉學期護照"
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-2xl leading-none font-black"
        >
          ×
        </button>
      </div>

      <div
        ref={pagerRef}
        onScroll={handleScroll}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        <section aria-label="封面" className="w-full shrink-0 snap-center px-5">
          <Cover passport={passport} skyline={skyline} colors={colors} />
        </section>
        {passport.pages.map((page, index) => (
          <section key={page.courseId} aria-label={page.name} className="w-full shrink-0 snap-center px-5">
            <CoursePage
              page={page}
              number={index + 1}
              color={colors[page.colorIndex] ?? colors[0]}
              current={current === index + 1}
              startKey={passport.startKey}
            />
          </section>
        ))}
      </div>

      <div className="flex items-center gap-3 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => turnTo(current - 1)}
          disabled={current === 0}
          aria-label="上一頁"
          className={buttonClass}
        >
          ‹
        </button>
        <p className="min-w-0 flex-1 truncate text-center text-sm font-bold text-white/70" aria-live="polite">
          {current + 1} / {count} · {label}
        </p>
        <button
          type="button"
          onClick={() => turnTo(current + 1)}
          disabled={current >= count - 1}
          aria-label="下一頁"
          className={buttonClass}
        >
          ›
        </button>
      </div>
    </div>,
    document.body,
  );
}
