import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { metalOf, type BadgeDef } from "../services/achievements/achievements";
import { BADGE_ART } from "../services/achievements/badgeArt";
import { RESTING_LIGHT, createMedalMap, drawMedal, type Light } from "../services/achievements/medal";

interface BadgeArtProps {
  badge: BadgeDef;
  className?: string;
}

/** A badge's picture in one flat color, for badges not earned yet and devices that can't draw the medal. */
export function BadgeArt({ badge, className }: BadgeArtProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {BADGE_ART[badge.id]
        .filter(({ height = 1 }) => height === 1)
        .map(({ d, stroke }) =>
          stroke ? (
            <path
              key={d}
              d={d}
              fill="none"
              stroke="currentColor"
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <path key={d} d={d} fill="currentColor" />
          ),
        )}
    </svg>
  );
}

interface MedalProps {
  badge: BadgeDef;
  level: number;
  /** Width in CSS px the medal is drawn for. */
  size: number;
  className?: string;
  /** Set to a function that relights the medal, for following a finger. */
  relightRef?: RefObject<((light: Light) => void) | null>;
}

export function Medal({ badge, level, size, className = "", relightRef }: MedalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [plain, setPlain] = useState(false);
  const metal = metalOf(badge, level);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const map = createMedalMap(badge.id, metal, Math.round(size * Math.min(window.devicePixelRatio || 1, 2)));
    if (!map || !drawMedal(canvas, map, RESTING_LIGHT)) {
      setPlain(true);
      return;
    }
    if (!relightRef) return;
    relightRef.current = (light) => drawMedal(canvas, map, light);
    return () => {
      relightRef.current = null;
    };
  }, [badge.id, metal, size, relightRef]);

  if (plain) {
    return (
      <span className={`medal-plain-${metal} grid place-items-center rounded-full ${className}`}>
        <BadgeArt badge={badge} className="w-1/2" />
      </span>
    );
  }
  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}

/** Px behind the face; close enough together that the edge looks solid side on. */
const EDGE_DEPTHS = Array.from({ length: 12 }, (_, index) => index - 12);

/** A medal with a thick edge, to go inside a tilting .badge-medal. */
export function MedalDisc(props: Omit<MedalProps, "className">) {
  return (
    <>
      {EDGE_DEPTHS.map((depth) => (
        <span
          key={depth}
          className={`badge-medal-edge medal-edge-${metalOf(props.badge, props.level)}`}
          style={{ "--depth": `${depth}px` } as CSSProperties}
        />
      ))}
      <span className={`badge-medal-back medal-back-${metalOf(props.badge, props.level)}`} />
      <Medal {...props} className="relative size-full" />
    </>
  );
}
