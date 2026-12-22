import type { SunPosition } from "../sky/sky";
import type { Skyline, SkylineLot } from "./skylineData";

/** One floor of a building, in world units; a lot is 1 × 1. */
export const FLOOR_HEIGHT = 0.32;
/** The sidewalk's curb above the road. */
const TILE_HEIGHT = 0.05;
const BUILDING_SIZE = 0.64;
/** A road between every week's row of lots, between weekdays and the weekend, and around the edge. */
const ROAD = 0.5;
const WEEK_PITCH = 1 + ROAD;
/** One row of weeks: a cross street, Monday to Friday, a cross street, the weekend. */
const BAND = 7 + 2 * ROAD;
/** Camera tilt above the ground, in radians. */
const PITCH = 0.62;
const FOV_Y = (34 * Math.PI) / 180;

type Rgb = [number, number, number];

/**
 * After the user's reference (an isometric map illustration): cream ground, near-black roads with
 * white markings, white buildings drawn with dark outlines and black windows, a touch of red.
 */
const ROAD_COLOR: Rgb = [0.17, 0.17, 0.18];
const SIDEWALK_COLOR: Rgb = [0.95, 0.93, 0.87];
const FUTURE_COLOR: Rgb = [0.87, 0.84, 0.76];
const GRASS_COLOR: Rgb = [0.84, 0.81, 0.72];
const MARKING_COLOR: Rgb = [0.97, 0.96, 0.93];
const ROOF_COLOR: Rgb = [0.98, 0.97, 0.94];
const UNIT_COLOR: Rgb = [0.86, 0.85, 0.81];
const TRUNK_COLOR: Rgb = [0.2, 0.2, 0.21];
const LEAF_COLORS: Rgb[] = [
  [0.96, 0.95, 0.91],
  [0.93, 0.92, 0.87],
  [0.97, 0.96, 0.93],
];
/** The reference's one accent: a deep red. */
const ACCENT_RED: Rgb = [0.76, 0.13, 0.17];
const CAR_COLORS: Rgb[] = [
  [0.96, 0.95, 0.91],
  [0.96, 0.95, 0.91],
  [0.93, 0.92, 0.88],
  ACCENT_RED,
  [0.22, 0.22, 0.24],
];
const PERSON_COLORS: Rgb[] = [
  [0.22, 0.22, 0.24],
  ACCENT_RED,
  [0.93, 0.92, 0.88],
  [0.4, 0.4, 0.42],
];
/** How much a floor's course color is washed toward white. */
const PALE = 0.68;

/** Face kinds the shaders tell apart. */
const STILL = 0;
const WALL = 1;
const RISING = 2;
const ALONG_Z = 4;
const ALONG_X = 5;
const SHADED_LOT = 6;

