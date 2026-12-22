import { accentHex } from "./theme";
import type { PassportStamp } from "../services/passport/passportData";
import type { Skyline } from "../services/skyline/skylineData";
import { drawFlatCity } from "../services/skyline/skylineCard";
import { SkylineScene } from "../services/skyline/skylineScene";

/** Shared by the 學期護照 pages and the picture it's saved as. */

/** Steady 0–1 from a string, so a stamp lands the same way every time. */
export function hash(text: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let index = 0; index < text.length; index++) h = Math.imul(h ^ text.charCodeAt(index), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** A course color pushed toward dark ink, so pale theme colors still read as a stamp on paper. */
export function inkOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (channel: number, dark: number) => Math.round(channel * 0.5 + dark * 0.5);
  return `rgb(${mix((n >> 16) & 255, 0x1d)} ${mix((n >> 8) & 255, 0x24)} ${mix(n & 255, 0x33)})`;
}

/** Short enough to fit across a stamp. */
export function shortName(name: string): string {
  const latin = /^[\x20-\x7e]+$/.test(name);
  const limit = latin ? 11 : 6;
  return name.length > limit ? `${name.slice(0, limit - 1)}…` : name;
}

/** How far a postmark is turned; a late one more wildly. */
export function stampTilt(stamp: PassportStamp, key: string): number {
  return (hash(key, 2) - 0.5) * (stamp.status === "late" ? 44 : 28);
}

/** Stamps don't all take the ink equally. */
export function stampOpacity(key: string): number {
  return 0.72 + hash(key, 5) * 0.23;
}

export const DARK_INKS = ["#26272b", "#3a4150", "#4a4540", "#2e3a4a"];
export const LATE_INK = "#b23a32";
export const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const MONO = '"Courier New", Courier, ui-monospace, monospace';
export const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Mostly dark post-office ink, now and then the course's color; a late class is always stamped red. */
export function inkFor(stamp: PassportStamp, key: string, courseInk: string): string {
  if (stamp.status === "late") return LATE_INK;
  if (hash(key, 6) < 0.25) return courseInk;
  return DARK_INKS[Math.floor(hash(key, 7) * DARK_INKS.length)];
}

export const SCRIBBLE = '"Scribble", "Segoe Print", "Bradley Hand", cursive';
export const COLLAGE_RED = "#c8352e";
export const COLLAGE_PAPER = "#e9e6df";
/** Paper grain, drawn once as a tiny SVG noise tile. */
export const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.28  0 0 0 0 0.25  0 0 0 0.18 0"/></filter><rect width="160" height="160" filter="url(#g)"/></svg>',
)}")`;

/** The semester city by day as a picture with a clear sky; the flat drawing where WebGL is missing. */
export function citySnapshot(skyline: Skyline, width = 720, height = 540): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const colors = accentHex();
  const scene = SkylineScene.create(canvas, true);
  if (scene) {
    scene.setLight({ elevation: 45, isDay: true, progress: 0.35, rising: true });
    scene.setCity(skyline, colors);
    scene.render(10, 0);
    const src = canvas.toDataURL();
    scene.dispose();
    canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
    return src;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawFlatCity(ctx, skyline, colors, width * 0.03, height * 0.04, width * 0.94, height * 0.92);
  return canvas.toDataURL();
}
