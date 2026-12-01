import type { BadgeId } from "./achievements";
import { BADGE_ART } from "./badgeArt";

/*
 * 成就徽章 as struck-metal medals. A medal's relief is worked out once as a normal map, then a small
 * WebGL shader lights it, so moving the light only costs a redraw. All medals share one WebGL context
 * and are copied onto ordinary canvases, because browsers allow only a few contexts per page.
 *
 * The face is frosted with a polished crescent and a polished picture. Higher levels carry more work:
 * 銅 a plain rim, 銀 a second ring, 金 a laurel border and engine-turned lines on the crescent.
 */

export type MedalMetal = "bronze" | "silver" | "gold";

export interface MedalMap {
  size: number;
  /** Per pixel: normal x, normal y, roughness, shade. */
  pixels: Uint8Array;
  metal: MedalMetal;
}

export interface Light {
  x: number;
  y: number;
}

export const RESTING_LIGHT: Light = { x: -0.4, y: 0.5 };

const FACE = 0.8;
const ART_RADIUS = 0.5;

function smooth(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Box-blurs in place, twice, to round off the drawn edges into bevels. */
function blur(values: Float32Array, size: number, radius: number): void {
  const line = new Float32Array(size);
  const pass = (start: number, step: number) => {
    let sum = 0;
    for (let i = -radius; i <= radius; i += 1) sum += values[start + Math.min(size - 1, Math.max(0, i)) * step];
    for (let i = 0; i < size; i += 1) {
      line[i] = sum / (radius * 2 + 1);
      sum += values[start + Math.min(size - 1, i + radius + 1) * step] - values[start + Math.max(0, i - radius) * step];
    }
    for (let i = 0; i < size; i += 1) values[start + i * step] = line[i];
  };
  for (let round = 0; round < 2; round += 1) {
    for (let row = 0; row < size; row += 1) pass(row * size, 1);
    for (let column = 0; column < size; column += 1) pass(column, size);
  }
}

function drawArt(context: CanvasRenderingContext2D, size: number, id: BadgeId, metal: MedalMetal): void {
  context.fillStyle = "#000";
  context.fillRect(0, 0, size, size);
  context.lineCap = "round";
  context.lineJoin = "round";
  if (metal === "gold") {
    context.save();
    context.translate(size / 2, size / 2);
    context.scale(size / 2, size / 2);
    context.fillStyle = "#999";
    for (const side of [-1, 1]) {
      for (let leaf = 0; leaf < 12; leaf += 1) {
        // From the bottom up each side, in pairs either side of the stem, leaving the top open.
        const angle = Math.PI / 2 + side * (0.16 + leaf * 0.2);
        for (const [radius, lean] of [
          [0.735, 0.5],
          [0.655, -0.5],
        ]) {
          context.beginPath();
          context.ellipse(
            Math.cos(angle) * radius,
            Math.sin(angle) * radius,
            0.072,
            0.024,
            angle + side * (Math.PI / 2 - lean),
            0,
            Math.PI * 2,
          );
          context.fill();
        }
      }
    }
    context.restore();
  }
  const scale = (size * ART_RADIUS) / 100;
  context.translate(size / 2 - 50 * scale, size / 2 - 50 * scale);
  context.scale(scale, scale);
  for (const { d, stroke, height = 1 } of BADGE_ART[id]) {
    const path = new Path2D(d);
    const level = Math.round(height * 255);
    const color = `rgb(${level},${level},${level})`;
    if (stroke) {
      context.strokeStyle = color;
      context.lineWidth = stroke;
      context.stroke(path);
    } else {
      context.fillStyle = color;
      context.fill(path);
    }
  }
}

/** A repeatable speckle for the frosted field. */
function speckle(x: number, y: number): number {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value) - 0.5;
}

export function createMedalMap(id: BadgeId, metal: MedalMetal, size: number): MedalMap | null {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  drawArt(context, size, id, metal);
  const drawn = context.getImageData(0, 0, size, size).data;

  const art = new Float32Array(size * size);
  for (let i = 0; i < art.length; i += 1) art[i] = drawn[i * 4] / 255;
  const polished = art.slice();
  blur(art, size, Math.max(1, Math.round(size * 0.006)));

  const height = new Float32Array(size * size);
  const mirror = new Float32Array(size * size);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const x = ((column + 0.5) / size) * 2 - 1;
      const y = 1 - ((row + 0.5) / size) * 2;
      const r = Math.hypot(x, y);
      const at = row * size + column;
      const face = smooth(FACE + 0.02, FACE - 0.01, r);
      let value = 0.07 * smooth(0.985, 0.93, r) * smooth(FACE, FACE + 0.04, r);
      if (metal !== "bronze") value += 0.022 * smooth(0.79, 0.775, r) * smooth(0.755, 0.77, r);
      // The crescent is what's left of the face outside a smaller, off-center disc.
      const fromDisc = Math.hypot(x - 0.16, y - 0.18) - 0.71;
      const crescent = face * smooth(-0.012, 0.012, fromDisc);
      mirror[at] = crescent;
      value += 0.026 * face * (1 - crescent);
      if (metal === "gold") value += crescent * 0.0022 * Math.sin(fromDisc * 150);
      height[at] = value + 0.07 * art[at];
    }
  }

  const pixels = new Uint8Array(size * size * 4);
  const reach = 2 / size;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const at = row * size + column;
      const left = height[row * size + Math.max(0, column - 1)];
      const right = height[row * size + Math.min(size - 1, column + 1)];
      const above = height[Math.max(0, row - 1) * size + column];
      const below = height[Math.min(size - 1, row + 1) * size + column];
      let nx = -(right - left) / (reach * 2);
      let ny = -(above - below) / (reach * 2);
      const r = Math.hypot(((column + 0.5) / size) * 2 - 1, ((row + 0.5) / size) * 2 - 1);
      const frosted = r < FACE ? (1 - mirror[at]) * (1 - Math.min(1, polished[at] * 2)) : 0;
      nx += speckle(column, row) * 0.5 * frosted;
      ny += speckle(column + 37, row + 11) * 0.5 * frosted;
      const length = Math.hypot(nx, ny, 1.5);
      const shade = 1 - Math.min(0.4, Math.max(0, (height[Math.max(0, row - 2) * size + column] - height[at]) * 9));
      pixels[at * 4] = Math.round((nx / length) * 127 + 128);
      pixels[at * 4 + 1] = Math.round((ny / length) * 127 + 128);
      pixels[at * 4 + 2] = Math.round((0.12 + frosted * 0.75) * 255);
      pixels[at * 4 + 3] = Math.round(shade * 255);
    }
  }
  return { size, pixels, metal };
}

