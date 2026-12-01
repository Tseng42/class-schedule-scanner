/*
 * Where the moon is and how much of it is lit, worked out offline from the largest terms of
 * Meeus, Astronomical Algorithms (ch. 25 and 47). Good to a fraction of a degree.
 */

import { CENTRAL_TAIWAN } from "./place";

const RAD = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12);
/** Moon center this high at moonrise/moonset: its parallax, less refraction and its radius. */
const HORIZON = 0.125;

export interface MoonPosition {
  isUp: boolean;
  /** From moonrise to moonset, 0–1. Only meaningful while it's up. */
  progress: number;
  /** Lit share of the disc, 0 (new) to 1 (full). */
  lit: number;
  /** Growing from new to full, so lit on the right. */
  waxing: boolean;
}

/** Degrees to a sine or cosine. */
const sin = (degrees: number) => Math.sin(degrees * RAD);
const cos = (degrees: number) => Math.cos(degrees * RAD);

export function moonPosition(now: Date, place = CENTRAL_TAIWAN): MoonPosition {
  const days = (now.getTime() - J2000) / 86400000;
  const T = (days + 69 / 86400) / 36525;

  const meanLongitude = 218.3164477 + 481267.88123421 * T;
  const D = 297.8501921 + 445267.1114034 * T;
  const M = 357.5291092 + 35999.0502909 * T;
  const A = 134.9633964 + 477198.8675055 * T;
  const F = 93.272095 + 483202.0175233 * T;
  const longitude =
    meanLongitude +
    6.288774 * sin(A) +
    1.274027 * sin(2 * D - A) +
    0.658314 * sin(2 * D) +
    0.213618 * sin(2 * A) -
    0.185116 * sin(M) -
    0.114332 * sin(2 * F) +
    0.058793 * sin(2 * D - 2 * A) +
    0.057066 * sin(2 * D - M - A) +
    0.053322 * sin(2 * D + A) +
    0.045758 * sin(2 * D - M) -
    0.040923 * sin(M - A) -
    0.03472 * sin(D) -
    0.030383 * sin(M + A);
  const latitude =
    5.128122 * sin(F) +
    0.280602 * sin(A + F) +
    0.277693 * sin(A - F) +
    0.173237 * sin(2 * D - F) +
    0.055413 * sin(2 * D - A + F) +
    0.046271 * sin(2 * D - A - F);

  const sunLongitude = 280.46646 + 36000.76983 * T + 1.914602 * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M);
  const ahead = longitude - sunLongitude;
  const lit = (1 - cos(latitude) * cos(ahead)) / 2;

  const tilt = 23.4393 - 0.013 * T;
  const declination = Math.asin(sin(latitude) * cos(tilt) + cos(latitude) * sin(tilt) * sin(longitude));
  const ascension = Math.atan2(sin(longitude) * cos(tilt) - Math.tan(latitude * RAD) * sin(tilt), cos(longitude)) / RAD;
  const sidereal = 280.46061837 + 360.98564736629 * days + place.longitude;
  const hourAngle = ((((sidereal - ascension + 180) % 360) + 360) % 360) - 180;
  const setAngle =
    Math.acos(
      sin(HORIZON) / (cos(place.latitude) * Math.cos(declination)) -
        Math.tan(place.latitude * RAD) * Math.tan(declination),
    ) / RAD;
  return {
    isUp: Math.abs(hourAngle) <= setAngle,
    progress: (hourAngle + setAngle) / (2 * setAngle),
    lit,
    waxing: sin(ahead) > 0,
  };
}
