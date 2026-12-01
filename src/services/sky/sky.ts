/*
 * 會變的天空: where the sun is over central Taiwan, worked out offline (NOAA's general solar
 * position equations), and the colors the home screen's sky takes from it.
 */

import { moonPosition, type MoonPosition } from "./moon";
import { CENTRAL_TAIWAN } from "./place";

/** Sun center this far below the horizon is sunrise/sunset: refraction plus the sun's radius. */
const HORIZON = -0.833;
const RAD = Math.PI / 180;

export interface SunPosition {
  /** Degrees above the horizon. */
  elevation: number;
  /** Before solar noon. */
  rising: boolean;
  isDay: boolean;
  /** How far through the day (sunrise to sunset) or the night (sunset to sunrise), 0–1. */
  progress: number;
}

export function sunPosition(now: Date, place = CENTRAL_TAIWAN): SunPosition {
  const yearStart = Date.UTC(now.getUTCFullYear(), 0, 1);
  const gamma = (2 * Math.PI * ((now.getTime() - yearStart) / 86400000 - 0.5)) / 365;
  const equationOfTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
  const solarMinutes = (((utcMinutes + equationOfTime + 4 * place.longitude) % 1440) + 1440) % 1440;
  const hourAngle = solarMinutes / 4 - 180;

  const latitude = place.latitude * RAD;
  const sinElevation =
    Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle * RAD);
  const elevation = Math.asin(sinElevation) / RAD;
  const setAngle =
    Math.acos(
      Math.sin(HORIZON * RAD) / (Math.cos(latitude) * Math.cos(declination)) -
        Math.tan(latitude) * Math.tan(declination),
    ) / RAD;
  const isDay = Math.abs(hourAngle) <= setAngle;
  const progress = isDay
    ? (hourAngle + setAngle) / (2 * setAngle)
    : ((hourAngle - setAngle + 360) % 360) / (360 - 2 * setAngle);
  return { elevation, rising: hourAngle < 0, isDay, progress };
}

export type Rgb = [number, number, number];

function rgb(hex: string): Rgb {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as Rgb;
}

function css(color: Rgb): string {
  return `rgb(${color.map(Math.round).join(" ")})`;
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return a.map((value, index) => value + (b[index] - value) * t) as Rgb;
}

/** WCAG relative luminance. */
function luminance(color: Rgb): number {
  const [r, g, b] = color.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Nudges a color toward black or white until its luminance is within the bounds. */
function clampLuminance(color: Rgb, min: number, max: number): Rgb {
  const value = luminance(color);
  if (value >= min && value <= max) return color;
  const target: Rgb = value < min ? [255, 255, 255] : [0, 0, 0];
  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    const inside =
      value < min ? luminance(mix(color, target, middle)) >= min : luminance(mix(color, target, middle)) <= max;
    if (inside) high = middle;
    else low = middle;
  }
  return mix(color, target, high);
}

interface Keyframe {
  elevation: number;
  top: Rgb;
  horizon: Rgb;
  /** The color of the few brush strokes that stand out from the rest. */
  accent: Rgb;
}

/** The sun's elevation where the title switches between white and black: both ends of the sky sit at FLIP_LUMINANCE there. */
const FLIP_ELEVATION = -3;
/** White and black text both reach 4.5:1 on a color this bright (0.175 to 0.1833 would do). */
const FLIP_LUMINANCE = 0.179;
const WHITE_TEXT_MAX = 0.1815;
/** Above 0.175, because where two strokes blend at their edges the result is a little darker than either. */
const BLACK_TEXT_MIN = 0.186;
/** Dark mode keeps the sky this dim, so white and 60% white text stay readable and it isn't glaring. */
const DARK_MODE_MAX = 0.04;

function frame(elevation: number, top: string, horizon: string, accent: string): Keyframe {
  return { elevation, top: rgb(top), horizon: rgb(horizon), accent: rgb(accent) };
}

function flipFrame(top: string, horizon: string, accent: string): Keyframe {
  return {
    elevation: FLIP_ELEVATION,
    top: clampLuminance(rgb(top), FLIP_LUMINANCE, FLIP_LUMINANCE),
    horizon: clampLuminance(rgb(horizon), FLIP_LUMINANCE, FLIP_LUMINANCE),
    accent: clampLuminance(rgb(accent), FLIP_LUMINANCE, FLIP_LUMINANCE),
  };
}

