/*
 * 會變的天空: where the sun is over central Taiwan, worked out offline (NOAA's general solar
 * position equations), and the colors the home screen's sky takes from it.
 */

/** 臺中. Towns north and south are a few minutes off, which doesn't show in a gradient. */
const CENTRAL_TAIWAN = { latitude: 24.15, longitude: 120.67 };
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

type Rgb = [number, number, number];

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
}

/** The sun's elevation where the title switches between white and black: both ends of the sky sit at FLIP_LUMINANCE there. */
const FLIP_ELEVATION = -3;
/** White and black text both reach 4.5:1 on a color this bright (0.175 to 0.1833 would do). */
const FLIP_LUMINANCE = 0.179;
const WHITE_TEXT_MAX = 0.1815;
const BLACK_TEXT_MIN = 0.1775;
/** Dark mode keeps the sky this dim, so white and 60% white text stay readable and it isn't glaring. */
const DARK_MODE_MAX = 0.04;

function frame(elevation: number, top: string, horizon: string): Keyframe {
  return { elevation, top: rgb(top), horizon: rgb(horizon) };
}

function flipFrame(top: string, horizon: string): Keyframe {
  return {
    elevation: FLIP_ELEVATION,
    top: clampLuminance(rgb(top), FLIP_LUMINANCE, FLIP_LUMINANCE),
    horizon: clampLuminance(rgb(horizon), FLIP_LUMINANCE, FLIP_LUMINANCE),
  };
}

const NIGHT = [frame(-14, "#0a1230", "#1b2a5c"), frame(-6, "#172352", "#3f3a78")];
const DAY = [frame(12, "#7cc4f4", "#cfeafb"), frame(90, "#6cbcf2", "#c4e6fb")];
const DAWN = [
  ...NIGHT,
  flipFrame("#6a74b8", "#b86a92"),
  frame(1, "#c3b7e2", "#ffc4a3"),
  frame(5, "#b5cdf0", "#ffdcc0"),
  ...DAY,
];
const DUSK = [
  ...NIGHT,
  flipFrame("#7a68b0", "#c4605f"),
  frame(1, "#d09ac0", "#ffa574"),
  frame(5, "#b9c0e4", "#ffcf9c"),
  ...DAY,
];

function colorsAt(elevation: number, rising: boolean): { top: Rgb; horizon: Rgb } {
  const frames = rising ? DAWN : DUSK;
  if (elevation <= frames[0].elevation) return frames[0];
  for (let index = 1; index < frames.length; index += 1) {
    const before = frames[index - 1];
    const after = frames[index];
    if (elevation > after.elevation) continue;
    const t = (elevation - before.elevation) / (after.elevation - before.elevation);
    return { top: mix(before.top, after.top, t), horizon: mix(before.horizon, after.horizon, t) };
  }
  return frames[frames.length - 1];
}

const STOPS = 20;

export interface SkyLook {
  sun: SunPosition;
  /** CSS colors from the top of the sky to the horizon, for light and dark mode. */
  light: string[];
  dark: string[];
  /** Title color in light mode; dark mode's is always white. */
  text: "#000000" | "#ffffff";
  /** 0 until the sun is 6° down, then up to 1. */
  stars: number;
}

export function skyLook(now: Date, place = CENTRAL_TAIWAN): SkyLook {
  const sun = sunPosition(now, place);
  const { top, horizon } = colorsAt(sun.elevation, sun.rising);
  const whiteText = sun.elevation < FLIP_ELEVATION;
  const ramp = Array.from({ length: STOPS }, (_, index) => mix(top, horizon, index / (STOPS - 1)));
  return {
    sun,
    light: ramp.map((color) =>
      css(whiteText ? clampLuminance(color, 0, WHITE_TEXT_MAX) : clampLuminance(color, BLACK_TEXT_MIN, 1)),
    ),
    dark: ramp.map((color) => css(clampLuminance(mix(color, [0, 0, 0], 0.45), 0, DARK_MODE_MAX))),
    text: whiteText ? "#ffffff" : "#000000",
    stars: Math.min(1, Math.max(0, (-6 - sun.elevation) / 4)),
  };
}
