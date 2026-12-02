import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DAY_OF_WEEK_LABELS } from "../schema/course";
import { formatDateRange } from "../lib/formatDate";
import { ATTENDANCE_LABELS } from "../services/scheduling/attendance";
import { dayOfWeekOf, parseDateKey } from "../services/scheduling/dateKey";
import type { Skyline, SkylineLot } from "../services/skyline/skylineData";
import { NIGHT_BOTTOM, NIGHT_TOP, shareSkylineCard } from "../services/skyline/skylineCard";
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

/** 學期天際線, full screen: the semester as a city at night, one floor per class period attended. */
export function SemesterSkyline({ skyline, onClose }: SemesterSkylineProps) {
  const [picked, setPicked] = useState<SkylineLot | null>(null);
  const [turn, setTurn] = useState(0);
  const [flat, setFlat] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      className="fixed inset-0 z-[60] flex flex-col overscroll-none text-white"
      style={{ background: `linear-gradient(${NIGHT_TOP}, ${NIGHT_BOTTOM})` }}
    >
      <div className="flex items-start gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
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
        />
        {skyline.totalFloors === 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-6 text-center text-sm font-bold text-white/80">
            點名「有到」的課會在這裡蓋成樓
          </p>
        )}
      </div>

      <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="min-h-[5.5rem] rounded-2xl bg-white/10 p-3" aria-live="polite">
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
              <button type="button" onClick={() => setTurn((value) => value - 1)} aria-label="向左轉" className={buttonClass}>
                ‹
              </button>
              <button type="button" onClick={() => setTurn((value) => value + 1)} aria-label="向右轉" className={buttonClass}>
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
