import type { MapSpace, SemesterMap } from "./semesterMap";

/** The board is this wide in its own units, and as tall as the semester is long. */
export const MAP_WIDTH = 360;
export const SPACE_RADIUS = 18;
export const EXAM_RADIUS = 25;
const PER_ROW = 5;
const ROW_HEIGHT = 98;
const WEEK_HEAD = 54;
const EMPTY_WEEK = 64;
const START_HEIGHT = 96;
const FINISH_HEIGHT = 150;

export interface Point {
  x: number;
  y: number;
}

export interface PlacedWeek {
  number: number;
  top: number;
  height: number;
  /** The week's sign goes on the side the road doesn't come in by. */
  labelSide: "left" | "right";
  empty: boolean;
  holiday: string | null;
  /** Gaps between rows with room for a drawing. */
  gaps: Point[];
}

export interface MapLayout {
  height: number;
  start: Point;
  finish: Point;
  weeks: PlacedWeek[];
  places: (Point & { space: MapSpace })[];
  road: string;
}

/** A smooth line through the points (Catmull-Rom as cubic Béziers). */
function smooth(points: Point[]): string {
  const n = (value: number) => value.toFixed(1);
  let d = `M${n(points[0].x)} ${n(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const before = points[i - 1] ?? points[i];
    const from = points[i];
    const to = points[i + 1];
    const after = points[i + 2] ?? to;
    d += `C${n(from.x + (to.x - before.x) / 6)} ${n(from.y + (to.y - before.y) / 6)} ${n(to.x - (after.x - from.x) / 6)} ${n(to.y - (after.y - from.y) / 6)} ${n(to.x)} ${n(to.y)}`;
  }
  return d;
}

/** Lays the track out top to bottom, winding left and right, every week starting on a row of its own. */
export function layoutMap(map: SemesterMap): MapLayout {
  const start = { x: 60, y: 54 };
  const places: MapLayout["places"] = [];
  const weeks: PlacedWeek[] = [];
  let y = START_HEIGHT;
  let toRight = true;
  for (const week of map.weeks) {
    const labelSide = toRight ? "right" : "left";
    const count = week.spaces.length;
    if (count === 0) {
      weeks.push({ number: week.number, top: y, height: EMPTY_WEEK, labelSide, empty: true, holiday: week.holiday, gaps: [] });
      y += EMPTY_WEEK;
      continue;
    }
    const rows = Math.ceil(count / PER_ROW);
    const gaps: Point[] = [];
    let taken = 0;
    for (let row = 0; row < rows; row++) {
      const size = Math.ceil((count - taken) / (rows - row));
      const inset = size >= 4 ? 44 : size === 3 ? 66 : 100;
      const rowY = y + WEEK_HEAD + row * ROW_HEIGHT + 30;
      const rowSpaces = week.spaces.slice(taken, taken + size);
      rowSpaces.forEach((space, index) => {
        const along = size === 1 ? 0.5 : index / (size - 1);
        const x = inset + (toRight ? along : 1 - along) * (MAP_WIDTH - inset * 2);
        // A gentle wave, so rows don't look ruled.
        places.push({ x, y: rowY + Math.sin(x / 42 + week.number) * 6, space });
      });
      if (row < rows - 1 && rowSpaces.every((space) => space.kind === "class")) {
        gaps.push({ x: MAP_WIDTH / 2 + (toRight ? -50 : 50), y: rowY + ROW_HEIGHT / 2 + 12 });
      }
      taken += size;
      toRight = !toRight;
    }
    const height = WEEK_HEAD + rows * ROW_HEIGHT;
    weeks.push({ number: week.number, top: y, height, labelSide, empty: false, holiday: null, gaps });
    y += height;
  }
  const finish = { x: MAP_WIDTH / 2, y: y + 70 };
  return {
    height: y + FINISH_HEIGHT,
    start,
    finish,
    weeks,
    places,
    road: smooth([start, ...places, finish]),
  };
}