const VERTEX = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec2 aLocal;
attribute float aKind;
attribute float aDelay;
attribute float aSeed;
uniform mat4 uViewProjection;
uniform float uTime;
uniform float uClock;
uniform vec2 uLoop;
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vLocal;
varying float vKind;
varying float vSeed;
varying float vHeight;
void main() {
  vec3 position = aPosition;
  if (aKind > 0.5 && aKind < 2.5) {
    float rise = clamp((uTime - aDelay) / 0.45, 0.0, 1.0);
    rise = 1.0 - pow(1.0 - rise, 3.0);
    position.y = ${TILE_HEIGHT.toFixed(3)} + (position.y - ${TILE_HEIGHT.toFixed(3)}) * rise;
  } else if (aKind > 3.5 && aKind < 5.5) {
    // Cars and people go round and round their road, sinking out at one end and back in at the other.
    float loopLength = aKind < 4.5 ? uLoop.y : uLoop.x;
    float along = mod(aDelay + uClock * aSeed, loopLength);
    float t = along / loopLength;
    position.y *= smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.97, 1.0, t));
    if (aKind < 4.5) position.z += along; else position.x += along;
  }
  vNormal = aNormal;
  vColor = aColor;
  vLocal = aLocal;
  vKind = aKind;
  vSeed = aSeed;
  vHeight = position.y;
  gl_Position = uViewProjection * vec4(position, 1.0);
}`;

/**
 * Soft clay light: mostly sky light with a little sun, walls darker near the ground, a soft shadow
 * around each building, and windows that are glass by day and some lit at night.
 */
const FRAGMENT = `
precision mediump float;
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vLocal;
varying float vKind;
varying float vSeed;
varying float vHeight;
uniform vec3 uLightDir;
uniform vec3 uSun;
uniform vec3 uAmbient;
uniform float uGlow;
uniform float uShadow;
uniform vec2 uShadowOffset;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float diffuse = max(dot(normalize(vNormal), uLightDir), 0.0);
  vec3 light = uAmbient + uSun * diffuse;
  vec3 base = vColor;
  float kind = floor(vKind + 0.5);
  if (kind == 1.0 || kind == 2.0) {
    base *= mix(0.8, 1.0, smoothstep(${TILE_HEIGHT.toFixed(3)}, ${(TILE_HEIGHT + 0.45).toFixed(3)}, vHeight));
  }
  if (kind == 6.0) {
    vec2 p = vLocal - 0.5 - uShadowOffset;
    float d = max(abs(p.x), abs(p.y));
    float r = vSeed * 0.5;
    base *= 1.0 - uShadow * (1.0 - smoothstep(r, r + 0.2, d));
  }
  vec3 color = base * light;
  // Ink outlines, as in a line-drawn map: the vertical edges of walls, and every edge of roofs and units.
  float edgeX = min(vLocal.x, 1.0 - vLocal.x);
  float edgeY = min(vLocal.y, 1.0 - vLocal.y);
  vec3 ink = vec3(0.13, 0.13, 0.14) * mix(1.0, 0.7, uGlow);
  if (kind == 1.0 && edgeX < 0.022) color = ink;
  if (kind == 2.0 && min(edgeX, edgeY) < 0.035) color = ink;
  if (kind == 1.0) {
    if (vLocal.y < 0.06) color *= 0.9;
    float column = floor(vLocal.x * 3.0);
    vec2 cell = vec2(fract(vLocal.x * 3.0), vLocal.y);
    if (cell.x > 0.22 && cell.x < 0.78 && cell.y > 0.3 && cell.y < 0.76) {
      float lit = hash(vSeed * 17.0 + column * 3.1);
      vec3 glass = mix(vec3(0.16, 0.16, 0.18), vec3(0.1, 0.11, 0.15), uGlow);
      color = lit < uGlow * 0.8 ? vec3(1.0, 0.84, 0.55) : glass;
    }
  }
  gl_FragColor = vec4(min(color, vec3(1.0)), 1.0);
}`;

const STRIDE = 14;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

/** "#d7f24c" or "rgb(215 242 76)" as 0–1 channels. */
export function parseColor(value: string): Rgb {
  const text = value.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const parts = text.match(/[\d.]+/g)?.map(Number);
  if (parts && parts.length >= 3) return [parts[0] / 255, parts[1] / 255, parts[2] / 255];
  return [0.8, 0.8, 0.8];
}

/** A course color washed pale, the way the city's floors are painted. */
export function paleColor(color: Rgb): Rgb {
  return [color[0] + (1 - color[0]) * PALE, color[1] + (1 - color[1]) * PALE, color[2] + (1 - color[2]) * PALE];
}

/** Steady pseudo-random 0–1 from a number, so the city looks the same every time. */
function random(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function pick<T>(list: T[], n: number): T {
  return list[Math.floor(random(n) * list.length) % list.length];
}

/** Pushes the six faces of a box; `local.y` runs 0–1 up a floor so the shader can place windows. */
function pushBox(out: number[], [x0, y0, z0]: Rgb, [x1, y1, z1]: Rgb, color: Rgb, kind: number, delay = 0, seed = 0) {
  const faces: { normal: Rgb; corners: Rgb[] }[] = [
    {
      normal: [0, 1, 0],
      corners: [
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
    },
    {
      normal: [0, -1, 0],
      corners: [
        [x0, y0, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y0, z0],
      ],
    },
    {
      normal: [1, 0, 0],
      corners: [
        [x1, y0, z0],
        [x1, y0, z1],
        [x1, y1, z1],
        [x1, y1, z0],
      ],
    },
    {
      normal: [-1, 0, 0],
      corners: [
        [x0, y0, z1],
        [x0, y0, z0],
        [x0, y1, z0],
        [x0, y1, z1],
      ],
    },
    {
      normal: [0, 0, 1],
      corners: [
        [x1, y0, z1],
        [x0, y0, z1],
        [x0, y1, z1],
        [x1, y1, z1],
      ],
    },
    {
      normal: [0, 0, -1],
      corners: [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z0],
        [x0, y1, z0],
      ],
    },
  ];
  faces.forEach(({ normal, corners }, face) => {
    const side = normal[1] === 0;
    let faceKind = kind;
    if (kind === WALL && !side) faceKind = RISING;
    if (kind === SHADED_LOT && side) faceKind = STILL;
    const locals: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    for (const index of [0, 1, 2, 0, 2, 3]) {
      out.push(
        ...corners[index],
        ...normal,
        ...color,
        ...locals[index],
        faceKind,
        delay,
        kind === WALL ? seed + face * 0.37 : seed,
      );
    }
  });
}

/** A flat mark lying on the road, only its top face. */
function pushMark(out: number[], x0: number, z0: number, x1: number, z1: number) {
  const y = 0.006;
  const corners: Rgb[] = [
    [x0, y, z0],
    [x1, y, z0],
    [x1, y, z1],
    [x0, y, z1],
  ];
  for (const index of [0, 1, 2, 0, 2, 3]) out.push(...corners[index], 0, 1, 0, ...MARKING_COLOR, 0, 0, STILL, 0, 0);
}

/** A low-poly ball, each facet flat-shaded, for treetops. */
function pushBall(out: number[], [cx, cy, cz]: Rgb, radius: number, color: Rgb) {
  const rings = 4;
  const segments = 7;
  const point = (ring: number, segment: number): Rgb => {
    const polar = (ring / rings) * Math.PI;
    const around = (segment / segments) * Math.PI * 2;
    return [
      cx + radius * Math.sin(polar) * Math.cos(around),
      cy + radius * Math.cos(polar),
      cz + radius * Math.sin(polar) * Math.sin(around),
    ];
  };
  const triangle = (a: Rgb, b: Rgb, c: Rgb) => {
    const ab: Rgb = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac: Rgb = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let normal = normalize(cross(ab, ac));
    const middle: Rgb = [(a[0] + b[0] + c[0]) / 3 - cx, (a[1] + b[1] + c[1]) / 3 - cy, (a[2] + b[2] + c[2]) / 3 - cz];
    if (dot(normal, middle) < 0) normal = [-normal[0], -normal[1], -normal[2]];
    for (const corner of [a, b, c]) out.push(...corner, ...normal, ...color, 0, 0, STILL, 0, 0);
  };
  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = point(ring, segment);
      const b = point(ring, segment + 1);
      const c = point(ring + 1, segment);
      const d = point(ring + 1, segment + 1);
      if (ring > 0) triangle(a, b, c);
      if (ring < rings - 1) triangle(b, d, c);
    }
  }
}

function pushTree(out: number[], x: number, y: number, z: number, seed: number) {
  const size = 0.85 + random(seed) * 0.35;
  pushBox(out, [x - 0.014, y, z - 0.014], [x + 0.014, y + 0.08 * size, z + 0.014], TRUNK_COLOR, STILL);
  pushBall(out, [x, y + 0.12 * size, z], 0.075 * size, pick(LEAF_COLORS, seed + 1));
}

/**
 * A car centred on 0 along its road, so the shader can slide it; `across` is its lane.
 * Along z for roads between weeks, along x for the cross streets.
 */
function pushCar(out: number[], alongZ: boolean, across: number, phase: number, speed: number, color: Rgb) {
  const kind = alongZ ? ALONG_Z : ALONG_X;
  const box = (along0: number, along1: number, half: number, y0: number, y1: number, tint: Rgb) => {
    if (alongZ) pushBox(out, [across - half, y0, along0], [across + half, y1, along1], tint, kind, phase, speed);
    else pushBox(out, [along0, y0, across - half], [along1, y1, across + half], tint, kind, phase, speed);
  };
  box(-0.085, 0.085, 0.048, 0.012, 0.062, color);
  box(-0.045, 0.04, 0.042, 0.062, 0.104, [0.93, 0.95, 0.97]);
}

function pushPerson(out: number[], alongZ: boolean, across: number, phase: number, speed: number, color: Rgb) {
  const kind = alongZ ? ALONG_Z : ALONG_X;
  const box = (half: number, y0: number, y1: number, tint: Rgb) => {
    if (alongZ) pushBox(out, [across - half, y0, -half], [across + half, y1, half], tint, kind, phase, speed);
    else pushBox(out, [-half, y0, across - half], [half, y1, across + half], tint, kind, phase, speed);
  };
  box(0.016, 0, 0.065, color);
  box(0.014, 0.065, 0.092, [0.97, 0.9, 0.82]);
}

/**
 * How the weeks are laid out: in rows of `perRow` weeks, enough rows to make the city about as deep
 * as it is wide, so a long semester isn't one thin strip.
 */
interface Layout {
  perRow: number;
  rows: number;
  width: number;
  depth: number;
  /** The near edge of each cross street along z. */
  crossStreets: number[];
}

function layoutFor(weeks: number): Layout {
  const perRow = Math.max(1, Math.min(weeks, Math.round(Math.sqrt((weeks * BAND) / WEEK_PITCH))));
  const rows = Math.ceil(weeks / perRow);
  const crossStreets: number[] = [];
  for (let row = 0; row < rows; row++) crossStreets.push(row * BAND, row * BAND + ROAD + 5);
  crossStreets.push(rows * BAND);
  return { perRow, rows, width: ROAD + perRow * WEEK_PITCH, depth: rows * BAND + ROAD, crossStreets };
}

/** Where a lot's corner sits: weeks along x with a road after each, weekdays along z with a road before Saturday. */
function lotOrigin(layout: Layout, lot: Pick<SkylineLot, "week" | "weekday">): [number, number] {
  const row = Math.floor(lot.week / layout.perRow);
  const column = lot.week % layout.perRow;
  return [ROAD + column * WEEK_PITCH, row * BAND + ROAD + lot.weekday + (lot.weekday >= 5 ? ROAD : 0)];
}

/** What the sun or sky is doing, enough to light the city; `NIGHT_LIGHT` for a city that's always at night. */
export type CityLight = Pick<SunPosition, "elevation" | "rising" | "isDay" | "progress">;
export const NIGHT_LIGHT: CityLight = { elevation: -20, rising: false, isDay: false, progress: 0.5 };

interface Lighting {
  direction: Rgb;
  sun: Rgb;
  ambient: Rgb;
  glow: number;
  shadow: number;
  shadowOffset: [number, number];
}

const DAY_LIGHT = { sun: [0.36, 0.35, 0.32] as Rgb, ambient: [0.68, 0.7, 0.74] as Rgb };
const GOLDEN_LIGHT = { sun: [0.55, 0.36, 0.2] as Rgb, ambient: [0.56, 0.52, 0.58] as Rgb };
const MOON_LIGHT = { sun: [0.1, 0.12, 0.2] as Rgb, ambient: [0.2, 0.23, 0.36] as Rgb };

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function smoothstep(from: number, to: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/**
 * Sky and sun colors by the sun's height, the same breakpoints as the home sky: full day from 10°,
 * golden light near the horizon, and night once the sun is 6° down. Windows come on through twilight.
 */
function lightingFor(light: CityLight): Lighting {
  const e = light.elevation;
  let tones = MOON_LIGHT;
  if (e >= 10) tones = DAY_LIGHT;
  else if (e >= 0) {
    const t = e / 10;
    tones = {
      sun: mixRgb(GOLDEN_LIGHT.sun, DAY_LIGHT.sun, t),
      ambient: mixRgb(GOLDEN_LIGHT.ambient, DAY_LIGHT.ambient, t),
    };
  } else if (e > -6) {
    const t = (e + 6) / 6;
    tones = {
      sun: mixRgb(MOON_LIGHT.sun, GOLDEN_LIGHT.sun, t),
      ambient: mixRgb(MOON_LIGHT.ambient, GOLDEN_LIGHT.ambient, t),
    };
  }
  // East (+x) in the morning, south (+z) at noon, west (−x) in the evening. Kept fairly high so walls don't go black.
  const around = light.isDay ? light.progress * Math.PI : light.rising ? 0 : Math.PI;
  const height = (Math.min(65, Math.max(25, e)) * Math.PI) / 180;
  const flat = Math.cos(height);
  const direction = normalize([Math.cos(around) * flat, Math.sin(height), Math.sin(around) * flat]);
  return {
    direction,
    ...tones,
    glow: 1 - smoothstep(-6, 0, e),
    shadow: 0.1 + 0.16 * smoothstep(-6, 4, e),
    shadowOffset: [-direction[0] * 0.12, -direction[2] * 0.12],
  };
}

interface Camera {
  eye: Rgb;
  forward: Rgb;
  right: Rgb;
  up: Rgb;
  aspect: number;
}

function normalize(v: Rgb): Rgb {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function cross(a: Rgb, b: Rgb): Rgb {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Rgb, b: Rgb): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** The city drawn with WebGL: a white model town of streets and blocks, buildings rising floor by floor. */
export class SkylineScene {
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;
  private readonly buffer: WebGLBuffer;
  private vertexCount = 0;
  private skyline: Skyline | null = null;
  private camera: Camera | null = null;
  private lighting: Lighting = lightingFor(NIGHT_LIGHT);
  private layout: Layout = layoutFor(1);
  /** Where each course's sign stands: on top of the first building it helped raise. */
  private signAnchors: { name: string; point: Rgb }[] = [];
  yaw = -0.65;

  private constructor(gl: WebGLRenderingContext, program: WebGLProgram, buffer: WebGLBuffer) {
    this.gl = gl;
    this.program = program;
    this.buffer = buffer;
  }

  /** Null when the device can't draw WebGL. */
  static create(canvas: HTMLCanvasElement, keepImage = false): SkylineScene | null {
    const gl = canvas.getContext("webgl", { antialias: true, alpha: true, preserveDrawingBuffer: keepImage });
    if (!gl) return null;
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    const buffer = gl.createBuffer();
    if (!vertex || !fragment || !program || !buffer) return null;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    return new SkylineScene(gl, program, buffer);
  }

  setLight(light: CityLight) {
    this.lighting = lightingFor(light);
  }

  setCity(skyline: Skyline, colors: string[]) {
    this.skyline = skyline;
    const slotColors = colors.map((color) => paleColor(parseColor(color)));
    const data: number[] = [];
    const layout = layoutFor(skyline.weeks);
    this.layout = layout;
    this.signAnchors = [];
    const signed = new Set<string>();
    pushBox(data, [0, -0.3, 0], [layout.width, 0, layout.depth], ROAD_COLOR, STILL);
    this.pushStreets(data, layout);

    for (const lot of skyline.lots) {
      const [x0, z0] = lotOrigin(layout, lot);
      const [cx, cz] = [x0 + 0.5, z0 + 0.5];
      const seed = lot.week * 7 + lot.weekday;
      const built = lot.floors.length > 0;
      const park = !lot.future && !built;
      if (built) {
        pushBox(data, [x0, 0, z0], [x0 + 1, TILE_HEIGHT, z0 + 1], SIDEWALK_COLOR, SHADED_LOT, 0, BUILDING_SIZE);
      } else {
        pushBox(data, [x0, 0, z0], [x0 + 1, TILE_HEIGHT, z0 + 1], lot.future ? FUTURE_COLOR : SIDEWALK_COLOR, STILL);
      }
      if (park) {
        // A day without class is a little park.
        pushBox(data, [x0 + 0.1, 0, z0 + 0.1], [x0 + 0.9, TILE_HEIGHT + 0.012, z0 + 0.9], GRASS_COLOR, STILL);
        const trees = 2 + Math.floor(random(seed * 3.7) * 2);
        for (let tree = 0; tree < trees; tree++) {
          const tx = x0 + 0.22 + random(seed * 5.1 + tree * 1.3) * 0.56;
          const tz = z0 + 0.22 + random(seed * 7.3 + tree * 2.9) * 0.56;
          pushTree(data, tx, TILE_HEIGHT + 0.012, tz, seed * 11 + tree);
        }
      }
      if (!built) continue;

      const delay = (lot.week / Math.max(1, skyline.weeks)) * 0.75 + lot.weekday * 0.015;
      const b = BUILDING_SIZE / 2;
      lot.floors.forEach((slot, floor) => {
        const bottom = TILE_HEIGHT + floor * FLOOR_HEIGHT;
        pushBox(
          data,
          [cx - b, bottom, cz - b],
          [cx + b, bottom + FLOOR_HEIGHT, cz + b],
          slotColors[slot] ?? slotColors[0],
          WALL,
          delay,
          seed + floor * 101,
        );
      });
      const top = TILE_HEIGHT + lot.floors.length * FLOOR_HEIGHT;
      for (const item of lot.classes) {
        if (!item.status || !["present", "late", "official"].includes(item.status) || signed.has(item.name)) continue;
        signed.add(item.name);
        this.signAnchors.push({ name: item.name, point: [cx, top + 0.1, cz] });
        break;
      }
      pushBox(
        data,
        [cx - b - 0.02, top, cz - b - 0.02],
        [cx + b + 0.02, top + 0.03, cz + b + 0.02],
        ROOF_COLOR,
        RISING,
        delay,
      );
      const units = 1 + Math.floor(random(seed * 2.3) * 2);
      for (let unit = 0; unit < units; unit++) {
        const ux = cx - b + 0.12 + random(seed * 4.1 + unit) * (BUILDING_SIZE - 0.24);
        const uz = cz - b + 0.12 + random(seed * 6.7 + unit) * (BUILDING_SIZE - 0.24);
        pushBox(
          data,
          [ux - 0.05, top + 0.03, uz - 0.04],
          [ux + 0.05, top + 0.09, uz + 0.04],
          UNIT_COLOR,
          RISING,
          delay,
        );
      }
      if (random(seed * 9.1) < 0.35) {
        // A street tree in the corner of the sidewalk.
        const corner = random(seed * 9.7) < 0.5 ? 0.09 : 0.91;
        pushTree(data, x0 + corner, TILE_HEIGHT, z0 + 0.91, seed * 13);
      }
    }

    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    this.vertexCount = data.length / STRIDE;
  }

  /** Lane lines, zebra crossings, and the cars and people that use them. */
  private pushStreets(data: number[], { perRow, width, depth, crossStreets }: Layout) {
    const inCrossStreet = (z: number) => crossStreets.some((start) => z > start - 0.05 && z < start + ROAD + 0.05);
    const inAvenue = (x: number) => {
      const into = x % WEEK_PITCH;
      return into < ROAD + 0.05 || into > WEEK_PITCH - 0.05;
    };

    for (let road = 0; road <= perRow; road++) {
      const x = road * WEEK_PITCH;
      const middle = x + ROAD / 2;
      for (let z = 0.05; z < depth - 0.1; z += 0.32) {
        if (!inCrossStreet(z) && !inCrossStreet(z + 0.14)) pushMark(data, middle - 0.012, z, middle + 0.012, z + 0.14);
      }
      for (const start of crossStreets) {
        for (const [z0, z1] of [
          [start - 0.17, start - 0.05],
          [start + ROAD + 0.05, start + ROAD + 0.17],
        ]) {
          if (z0 < 0 || z1 > depth) continue;
          for (let stripe = 0; stripe < 6; stripe++) {
            const sx = x + 0.045 + stripe * 0.075;
            pushMark(data, sx, z0, sx + 0.04, z1);
          }
        }
      }
      const cars = Math.floor(random(road * 3.3 + 1) * 3);
      for (let car = 0; car < cars; car++) {
        const forward = random(road * 5.9 + car) < 0.5;
        pushCar(
          data,
          true,
          x + (forward ? 0.36 : 0.14),
          random(road * 8.3 + car * 1.7) * depth,
          forward ? 0.32 : -0.32,
          pick(CAR_COLORS, road * 4.4 + car),
        );
      }
      const people = Math.floor(random(road * 6.1 + 2) * 3);
      for (let person = 0; person < people; person++) {
        const left = random(road * 2.7 + person) < 0.5;
        pushPerson(
          data,
          true,
          x + (left ? 0.035 : ROAD - 0.035),
          random(road * 3.9 + person * 2.1) * depth,
          (random(road * 1.9 + person) < 0.5 ? 1 : -1) * (0.05 + random(road + person * 3.1) * 0.04),
          pick(PERSON_COLORS, road * 7.7 + person),
        );
      }
    }

    crossStreets.forEach((start, street) => {
      const middle = start + ROAD / 2;
      for (let x = 0.05; x < width - 0.1; x += 0.32) {
        if (!inAvenue(x) && !inAvenue(x + 0.14)) pushMark(data, x, middle - 0.012, x + 0.14, middle + 0.012);
      }
      const cars = 1 + Math.floor(random(street * 4.7 + 9) * 2);
      for (let car = 0; car < cars; car++) {
        const forward = random(street * 6.3 + car + 5) < 0.5;
        pushCar(
          data,
          false,
          start + (forward ? 0.36 : 0.14),
          random(street * 2.9 + car * 3.3) * width,
          forward ? 0.32 : -0.32,
          pick(CAR_COLORS, street * 5.5 + car + 3),
        );
      }
      const people = 1 + Math.floor(random(street * 8.9 + 4) * 2);
      for (let person = 0; person < people; person++) {
        pushPerson(
          data,
          false,
          start + (random(street + person * 4.4) < 0.5 ? 0.035 : ROAD - 0.035),
          random(street * 5.3 + person * 1.9) * width,
          (random(street * 3.1 + person) < 0.5 ? 1 : -1) * (0.05 + random(street + person * 2.3) * 0.04),
          pick(PERSON_COLORS, street * 3.7 + person + 1),
        );
      }
    });
  }

  /** Draws the city with buildings risen `time` of the way (0 → 1.2 covers every delay) and traffic `clock` seconds along. */
  render(time: number, clock = 0) {
    const gl = this.gl;
    const skyline = this.skyline;
    const canvas = gl.canvas as HTMLCanvasElement;
    if (!skyline) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const attributes: [string, number, number][] = [
      ["aPosition", 3, 0],
      ["aNormal", 3, 3],
      ["aColor", 3, 6],
      ["aLocal", 2, 9],
      ["aKind", 1, 11],
      ["aDelay", 1, 12],
      ["aSeed", 1, 13],
    ];
    for (const [name, size, offset] of attributes) {
      const location = gl.getAttribLocation(this.program, name);
      if (location < 0) continue;
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
    }
    const camera = this.placeCamera(canvas.width / Math.max(1, canvas.height));
    const uniform = (name: string) => gl.getUniformLocation(this.program, name);
    const lighting = this.lighting;
    gl.uniformMatrix4fv(uniform("uViewProjection"), false, viewProjection(camera));
    gl.uniform1f(uniform("uTime"), time);
    gl.uniform1f(uniform("uClock"), clock);
    gl.uniform2f(uniform("uLoop"), this.layout.width, this.layout.depth);
    gl.uniform3fv(uniform("uLightDir"), lighting.direction);
    gl.uniform3fv(uniform("uSun"), lighting.sun);
    gl.uniform3fv(uniform("uAmbient"), lighting.ambient);
    gl.uniform1f(uniform("uGlow"), lighting.glow);
    gl.uniform1f(uniform("uShadow"), lighting.shadow);
    gl.uniform2fv(uniform("uShadowOffset"), lighting.shadowOffset);
    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);
  }

  /** Orbits the middle of the city at the current yaw, far enough back for all of it to fit. */
  private placeCamera(aspect: number): Camera {
    const skyline = this.skyline!;
    const { width, depth } = this.layout;
    const height = Math.max(1, skyline.tallest) * FLOOR_HEIGHT;
    const target: Rgb = [width / 2, height * 0.3, depth / 2];
    const radius = 0.5 * Math.hypot(width, depth, height);
    const halfFov = Math.min(FOV_Y / 2, Math.atan(Math.tan(FOV_Y / 2) * aspect));
    const enclosing = (radius / Math.sin(halfFov)) * 1.02;
    const tan = Math.tan(FOV_Y / 2);
    const corners: Rgb[] = [];
    for (const x of [0, width]) {
      for (const y of [0, height]) for (const z of [0, depth]) corners.push([x, y, z]);
    }
    const at = (distance: number): Camera => {
      const eye: Rgb = [
        target[0] + distance * Math.cos(PITCH) * Math.sin(this.yaw),
        target[1] + distance * Math.sin(PITCH),
        target[2] + distance * Math.cos(PITCH) * Math.cos(this.yaw),
      ];
      const forward = normalize([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
      const right = normalize(cross(forward, [0, 1, 0]));
      return { eye, forward, right, up: cross(right, forward), aspect };
    };
    const fits = (camera: Camera) =>
      corners.every((corner) => {
        const v: Rgb = [corner[0] - camera.eye[0], corner[1] - camera.eye[1], corner[2] - camera.eye[2]];
        const depth = dot(v, camera.forward);
        return (
          depth > 0.5 &&
          Math.abs(dot(v, camera.right) / (depth * tan * aspect)) <= 0.94 &&
          Math.abs(dot(v, camera.up) / (depth * tan)) <= 0.94
        );
      });
    // The bounding sphere always fits; move in while the city's actual corners still do.
    let camera = at(enclosing);
    for (let factor = 0.97; factor > 0.3; factor -= 0.03) {
      const closer = at(enclosing * factor);
      if (!fits(closer)) break;
      camera = closer;
    }
    this.camera = camera;
    return camera;
  }

  /**
   * The course signs as seen from the camera of the last render, 0–1 across and down, nearest
   * first; ones behind the camera or off the canvas are left out.
   */
  signs(): { name: string; x: number; y: number }[] {
    const camera = this.camera;
    if (!camera) return [];
    const tan = Math.tan(FOV_Y / 2);
    return this.signAnchors
      .map(({ name, point }) => {
        const v: Rgb = [point[0] - camera.eye[0], point[1] - camera.eye[1], point[2] - camera.eye[2]];
        const depth = dot(v, camera.forward);
        const x = dot(v, camera.right) / (depth * tan * camera.aspect);
        const y = dot(v, camera.up) / (depth * tan);
        return { name, x: (x + 1) / 2, y: (1 - y) / 2, depth };
      })
      .filter((sign) => sign.depth > 0.5 && sign.x > 0 && sign.x < 1 && sign.y > 0 && sign.y < 1)
      .sort((a, b) => a.depth - b.depth);
  }

  /** The lot under a point on the canvas, given as -1…1 across and down. */
  pick(x: number, y: number): SkylineLot | null {
    const camera = this.camera;
    const skyline = this.skyline;
    if (!camera || !skyline) return null;
    const tan = Math.tan(FOV_Y / 2);
    const direction = normalize([
      camera.forward[0] + x * tan * camera.aspect * camera.right[0] - y * tan * camera.up[0],
      camera.forward[1] + x * tan * camera.aspect * camera.right[1] - y * tan * camera.up[1],
      camera.forward[2] + x * tan * camera.aspect * camera.right[2] - y * tan * camera.up[2],
    ]);
    let best: SkylineLot | null = null;
    let nearest = Infinity;
    for (const lot of skyline.lots) {
      const [x0, z0] = lotOrigin(this.layout, lot);
      const [cx, cz] = [x0 + 0.5, z0 + 0.5];
      const half = (lot.floors.length > 0 ? BUILDING_SIZE : 1) / 2;
      const top = TILE_HEIGHT + lot.floors.length * FLOOR_HEIGHT;
      const hit = rayBox(camera.eye, direction, [cx - half, 0, cz - half], [cx + half, top, cz + half]);
      if (hit !== null && hit < nearest) {
        nearest = hit;
        best = lot;
      }
    }
    return best;
  }

  dispose() {
    this.gl.deleteBuffer(this.buffer);
    this.gl.deleteProgram(this.program);
  }
}

function rayBox(origin: Rgb, direction: Rgb, min: Rgb, max: Rgb): number | null {
  let near = -Infinity;
  let far = Infinity;
  for (let axis = 0; axis < 3; axis++) {
    if (Math.abs(direction[axis]) < 1e-9) {
      if (origin[axis] < min[axis] || origin[axis] > max[axis]) return null;
      continue;
    }
    const a = (min[axis] - origin[axis]) / direction[axis];
    const b = (max[axis] - origin[axis]) / direction[axis];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far && far > 0 ? near : null;
}

/** Column-major perspective × look-at, as WebGL wants it. */
function viewProjection({ eye, forward, right, up, aspect }: Camera): Float32Array {
  const f = 1 / Math.tan(FOV_Y / 2);
  const near = 0.5;
  const far = 400;
  const view = [
    right[0],
    up[0],
    -forward[0],
    0,
    right[1],
    up[1],
    -forward[1],
    0,
    right[2],
    up[2],
    -forward[2],
    0,
    -dot(right, eye),
    -dot(up, eye),
    dot(forward, eye),
    1,
  ];
  const projection = [
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + near) / (near - far),
    -1,
    0,
    0,
    (2 * far * near) / (near - far),
    0,
  ];
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += projection[k * 4 + row] * view[column * 4 + k];
      out[column * 4 + row] = sum;
    }
  }
  return out;
}
