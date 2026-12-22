import type { ReactNode } from "react";

const SIZE = 76;
const STROKE = 8;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface CountdownRingProps {
  /** How much of the ring is drawn, 0–1, clockwise from the top. */
  fraction: number;
  trackClass: string;
  strokeClass: string;
  className?: string;
  children: ReactNode;
}

/** The ring on the home class cards, moving smoothly from second to second. Decorative: say the time in text too. */
export function CountdownRing({ fraction, trackClass, strokeClass, className = "", children }: CountdownRingProps) {
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: SIZE, height: SIZE }} aria-hidden="true">
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={STROKE} className={trackClass} />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          className={`${strokeClass} motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000 motion-safe:ease-linear`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">{children}</div>
    </div>
  );
}