const VERTEX = `
attribute vec2 corner;
varying vec2 spot;
void main() { spot = corner; gl_Position = vec4(corner, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;
varying vec2 spot;
uniform sampler2D relief;
uniform vec2 light;
uniform vec3 bright;
uniform vec3 deep;
void main() {
  float r = length(spot);
  vec4 texel = texture2D(relief, vec2(spot.x, -spot.y) * 0.5 + 0.5);
  vec2 slope = (texel.rg * 255.0 - 128.0) / 127.0;
  float rough = texel.b;
  vec3 n = vec3(slope, sqrt(max(0.02, 1.0 - dot(slope, slope))));
  // The bow of the face and the light's direction both shift what the metal reflects.
  n = normalize(n + vec3(spot * 0.22 - light * 0.28, 0.0));
  vec3 reflected = reflect(vec3(0.0, 0.0, -1.0), n);
  float room = mix(0.2, 1.05, smoothstep(0.3, 0.7, 0.5 + 0.5 * reflected.y));
  room += 0.75 * smoothstep(0.07, 0.0, abs(reflected.y - 0.12 - 0.3 * reflected.x));
  room += 0.45 * smoothstep(0.09, 0.0, abs(reflected.x + 0.45));
  room = mix(room, 0.74 + 0.3 * n.y + 0.2 * n.x * light.x, rough * 0.75);
  vec3 halfway = normalize(normalize(vec3(light * 1.1, 1.0)) + vec3(0.0, 0.0, 1.0));
  float spark = pow(max(dot(n, halfway), 0.0), mix(80.0, 10.0, rough)) * mix(1.3, 0.4, rough);
  vec3 color = (mix(deep, bright, clamp(room, 0.0, 1.0)) + max(room - 1.0, 0.0) * 0.5 + spark * mix(bright, vec3(1.0), 0.5)) * texel.a;
  // Single grains of the frosting catch the light as it moves.
  float grain = pow(max(dot(normalize(vec3(slope * 1.6, 1.0)), normalize(vec3(light * 0.6, 1.0))), 0.0), 60.0);
  color += bright * grain * step(0.6, rough) * 0.35;
  float inside = smoothstep(1.0, 0.985, r);
  gl_FragColor = vec4(color * inside, inside);
}`;

const METALS: Record<MedalMetal, { bright: [number, number, number]; deep: [number, number, number] }> = {
  bronze: { bright: [1, 0.74, 0.52], deep: [0.26, 0.11, 0.05] },
  silver: { bright: [0.97, 0.98, 1], deep: [0.2, 0.23, 0.28] },
  gold: { bright: [1, 0.88, 0.46], deep: [0.4, 0.22, 0.02] },
};

interface Renderer {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  uniform: (name: string) => WebGLUniformLocation | null;
  /** The map whose texture is loaded, so dragging doesn't upload it again every frame. */
  loaded: MedalMap | null;
}

let renderer: Renderer | null = null;

function createRenderer(): Renderer | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
  return { canvas, gl, uniform: (name) => gl.getUniformLocation(program, name), loaded: null };
}

/** Draws a lit medal over the whole canvas. False when the device can't, so the caller can show the plain one. */
export function drawMedal(target: HTMLCanvasElement, map: MedalMap, light: Light): boolean {
  if (!renderer || renderer.gl.isContextLost()) renderer = createRenderer();
  const context = target.getContext("2d");
  if (!renderer || !context) return false;
  const { canvas, gl, uniform } = renderer;
  const size = map.size;
  if (canvas.width !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  gl.viewport(0, 0, size, size);
  if (renderer.loaded !== map) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, map.pixels);
    renderer.loaded = map;
  }
  gl.uniform2f(uniform("light"), light.x, light.y);
  gl.uniform3f(uniform("bright"), ...METALS[map.metal].bright);
  gl.uniform3f(uniform("deep"), ...METALS[map.metal].deep);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (target.width !== size) {
    target.width = size;
    target.height = size;
  }
  context.clearRect(0, 0, size, size);
  context.drawImage(canvas, 0, 0);
  return true;
}
