import type { PlacedWeek } from "../services/semesterMap/mapLayout";
import { MAP_WIDTH } from "../services/semesterMap/mapLayout";

const INK = "#3b342b";

/** The land changes every week, going round these five. */
const SCENES = [
  { ground: "#dfe8c4", drawings: ["tree", "flower", "tree"] },
  { ground: "#f3e3bd", drawings: ["house", "tree", "house"] },
  { ground: "#c9e2e4", drawings: ["boat", "wave", "boat"] },
  { ground: "#cfdcc0", drawings: ["pine", "pine", "tent"] },
  { ground: "#e9d9d0", drawings: ["hill", "flower", "hill"] },
] as const;

type Drawing = (typeof SCENES)[number]["drawings"][number];

/** One printed picture, standing on (0, 0) and about 30 units tall. */
function Picture({ kind }: { kind: Drawing }) {
  switch (kind) {
    case "tree":
      return (
        <>
          <path d="M0 0V-12" />
          <circle cx="0" cy="-19" r="9.5" fill="#9cbf7a" />
          <path d="M-4 -20q2 3 5 2" />
        </>
      );
    case "pine":
      return (
        <>
          <path d="M0 0V-6" />
          <path d="M0 -31L-8 -17H-4L-11 -6H11L4 -17H8Z" fill="#6f9a74" />
        </>
      );
    case "flower":
      return (
        <>
          <path d="M-7 0q0 -6 1 -9M6 0q0 -8 -1 -13" />
          <circle cx="-6" cy="-12" r="3.6" fill="#ef9a86" />
          <circle cx="5" cy="-16" r="4.2" fill="#f4c95d" />
        </>
      );
    case "house":
      return (
        <>
          <path d="M-10 0V-14H10V0Z" fill="#fffaf0" />
          <path d="M-14 -13L0 -26L14 -13Z" fill="#dc7b5d" />
          <path d="M-3 0V-8H3V0" fill={INK} />
        </>
      );
    case "boat":
      return (
        <>
          <path d="M-13 -7H13L8 0H-8Z" fill="#dc7b5d" />
          <path d="M0 -7V-28L11 -11H0" fill="#fffaf0" />
        </>
      );
    case "wave":
      return <path d="M-16 -4q4 -6 8 0t8 0t8 0t8 0M-8 -13q4 -6 8 0t8 0" fill="none" />;
    case "tent":
      return (
        <>
          <path d="M-14 0L0 -22L14 0Z" fill="#f4c95d" />
          <path d="M-4 0L0 -11L4 0Z" fill={INK} />
        </>
      );
    case "hill":
      return (
        <>
          <path d="M-18 0L-3 -26L12 0Z" fill="#b9a99a" />
          <path d="M-8 -17L-3 -26L2 -17L-2 -14L-4 -17Z" fill="#fffaf0" />
          <path d="M4 0L12 -14L21 0Z" fill="#c9bbad" />
        </>
      );
  }
}

function Placed({ kind, x, y, scale = 1 }: { kind: Drawing; x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <Picture kind={kind} />
    </g>
  );
}

const waves = "q15 -9 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0";

/** A week's strip of land with a wavy top edge, over the end of the one before it. */
export function WeekLand({ week }: { week: PlacedWeek }) {
  const scene = SCENES[(week.number - 1) % SCENES.length];
  const { top, height, empty, labelSide } = week;
  return (
    <g stroke={INK} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={`M0 ${top}${waves}V${top + height + 14}H0Z`} fill={scene.ground} stroke="none" />
      <path d={`M0 ${top}${waves}`} fill="none" stroke={INK} strokeOpacity="0.25" />
      {empty ? (
        // An empty week's sign is wide, so just the one drawing, on the other side of the middle.
        <Placed kind={scene.drawings[0]} x={MAP_WIDTH / 2 + (labelSide === "right" ? -42 : 42)} y={top + 46} scale={0.85} />
      ) : (
        <>
          <Placed kind={scene.drawings[0]} x={MAP_WIDTH / 2 - 42} y={top + 40} scale={0.85} />
          <Placed kind={scene.drawings[2]} x={MAP_WIDTH / 2 + 46} y={top + 38} scale={0.75} />
        </>
      )}
      {week.gaps.map((gap, index) => (
        <Placed key={index} kind={scene.drawings[(index + 1) % 3]} x={gap.x} y={gap.y} scale={0.9} />
      ))}
    </g>
  );
}

/** The bare land the finish stands on, down to the bottom edge. */
export function FinishLand({ top, bottom }: { top: number; bottom: number }) {
  return (
    <>
      <path d={`M0 ${top}${waves}V${bottom}H0Z`} fill="#f3e3bd" />
      <path d={`M0 ${top}${waves}`} fill="none" stroke={INK} strokeOpacity="0.25" strokeWidth="1.6" />
    </>
  );
}

/** The finish: a checkered flag on a pole. */
export function FinishFlag({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="0" cy="0" rx="34" ry="12" fill="#fffaf0" />
      <path d="M0 0V-62" strokeWidth="3.5" />
      <path d="M0 -62H42V-34H0Z" fill="#fffaf0" />
      <path d="M0 -62H10.5V-55H0ZM21 -62H31.5V-55H21ZM10.5 -55H21V-48H10.5ZM31.5 -55H42V-48H31.5ZM0 -48H10.5V-41H0ZM21 -48H31.5V-41H21ZM10.5 -41H21V-34H10.5ZM31.5 -41H42V-34H31.5Z" fill={INK} stroke="none" />
    </g>
  );
}

/** A turned wooden pawn standing on (0, 0). */
export function Pawn() {
  return (
    <g stroke="#5b2f1c" strokeWidth="1.8" strokeLinejoin="round">
      <ellipse cx="0" cy="1" rx="14" ry="4.5" fill="#000" fillOpacity="0.22" stroke="none" />
      <path d="M-11 0Q-11 -6 -6 -9Q-3 -16 -4 -25H4Q3 -16 6 -9Q11 -6 11 0Q0 5 -11 0Z" fill="#d9532c" />
      <circle cx="0" cy="-31" r="9" fill="#d9532c" />
      <path d="M-4.5 -34q1.5 -3 4 -3.5" fill="none" stroke="#ffd9c4" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );
}
