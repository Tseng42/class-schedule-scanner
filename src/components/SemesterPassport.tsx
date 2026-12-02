import { useEffect, useMemo, useRef, useState } from "react";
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

interface SemesterPassportProps {
  passport: Passport;
  /** Open at this course's page instead of the cover. */
  courseId?: string;
  onClose: () => void;
}

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const PAPER = "#f5efe0";
const COVER = "#1f3a34";
const GOLD = "#d9bb6a";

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

/** One entry stamp: its shape, tilt and ink chosen from the date, with 遲 or 公 when it wasn't a plain 有到. */
function Stamp({ stamp, page, ink, fresh }: { stamp: PassportStamp; page: PassportPage; ink: string; fresh: boolean }) {
  const key = `${page.courseId}|${stamp.dateKey}|${stamp.startTime}`;
  const shape = Math.floor(hash(key, 1) * 4);
  const tilt = (hash(key, 2) - 0.5) * (stamp.status === "late" ? 34 : 22);
  const shiftX = (hash(key, 3) - 0.5) * 10;
  const shiftY = (hash(key, 4) - 0.5) * 10;
  const date = parseDateKey(stamp.dateKey);
  const day = `${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
  const mark = stamp.status === "late" ? "遲" : stamp.status === "official" ? "公" : null;
  const text = { fill: ink, fontFamily: '"Ticket", system-ui, sans-serif', fontStyle: "italic" } as const;

  return (
    <div
      className={`passport-stamp ${fresh ? "passport-stamp-fresh" : ""}`}
      style={{
        transform: `translate(${shiftX}px, ${shiftY}px) rotate(${tilt}deg)`,
        opacity: 0.8 + hash(key, 5) * 0.15,
      }}
    >
      <svg viewBox="0 0 100 100" className="size-full overflow-visible">
        <g filter="url(#passport-ink)">
          {shape === 0 && (
            <>
              <circle cx="50" cy="50" r="45" fill="none" stroke={ink} strokeWidth="4" />
              <circle cx="50" cy="50" r="38" fill="none" stroke={ink} strokeWidth="1.6" />
            </>
          )}
          {shape === 1 && (
            <>
              <rect x="6" y="16" width="88" height="68" rx="8" fill="none" stroke={ink} strokeWidth="4" />
              <line x1="12" y1="36" x2="88" y2="36" stroke={ink} strokeWidth="1.6" />
            </>
          )}
          {shape === 2 && (
            <polygon points="50,4 92,27 92,73 50,96 8,73 8,27" fill="none" stroke={ink} strokeWidth="4" />
          )}
          {shape === 3 && (
            <>
              <ellipse cx="50" cy="50" rx="47" ry="34" fill="none" stroke={ink} strokeWidth="4" />
              <ellipse
                cx="50"
                cy="50"
                rx="41"
                ry="28"
                fill="none"
                stroke={ink}
                strokeWidth="1.4"
                strokeDasharray="3 3"
              />
            </>
          )}
          <text x="50" y={shape === 1 ? 31 : 33} textAnchor="middle" fontSize="10" fontWeight="800" style={text}>
            ENTRY ▸
          </text>
          <text x="50" y="57" textAnchor="middle" fontSize="20" fontWeight="800" style={text}>
            {day}
          </text>
          <text x="50" y="70" textAnchor="middle" fontSize="8.5" fontWeight="500" style={text}>
            {WEEKDAYS[date.getDay()]} {stamp.startTime}
          </text>
          <text
            x="50"
            y={shape === 1 ? 79 : 81}
            textAnchor="middle"
            fontSize="9"
            fontWeight="800"
            style={{ ...text, fontStyle: "normal" }}
          >
            {shortName(page.name)}
          </text>
          {mark && (
            <>
              <circle cx="86" cy="14" r="11" fill="none" stroke={ink} strokeWidth="2.5" />
              <text x="86" y="18.5" textAnchor="middle" fontSize="12" fontWeight="900" style={{ fill: ink }}>
                {mark}
              </text>
            </>
          )}
        </g>
      </svg>
    </div>
  );
}

function Cover({ passport }: { passport: Passport }) {
  return (
    <div
      className="flex h-full flex-col items-center justify-center rounded-[1.75rem] px-6 text-center"
      style={{ background: COVER, color: GOLD, boxShadow: "inset 0 0 0 2px rgb(217 187 106 / 0.35)" }}
    >
      <svg viewBox="0 0 80 80" className="size-24" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="none" stroke={GOLD} strokeWidth="2.5" />
        <circle cx="40" cy="40" r="30" fill="none" stroke={GOLD} strokeWidth="1" strokeDasharray="2 3" />
        <path d="M22 34 L40 26 L58 34 L40 42 Z" fill="none" stroke={GOLD} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M29 38 V48 C29 52 51 52 51 48 V38" fill="none" stroke={GOLD} strokeWidth="2.5" />
        <path d="M58 34 V46" stroke={GOLD} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <h3 className="mt-6 text-4xl font-black tracking-[0.2em]">學期護照</h3>
      <p className="mt-2 text-sm tracking-[0.3em]" style={{ fontFamily: '"Ticket", sans-serif', fontStyle: "italic" }}>
        SEMESTER PASSPORT
      </p>
      <div className="my-6 h-px w-24" style={{ background: GOLD, opacity: 0.5 }} />
      <p className="text-sm font-bold opacity-80">{formatDateRange(passport.startKey, passport.endKey)}</p>
      <p className="mt-3 text-lg font-black">
        {passport.totalStamps} 個章 · {formatClassTime(passport.totalMinutes)}
      </p>
      <p className="mt-1 text-sm font-bold opacity-80">{passport.pages.length} 門課,一門一頁</p>
      <p className="mt-10 text-xs font-bold opacity-60">往左滑翻頁</p>
    </div>
  );
}

function CoursePage({
  page,
  number,
  color,
  current,
}: {
  page: PassportPage;
  number: number;
  color: string;
  current: boolean;
}) {
  const ink = inkOf(color);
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
          <ul className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4" aria-label={`${page.name}的章`}>
            {page.stamps.map((stamp, index) => (
              <li key={`${stamp.dateKey}|${stamp.startTime}`} className="aspect-square">
                <Stamp
                  stamp={stamp}
                  page={page}
                  ink={ink}
                  fresh={current && !seen && index === page.stamps.length - 1}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="border-t-2 border-dashed border-ink/15 px-5 py-3 text-sm font-black">{stats.join(" · ")}</p>
    </div>
  );
}

/** 學期護照, full screen: a cover, then a page per course stamped for every class attended. */
export function SemesterPassport({ passport, courseId, onClose }: SemesterPassportProps) {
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
          <Cover passport={passport} />
        </section>
        {passport.pages.map((page, index) => (
          <section key={page.courseId} aria-label={page.name} className="w-full shrink-0 snap-center px-5">
            <CoursePage
              page={page}
              number={index + 1}
              color={colors[page.colorIndex] ?? colors[0]}
              current={current === index + 1}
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
