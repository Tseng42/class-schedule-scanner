import { accentHex } from "../../lib/theme";
import { CANVAS_FONT as FONT, canvasToBlob, shareOrDownloadImage } from "../share/shareImage";
import type { Skyline } from "./skylineData";
import { FLOOR_HEIGHT, SkylineScene, paleColor, parseColor } from "./skylineScene";

/** Instagram / TikTok story size, like the semester review's card. */
const WIDTH = 1080;
const HEIGHT = 1920;
/** Story apps cover roughly the top and bottom 250px with their own UI. */
const SAFE_TOP = 250;
const SIDE = 72;

export const NIGHT_TOP = "#0b1022";
export const NIGHT_BOTTOM = "#2a2f5c";

function shade([r, g, b]: [number, number, number], amount: number): string {
  return `rgb(${Math.round(r * amount * 255)} ${Math.round(g * amount * 255)} ${Math.round(b * amount * 255)})`;
}

/**
 * The city at a fixed angle with plain 2D drawing, for devices without WebGL:
 * each lot a diamond, each floor a block whose two near walls face the viewer.
 */
export function drawFlatCity(
  ctx: CanvasRenderingContext2D,
  skyline: Skyline,
  colors: string[],
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const slotColors = colors.map((color) => paleColor(parseColor(color)));
  const cos = Math.cos(Math.PI / 6);
  const sin = Math.sin(Math.PI / 6);
  const floorsHigh = Math.max(1, skyline.tallest) * FLOOR_HEIGHT;
  // Unscaled extent of the drawing: across is weeks + 7 lots, down is the same plus the tallest building.
  const spanX = (skyline.weeks + 7) * cos;
  const spanY = (skyline.weeks + 7) * sin + floorsHigh;
  const scale = Math.min(width / spanX, height / spanY);
  const originX = x + (width - spanX * scale) / 2 + 7 * cos * scale;
  const originY = y + (height - spanY * scale) / 2 + floorsHigh * scale;
  const point = (w: number, d: number, h: number): [number, number] => [
    originX + (w - d) * cos * scale,
    originY + (w + d) * sin * scale - h * scale,
  ];
  const polygon = (corners: [number, number][], fill: string) => {
    ctx.beginPath();
    corners.forEach(([px, py], index) => (index === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };

  // Far lots first, so nearer buildings cover them.
  const lots = [...skyline.lots].sort((a, b) => a.week + a.weekday - (b.week + b.weekday));
  for (const lot of lots) {
    const w0 = lot.week + 0.07;
    const d0 = lot.weekday + 0.07;
    const w1 = lot.week + 0.93;
    const d1 = lot.weekday + 0.93;
    polygon(
      [point(w0, d0, 0), point(w1, d0, 0), point(w1, d1, 0), point(w0, d1, 0)],
      lot.future ? "#a9adb8" : "#c9ccd3",
    );
    const b0w = lot.week + 0.18;
    const b0d = lot.weekday + 0.18;
    const b1w = lot.week + 0.82;
    const b1d = lot.weekday + 0.82;
    lot.floors.forEach((slot, floor) => {
      const color = slotColors[slot] ?? slotColors[0];
      const h0 = floor * FLOOR_HEIGHT;
      const h1 = h0 + FLOOR_HEIGHT;
      polygon([point(b1w, b0d, h0), point(b1w, b1d, h0), point(b1w, b1d, h1), point(b1w, b0d, h1)], shade(color, 0.55));
      polygon([point(b0w, b1d, h0), point(b1w, b1d, h0), point(b1w, b1d, h1), point(b0w, b1d, h1)], shade(color, 0.4));
      if (floor === lot.floors.length - 1) {
        polygon(
          [point(b0w, b0d, h1), point(b1w, b0d, h1), point(b1w, b1d, h1), point(b0w, b1d, h1)],
          shade(color, 0.85),
        );
      }
    });
  }
}

/** The shareable picture: the city at night (whatever the time) and its size. No dates, course names or attendance. */
export function renderSkylineCardCanvas(skyline: Skyline): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("這個瀏覽器不支援產生圖片");
  const colors = accentHex();

  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, NIGHT_TOP);
  sky.addColorStop(1, NIGHT_BOTTOM);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 96px ${FONT}`;
  ctx.fillText("我的學期城市", SIDE, SAFE_TOP);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText(`${skyline.weeks} 週 · 蓋了 ${skyline.totalFloors} 層樓`, SIDE, SAFE_TOP + 132);

  const cityTop = SAFE_TOP + 240;
  const cityHeight = HEIGHT - cityTop - 320;
  const city = document.createElement("canvas");
  city.width = WIDTH;
  city.height = cityHeight;
  const scene = SkylineScene.create(city, true);
  if (scene) {
    scene.setCity(skyline, colors);
    scene.render(10);
    ctx.drawImage(city, 0, cityTop);
    scene.dispose();
  } else {
    drawFlatCity(ctx, skyline, colors, SIDE, cityTop, WIDTH - SIDE * 2, cityHeight);
  }

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `700 28px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("一節課一層樓 · 課表掃描與上課提醒", WIDTH / 2, HEIGHT - 300);
  ctx.textAlign = "left";
  return canvas;
}

export async function shareSkylineCard(skyline: Skyline): Promise<void> {
  const blob = await canvasToBlob(renderSkylineCardCanvas(skyline));
  await shareOrDownloadImage(blob, `學期城市-${skyline.endKey}.png`, "我的學期城市");
}
