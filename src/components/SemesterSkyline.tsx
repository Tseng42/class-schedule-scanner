import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DAY_OF_WEEK_LABELS } from "../schema/course";
import { formatDateRange } from "../lib/formatDate";
import { ATTENDANCE_LABELS } from "../services/scheduling/attendance";
import { dayOfWeekOf, parseDateKey } from "../services/scheduling/dateKey";
import type { Skyline, SkylineLot } from "../services/skyline/skylineData";
import { shareSkylineCard } from "../services/skyline/skylineCard";
import { skyLook, type SkyLook } from "../services/sky/sky";
import { MOON_MIN_LIT, MOON_SIZE, STARS } from "../services/sky/stars";
import { Moon } from "./HomeSky";
import { SkylineView } from "./SkylineView";

interface SemesterSkylineProps {
  skyline: Skyline;
  onClose: () => void;
}

function dayLabel(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return `${date.getMonth() + 1}/${date.getDate()} ${DAY_OF_WEEK_LABELS[dayOfWeekOf(dateKey)]}`;
}

/** What a tapped lot was: the classes that day and how each went. */
function LotDetails({ lot }: { lot: SkylineLot }) {
  if (lot.future) return <p className="text-sm font-bold text-white/70">還沒到,這塊地還空著</p>;
  if (lot.classes.length === 0) return <p className="text-sm font-bold text-white/70">這天沒有課</p>;
  return (
    <ul className="flex flex-col gap-1">
      {lot.classes.map((item, index) => (
        <li key={index} className="flex items-baseline gap-2 text-sm font-bold">
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          <span className="shrink-0 text-white/70">
            {item.periods} 節 · {item.status ? ATTENDANCE_LABELS[item.status] : "還沒點名"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function rgbCss([r, g, b]: [number, number, number]): string {
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
}

/** The sky behind the city, the same colors as the home sky at this moment, with stars and the moon at night. */
function CitySky({ look }: { look: SkyLook }) {
  const { moon } = look;
  const moonShows = !look.sun.isDay && moon.isUp && moon.lit >= MOON_MIN_LIT;
  const across = 56 + moon.progress * 34;
  const top = 120 - Math.sin(moon.progress * Math.PI) * 50;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10"
      style={{ background: `linear-gradient(${rgbCss(look.palette.top)}, ${rgbCss(look.palette.horizon)})` }}
    >
      {look.stars > 0 &&
        STARS.filter(
          ([x, y]) => !moonShows || Math.hypot(((x - across) / 100) * window.innerWidth, y + 40 - top) > MOON_SIZE / 2,
        ).map(([x, y, size]) => (
          <span
            key={`${x}-${y}`}
            className="absolute rounded-full bg-white"
            style={{ left: `${x}%`, top: y + 40, width: size, height: size, opacity: look.stars * 0.8 }}
          />
        ))}
      {moonShows && <Moon lit={moon.lit} waxing={moon.waxing} left={`${across}%`} top={top} />}
    </div>
  );
}

/** 學期天際線, full screen: the semester as a white model city under the real sky, one floor per class period attended. */
export function SemesterSkyline({ skyline, onClose }: SemesterSkylineProps) {
  const [picked, setPicked] = useState<SkylineLot | null>(null);
  const [turn, setTurn] = useState(0);
  const [flat, setFlat] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The sky as it is when the city opens; it doesn't change while it's open.
  const [look] = useState(() => skyLook(new Date()));
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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

  const handleShare = async () => {
    setSharing(true);
    setError(null);
    try {
      await shareSkylineCard(skyline);
    } catch {
      setError("圖片產生失敗,再試一次");
    } finally {
      setSharing(false);
    }
  };

  const tallest = skyline.lots.reduce<SkylineLot | null>(
    (best, lot) => (lot.floors.length > (best?.floors.length ?? 0) ? lot : best),
    null,
  );
  const buttonClass =
    "rounded-full border-2 border-white/60 px-4 py-2.5 text-sm font-black transition-transform active:scale-95 disabled:opacity-50";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="我的學期城市"
      data-expand-target
      data-swipe-ignore
      className="isolate fixed inset-0 z-[60] flex flex-col overscroll-none text-white"
    >
      <CitySky look={look} />
      <div className="flex items-start gap-3 bg-gradient-to-b from-black/35 to-transparent px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-6 [text-shadow:0_1px_3px_rgb(0_0_0/0.35)]">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-black">我的學期城市</h2>
          <p className="mt-1 text-sm font-bold text-white/70">
            {formatDateRange(skyline.startKey, skyline.endKey)} · {skyline.weeks} 週 · {skyline.totalFloors} 層樓
          </p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="關閉學期城市"
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-2xl leading-none font-black"
        >
          ×
        </button>
      </div>

      <p className="sr-only">
        一節課一層樓,共 {skyline.totalFloors} 層。
        {tallest ? `最高的是 ${dayLabel(tallest.dateKey)},${tallest.floors.length} 層。` : "還沒有蓋任何樓。"}
      </p>

      <div className="relative min-h-0 flex-1">
        <SkylineView
          skyline={skyline}
          interactive
          onPick={setPicked}
          turn={turn}
          onFlat={() => setFlat(true)}
          light={look.sun}
        />
        {skyline.totalFloors === 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-6 text-center text-sm font-bold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]">
            點名「有到」的課會在這裡蓋成樓
          </p>
        )}
      </div>

      <div className="bg-gradient-to-t from-black/55 via-black/40 to-transparent px-5 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="min-h-[5.5rem] rounded-2xl bg-black/30 p-3 backdrop-blur-sm" aria-live="polite">
          {picked ? (
            <>
              <p className="mb-1 text-xs font-black text-white/70">{dayLabel(picked.dateKey)}</p>
              <LotDetails lot={picked} />
            </>
          ) : (
            <p className="text-sm font-bold text-white/70">
              一節課一層樓,顏色跟課表一樣。{flat ? "點下面的按鈕分享。" : "左右拖可以轉,點一棟樓看那天上了什麼。"}
            </p>
          )}
        </div>
        {error && <p className="card-error mt-2 text-sm font-bold">{error}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!flat && (
            <>
              <button
                type="button"
                onClick={() => setTurn((value) => value - 1)}
                aria-label="向左轉"
                className={buttonClass}
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => setTurn((value) => value + 1)}
                aria-label="向右轉"
                className={buttonClass}
              >
                ›
              </button>
            </>
          )}
          <button
            type="button"
            disabled={sharing}
            onClick={() => void handleShare()}
            className="ml-auto rounded-full bg-white px-5 py-2.5 text-sm font-black text-ink transition-transform active:scale-95 disabled:opacity-50"
          >
            {sharing ? "產生中…" : "存成圖片"}
          </button>
        </div>
        <p className="mt-2 text-xs font-bold text-white/50">圖片只有城市和總樓層,沒有日期、課名和出缺席。</p>
      </div>
    </div>,
    document.body,
  );
}
