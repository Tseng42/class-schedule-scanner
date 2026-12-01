import type { PlantStage } from "../services/focus/garden";

/** Same order as the timetable's BLOCK_COLORS. */
const PETALS = ["fill-lime", "fill-pink", "fill-sky", "fill-mint"];
const NEUTRAL = "fill-[#e9e4d6]";
const LEAF = "#2f9e5b";
const LEAF_LIGHT = "#49b974";

interface FocusPlantProps {
  stage: PlantStage;
  colorIndex: number | null;
  className?: string;
}

function Leaf({ x, y, angle, size }: { x: number; y: number; angle: number; size: number }) {
  return (
    <path
      d="M0 0C4 -9 14 -11 22 -4C16 5 6 6 0 0Z"
      fill={angle > -90 ? LEAF_LIGHT : LEAF}
      transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}
    />
  );
}

/** One plant, drawn from simple shapes. The flower or fruit takes the course's color. */
export function FocusPlant({ stage, colorIndex, className = "" }: FocusPlantProps) {
  const petal = colorIndex === null ? NEUTRAL : PETALS[colorIndex];
  const outline = { stroke: "#0b0b0f", strokeWidth: 1.5 };
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <ellipse cx="50" cy="91" rx="30" ry="6" fill="#9a6a48" />
      {/* Keyed by stage so each new stage grows in once, then stays still. */}
      <g key={stage} className="plant-grow">
        {stage === 0 && <ellipse cx="50" cy="85" rx="5" ry="7" fill="#e2b98a" transform="rotate(20 50 85)" />}
        {stage === 1 && (
          <>
            <path d="M50 89V70" stroke={LEAF} strokeWidth="3.5" strokeLinecap="round" />
            <Leaf x={50} y={71} angle={-25} size={0.9} />
            <Leaf x={50} y={71} angle={-155} size={0.9} />
          </>
        )}
        {stage === 2 && (
          <>
            <path d="M50 89C48 74 52 62 50 46" stroke={LEAF} strokeWidth="4" strokeLinecap="round" fill="none" />
            <Leaf x={50} y={74} angle={-20} size={1.1} />
            <Leaf x={49} y={65} angle={-160} size={1.1} />
            <Leaf x={51} y={56} angle={-25} size={1} />
            <Leaf x={50} y={47} angle={-140} size={0.9} />
            <Leaf x={50} y={47} angle={-60} size={0.9} />
          </>
        )}
        {stage === 3 && (
          <>
            <path d="M50 89C48 74 52 62 50 38" stroke={LEAF} strokeWidth="4" strokeLinecap="round" fill="none" />
            <Leaf x={50} y={76} angle={-20} size={1.2} />
            <Leaf x={49} y={66} angle={-160} size={1.2} />
            {[0, 72, 144, 216, 288].map((angle) => (
              <ellipse
                key={angle}
                cx="50"
                cy="18"
                rx="9"
                ry="13"
                className={petal}
                {...outline}
                transform={`rotate(${angle} 50 32)`}
              />
            ))}
            <circle cx="50" cy="32" r="7" fill="#ffd45c" {...outline} />
          </>
        )}
        {stage === 4 && (
          <>
            <path d="M44 90C47 76 46 66 45 56H55C54 66 53 76 56 90Z" fill="#8a5a3c" />
            <circle cx="32" cy="46" r="19" fill={LEAF} />
            <circle cx="68" cy="46" r="19" fill={LEAF} />
            <circle cx="50" cy="29" r="23" fill={LEAF_LIGHT} />
            {[
              [50, 20],
              [35, 33],
              [65, 34],
              [27, 51],
              [50, 46],
              [72, 52],
            ].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="5.5" className={petal} {...outline} />
            ))}
          </>
        )}
      </g>
    </svg>
  );
}
