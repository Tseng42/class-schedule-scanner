import type { BadgeId } from "./achievements";

/** One piece of a badge's picture on a 100×100 grid. `height` is how far it stands up: 1 full, 0 cut back to the field. */
export interface ArtLayer {
  d: string;
  /** Stroke width; absent means filled. */
  stroke?: number;
  height?: number;
}

function circle(x: number, y: number, r: number): string {
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
}

function star(x: number, y: number, outer: number, inner: number): string {
  const points = Array.from({ length: 10 }, (_, index) => {
    const angle = (index * Math.PI) / 5 - Math.PI / 2;
    const radius = index % 2 === 0 ? outer : inner;
    return `${(x + Math.cos(angle) * radius).toFixed(2)} ${(y + Math.sin(angle) * radius).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
}

export const BADGE_ART: Record<BadgeId, ArtLayer[]> = {
  early: [{ d: "M28 62A22 22 0 0 1 72 62Z" }, { d: "M12 64H88M30 78H70M50 18V30M20 32L29 41M80 32L71 41", stroke: 6 }],
  perfect: [{ d: star(50, 53, 42, 18) }, { d: star(50, 53, 22, 9.5), height: 0.45 }],
  streak: [
    { d: "M52 8C58 28 78 38 78 62A28 28 0 0 1 22 62C22 47 33 40 35 27C42 32 45 38 45 45C52 36 54 22 52 8Z" },
    { d: "M50 84A13 13 0 0 1 37 71C37 61 46 59 49 48C57 57 63 62 63 71A13 13 0 0 1 50 84Z", height: 0.25 },
  ],
  focus: [
    { d: circle(50, 56, 29), stroke: 8 },
    { d: "M50 57V39M50 57L61 64", stroke: 6 },
    { d: "M42 13H58", stroke: 9 },
    { d: "M50 14V26M74 26L80 32", stroke: 6 },
  ],
  tasks: [
    { d: "M30 12H70A8 8 0 0 1 78 20V80A8 8 0 0 1 70 88H30A8 8 0 0 1 22 80V20A8 8 0 0 1 30 12Z" },
    { d: "M35 51L46 63L66 37", stroke: 9, height: 0 },
  ],
  prep: [
    { d: "M47 28C37 20 23 18 9 21V75C23 72 37 73 47 82Z" },
    { d: "M53 28C63 20 77 18 91 21V75C77 72 63 73 53 82Z" },
    {
      d: "M18 37C26 36 33 38 39 41M18 52C26 51 33 53 39 56M82 37C74 36 67 38 61 41M82 52C74 51 67 53 61 56",
      stroke: 4,
      height: 0.1,
    },
  ],
  examWeek: [
    { d: "M18 14L70 66M82 14L30 66", stroke: 8 },
    { d: "M57 79L83 53M43 79L17 53", stroke: 7 },
    { d: "M72 68L84 80M28 68L16 80", stroke: 8 },
  ],
  target: [
    { d: circle(48, 54, 34), stroke: 7 },
    { d: circle(48, 54, 18), stroke: 7 },
    { d: circle(48, 54, 5) },
    { d: "M48 54L84 18M76 12V26H90", stroke: 5 },
  ],
  halfway: [
    { d: "M6 82L40 36L55 57L66 44L94 82Z" },
    { d: "M40 36V10", stroke: 5 },
    { d: "M41 10L64 18L41 27Z" },
    { d: "M29 53L37 57L43 51L51 55", stroke: 5, height: 0.15 },
  ],
  graduate: [
    { d: "M50 22L95 41L50 60L5 41Z" },
    { d: "M25 56V71C36 81 64 81 75 71V56L50 67Z" },
    { d: "M86 45V66", stroke: 5 },
    { d: circle(86, 71, 6) },
  ],
};
