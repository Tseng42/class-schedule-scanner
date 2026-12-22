import { formatCountdown, isClassSoon } from "../services/scheduling/nextClass";
import { CountdownRing } from "./CountdownRing";
import { RollingNumber } from "./RollingNumber";

interface NextClassRingProps {
  /** When the wait began: the end of today's previous class, or midnight before the first one. */
  waitFrom: Date;
  startAt: Date;
  now: Date;
  /** The card it sits on: the dark departure board, or the plain pink card. */
  on: "board" | "card";
}

/** The wait for today's next class, shrinking to nothing as it starts, with the time left in the middle. */
export function NextClassRing({ waitFrom, startAt, now, on }: NextClassRingProps) {
  const total = startAt.getTime() - waitFrom.getTime();
  const msLeft = Math.max(0, startAt.getTime() - now.getTime());
  const left = total > 0 ? Math.min(1, msLeft / total) : 0;
  const soon = isClassSoon(startAt, now);
  const minutes = Math.ceil(msLeft / 60000);
  const stroke = on === "board" ? (soon ? "stroke-[#ffb020]" : "stroke-white") : soon ? "stroke-[#a0001a]" : "stroke-ink";

  return (
    <CountdownRing
      fraction={left}
      trackClass={on === "board" ? "stroke-white/15" : "stroke-ink/15"}
      strokeClass={stroke}
      // Clear of the 出席連勝 flame on the card's corner.
      className="mt-2"
    >
      {msLeft >= 60 * 60000 ? (
        // m:ss would read as h:mm here, so an hour or more is spelled out.
        <span className="text-center text-xs leading-tight font-black tabular-nums">
          {Math.floor(minutes / 60)} 小時
          <br />
          {String(minutes % 60).padStart(2, "0")} 分
        </span>
      ) : (
        <RollingNumber value={formatCountdown(msLeft)} direction="down" className="text-base font-black tabular-nums" />
      )}
    </CountdownRing>
  );
}