const NIGHT = [frame(-14, "#0d1b4c", "#2c5a94", "#6f9fd0"), frame(-6, "#1a2a6b", "#4a4f96", "#8f86c8")];
const DAY = [frame(12, "#56a5dc", "#d6eacb", "#f7f0b8"), frame(90, "#4f9fd8", "#dcecc8", "#f7f0b8")];
const DAWN = [
  ...NIGHT,
  flipFrame("#5f74c0", "#b86a92", "#a87640"),
  frame(1, "#a9b4e6", "#ffc08f", "#ffe08a"),
  frame(5, "#8fbfe8", "#ffdcae", "#fff0a8"),
  ...DAY,
];
const DUSK = [
  ...NIGHT,
  flipFrame("#6a6fbb", "#c4604f", "#b57430"),
  frame(1, "#a59ad2", "#f5a05e", "#f2c14e"),
  frame(5, "#8db4e0", "#ffcb8a", "#ffe07a"),
  ...DAY,
];

type Palette = Omit<Keyframe, "elevation">;

function colorsAt(elevation: number, rising: boolean): Palette {
  const frames = rising ? DAWN : DUSK;
  if (elevation <= frames[0].elevation) return frames[0];
  for (let index = 1; index < frames.length; index += 1) {
    const before = frames[index - 1];
    const after = frames[index];
    if (elevation > after.elevation) continue;
    const t = (elevation - before.elevation) / (after.elevation - before.elevation);
    return {
      top: mix(before.top, after.top, t),
      horizon: mix(before.horizon, after.horizon, t),
      accent: mix(before.accent, after.accent, t),
    };
  }
  return frames[frames.length - 1];
}

const STOPS = 20;

export interface SkyLook {
  sun: SunPosition;
  moon: MoonPosition;
  /** CSS colors from the top of the sky to the horizon, for light and dark mode. */
  light: string[];
  dark: string[];
  /** Title color in light mode; dark mode's is always white. */
  text: "#000000" | "#ffffff";
  /** 0 until the sun is 6° down, then up to 1. */
  stars: number;
  /** The unclamped colors, for strokeColor. */
  palette: Palette;
}

/**
 * One brush stroke's color, kept to the same brightness limits as the ramp so the title reads on it.
 * `height` is 0 at the top and 1 at the horizon; `shade` is below 0 for darker, above for lighter.
 */
export function strokeColor(look: SkyLook, dark: boolean, height: number, shade: number, accent: number): string {
  const { palette } = look;
  const base = mix(mix(palette.top, palette.horizon, Math.min(1, Math.max(0, height))), palette.accent, accent);
  const shaded = mix(base, shade < 0 ? [0, 0, 0] : [255, 255, 255], Math.abs(shade));
  if (dark) return css(clampLuminance(mix(shaded, [0, 0, 0], 0.45), 0, DARK_MODE_MAX));
  const [min, max] = look.text === "#ffffff" ? [0, WHITE_TEXT_MAX] : [BLACK_TEXT_MIN, 1];
  return css(clampLuminance(shaded, min, max));
}

export function skyLook(now: Date, place = CENTRAL_TAIWAN): SkyLook {
  const sun = sunPosition(now, place);
  const palette = colorsAt(sun.elevation, sun.rising);
  const { top, horizon } = palette;
  const whiteText = sun.elevation < FLIP_ELEVATION;
  const ramp = Array.from({ length: STOPS }, (_, index) => mix(top, horizon, index / (STOPS - 1)));
  return {
    sun,
    moon: moonPosition(now, place),
    palette,
    light: ramp.map((color) =>
      css(whiteText ? clampLuminance(color, 0, WHITE_TEXT_MAX) : clampLuminance(color, BLACK_TEXT_MIN, 1)),
    ),
    dark: ramp.map((color) => css(clampLuminance(mix(color, [0, 0, 0], 0.45), 0, DARK_MODE_MAX))),
    text: whiteText ? "#ffffff" : "#000000",
    stars: Math.min(1, Math.max(0, (-6 - sun.elevation) / 4)),
  };
}
