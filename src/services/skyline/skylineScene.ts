import type { Skyline, SkylineLot } from "./skylineData";

/** One floor of a building, in world units; a lot is 1 × 1. */
export const FLOOR_HEIGHT = 0.32;
const TILE_HEIGHT = 0.05;
const TILE_SIZE = 0.86;
const BUILDING_SIZE = 0.64;
/** Camera tilt above the ground, in radians. */
const PITCH = 0.62;
const FOV_Y = (34 * Math.PI) / 180;

const TILE_COLOR: Rgb = [0.17, 0.2, 0.27];
const FUTURE_TILE_COLOR: Rgb = [0.12, 0.14, 0.2];
const GROUND_COLOR: Rgb = [0.09, 0.11, 0.16];

type Rgb = [number, number, number];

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
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vLocal;
varying float vKind;
varying float vSeed;
void main() {
  vec3 position = aPosition;
  if (aKind > 0.5) {
    float rise = clamp((uTime - aDelay) / 0.45, 0.0, 1.0);
    rise = 1.0 - pow(1.0 - rise, 3.0);
    position.y = ${TILE_HEIGHT.toFixed(3)} + (position.y - ${TILE_HEIGHT.toFixed(3)}) * rise;
  }
  vNormal = aNormal;
  vColor = aColor;
  vLocal = aLocal;
  vKind = aKind;
  vSeed = aSeed;
  gl_Position = uViewProjection * vec4(position, 1.0);
}`;

/** Moonlit walls with a few lit windows on each floor; roofs and lots are plain. */
const FRAGMENT = `
precision mediump float;
varying vec3 vNormal;
varying vec3 vColor;
varying vec2 vLocal;
varying float vKind;
varying float vSeed;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  vec3 light = normalize(vec3(-0.45, 0.8, 0.35));
  float diffuse = max(dot(normalize(vNormal), light), 0.0);
  vec3 color = vColor * (0.42 + 0.58 * diffuse);
  if (vKind > 0.5 && vKind < 1.5) {
    color = vColor * (0.32 + 0.4 * diffuse);
    float column = floor(vLocal.x * 3.0);
    vec2 cell = vec2(fract(vLocal.x * 3.0), vLocal.y);
    bool window = cell.x > 0.24 && cell.x < 0.76 && cell.y > 0.28 && cell.y < 0.76;
    if (window) {
      float lit = hash(vSeed * 17.0 + column * 3.1);
      color = lit > 0.42 ? mix(vec3(1.0, 0.86, 0.55), vColor, 0.25) : vColor * 0.16;
    }
  }
  gl_FragColor = vec4(color, 1.0);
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

/** Pushes the six faces of a box; `local.y` runs 0–1 up a floor so the shader can place windows. */
function pushBox(
  out: number[],
  [x0, y0, z0]: Rgb,
  [x1, y1, z1]: Rgb,
  color: Rgb,
  kind: number,
  delay: number,
  seed: number,
) {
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
    const faceKind = kind === 1 && !side ? 2 : kind;
    const locals: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    for (const index of [0, 1, 2, 0, 2, 3]) {
      out.push(...corners[index], ...normal, ...color, ...locals[index], faceKind, delay, seed + face * 0.37);
    }
  });
}

function lotCenter(lot: SkylineLot): [number, number] {
  return [lot.week + 0.5, lot.weekday + 0.5];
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

/** The city drawn with WebGL: lots on a dark ground, buildings rising floor by floor. */
export class SkylineScene {
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;
  private readonly buffer: WebGLBuffer;
  private vertexCount = 0;
  private skyline: Skyline | null = null;
  private camera: Camera | null = null;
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

  setCity(skyline: Skyline, colors: string[]) {
    this.skyline = skyline;
    const slotColors = colors.map(parseColor);
    const data: number[] = [];
    const width = skyline.weeks;
    pushBox(data, [-0.4, -0.25, -0.4], [width + 0.4, 0, 7.4], GROUND_COLOR, 0, 0, 0);
    for (const lot of skyline.lots) {
      const [cx, cz] = lotCenter(lot);
      const half = TILE_SIZE / 2;
      const tile = lot.future ? FUTURE_TILE_COLOR : TILE_COLOR;
      pushBox(data, [cx - half, 0, cz - half], [cx + half, TILE_HEIGHT, cz + half], tile, 0, 0, 0);
      const delay = (lot.week / Math.max(1, width)) * 0.75 + lot.weekday * 0.015;
      const b = BUILDING_SIZE / 2;
      lot.floors.forEach((slot, floor) => {
        const bottom = TILE_HEIGHT + floor * FLOOR_HEIGHT;
        pushBox(
          data,
          [cx - b, bottom, cz - b],
          [cx + b, bottom + FLOOR_HEIGHT, cz + b],
          slotColors[slot] ?? slotColors[0],
          1,
          delay,
          lot.week * 7 + lot.weekday + floor * 101,
        );
      });
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    this.vertexCount = data.length / STRIDE;
  }

  /** Draws the city with buildings risen `time` of the way (0 → 1.2 covers every delay). */
  render(time: number) {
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
    gl.uniformMatrix4fv(gl.getUniformLocation(this.program, "uViewProjection"), false, viewProjection(camera));
    gl.uniform1f(gl.getUniformLocation(this.program, "uTime"), time);
    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);
  }

  /** Orbits the middle of the city at the current yaw, far enough back for all of it to fit. */
  private placeCamera(aspect: number): Camera {
    const skyline = this.skyline!;
    const height = Math.max(1, skyline.tallest) * FLOOR_HEIGHT;
    const target: Rgb = [skyline.weeks / 2, height * 0.3, 3.5];
    const radius = 0.5 * Math.hypot(skyline.weeks + 0.8, 7.8, height);
    const halfFov = Math.min(FOV_Y / 2, Math.atan(Math.tan(FOV_Y / 2) * aspect));
    const enclosing = (radius / Math.sin(halfFov)) * 1.02;
    const tan = Math.tan(FOV_Y / 2);
    const corners: Rgb[] = [];
    for (const x of [-0.4, skyline.weeks + 0.4]) {
      for (const y of [0, height]) for (const z of [-0.4, 7.4]) corners.push([x, y, z]);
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
      const [cx, cz] = lotCenter(lot);
      const half = (lot.floors.length > 0 ? BUILDING_SIZE : TILE_SIZE) / 2;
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
