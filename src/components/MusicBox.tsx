import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DAY_OF_WEEK_LABELS } from "../schema/course";
import { accentHex } from "../lib/theme";
import { DEGREES, SWEEP_SECONDS, playScore, type MusicBoxPlayback, type MusicScore } from "../services/musicBox/musicBox";

/** Seconds the last note is left to ring after the line reaches Sunday. */
const TAIL_SECONDS = 1.8;
/** The sweep runs between these % of the drum's width, so the pins at either end aren't cut off. */
const EDGE = 5;
const across = (at: number) => `${EDGE + at * (100 - 2 * EDGE)}%`;

/**
 * 課表音樂盒, full screen: the week's classes as pins on a music-box drum, in course colors and placed
 * by day (across) and time (up for earlier). ▶ sweeps a line across and each pin rings as it's passed.
 */
export function MusicBox({ score, onClose }: { score: MusicScore; onClose: () => void }) {
  const [colors] = useState(accentHex);
  /** How far the line has gone, 0–1; null when stopped. */
  const [progress, setProgress] = useState<number | null>(null);
  const playback = useRef<MusicBoxPlayback | null>(null);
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
      void playback.current?.context.close();
      playback.current = null;
    };
  }, []);

  // Follows the audio clock, so the line and the sound stay together.
  const playing = progress !== null;
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const current = playback.current;
      if (!current) return;
      const elapsed = current.context.currentTime - current.startsAt;
      if (elapsed > SWEEP_SECONDS + TAIL_SECONDS) {
        void current.context.close();
        playback.current = null;
        setProgress(null);
        return;
      }
      setProgress(Math.min(1, Math.max(0, elapsed / SWEEP_SECONDS)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const handlePlay = () => {
    if (playback.current) {
      void playback.current.context.close();
      playback.current = null;
      setProgress(null);
      return;
    }
    playback.current = playScore(score);
    setProgress(0);
  };

  const struck = progress === null ? [] : score.notes.filter((note) => note.at <= progress);
  const last = struck[struck.length - 1];
  const { days, notes } = score;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="課表音樂盒"
      data-expand-target
      data-swipe-ignore
      className="music-box isolate fixed inset-0 z-[60] flex flex-col overscroll-none text-white"
    >
      <div className="flex items-start gap-3 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-black">課表音樂盒</h2>
          <p className="mt-1 text-sm font-bold text-white/70">這週的課表,變成一段旋律</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="關閉課表音樂盒"
          className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-2xl leading-none font-black"
        >
          ×
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-4">
        <div className="flex px-[5%] text-center text-xs font-black text-white/60">
          {days.map((day) => (
            <span key={day} className="flex-1">
              {DAY_OF_WEEK_LABELS[day]}
            </span>
          ))}
        </div>
        <div aria-hidden="true" className="music-drum relative mt-2 min-h-0 flex-1 overflow-hidden rounded-3xl">
          {/* The comb: one faint line per pitch. */}
          {Array.from({ length: DEGREES }, (_, degree) => (
            <span
              key={degree}
              className="absolute inset-x-0 h-px bg-white/[0.07]"
              style={{ top: `${8 + (1 - degree / (DEGREES - 1)) * 84}%` }}
            />
          ))}
          {days.slice(1).map((day, index) => (
            <span
              key={day}
              className="absolute inset-y-0 w-px bg-white/10"
              style={{ left: across((index + 1) / days.length) }}
            />
          ))}
          {notes.map((note) => {
            const rung = progress !== null && note.at <= progress;
            const color = colors[note.colorIndex] ?? colors[0];
            return (
              <span
                key={rung ? `${note.key}-rung` : note.key}
                className={`music-pin absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full ${rung ? "music-pin-rung" : ""}`}
                style={{
                  left: across(note.at),
                  top: `${8 + (1 - note.degree / (DEGREES - 1)) * 84}%`,
                  background: color,
                  color,
                  opacity: progress === null || rung ? 1 : 0.55,
                }}
              />
            );
          })}
          {progress !== null && progress < 1 && (
            <span className="music-playhead absolute inset-y-0 w-0.5 bg-white/80" style={{ left: across(progress) }} />
          )}
        </div>
      </div>

      <div className="flex flex-col items-center gap-3 px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="h-5 text-sm font-bold text-white/80">
          {last ? `${last.name} · ${DAY_OF_WEEK_LABELS[last.day]} ${last.startTime}` : notes.length === 0 ? "還沒有課,沒有旋律可以播" : `${notes.length} 堂課,${notes.length} 個音`}
        </p>
        <button
          type="button"
          onClick={handlePlay}
          disabled={notes.length === 0}
          aria-label={playing ? "停止" : "播放"}
          className="grid size-16 place-items-center rounded-full bg-lime text-2xl font-black text-ink transition-transform active:scale-95 disabled:opacity-40"
        >
          {playing ? "■" : "▶"}
        </button>
        <p className="text-xs font-bold text-white/50">早上的課音比較高,晚上的比較低</p>
      </div>
    </div>,
    document.body,
  );
}
