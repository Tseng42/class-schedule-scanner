import { formatCountdown } from "../services/scheduling/nextClass";
import { CountdownRing } from "./CountdownRing";
import { RollingNumber } from "./RollingNumber";

interface ClassProgressRingProps {
  startAt: Date;
  endAt: Date;
  now: Date;
}

/** How far through the class we are, with an m:ss countdown to the end in the middle. */
export function ClassProgressRing({ startAt, endAt, now }: ClassProgressRingProps) {
  const total = endAt.getTime() - startAt.getTime();
  const msLeft = Math.max(0, endAt.getTime() - now.getTime());
  const progress = total > 0 ? Math.min(1, Math.max(0, 1 - msLeft / total)) : 1;
  // A class of 100 minutes or more reads 1xx:ss, a digit wider than the ring's middle fits at the larger size.
  const long = msLeft >= 100 * 60000;

  return (
    <CountdownRing fraction={progress} trackClass="stroke-ink/15" strokeClass="stroke-ink">
      <RollingNumber
        value={formatCountdown(msLeft)}
        direction="down"
        className={`${long ? "text-sm" : "text-base"} font-black tabular-nums`}
      />
    </CountdownRing>
  );
}
