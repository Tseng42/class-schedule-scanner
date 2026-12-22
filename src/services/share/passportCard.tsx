import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { PostmarkArt } from "../../components/SemesterPassport";
import { formatDateRange } from "../../lib/formatDate";
import {
  COLLAGE_PAPER,
  COLLAGE_RED,
  GRAIN,
  SCRIBBLE,
  citySnapshot,
  hash,
  inkOf,
  stampOpacity,
  stampTilt,
} from "../../lib/passportArt";
import type { Passport, PassportPage, PassportStamp } from "../passport/passportData";
import { parseDateKey } from "../scheduling/dateKey";
import { mondayOf } from "../scheduling/weekLayout";
import type { Skyline } from "../skyline/skylineData";
import { CANVAS_FONT, canvasToBlob, shareOrDownloadImage, truncateToWidth } from "./shareImage";

export { shareOrDownloadImage };

/*
 * 學期護照 saved as a picture: one 9:16 collage after the cover (torn title strip, red circle with the
 * city cut out, postmarks from every course scattered around it, red-pen counts), sized for a story.
 * Course names and dates are on it; 遲到 and 公假 are not, so every stamp is printed as a plain one.
 */

const WIDTH = 1080;
const HEIGHT = 1920;
/** Postmarks on the picture: the newest few of each course, at most this many in all. */
const MOST_STAMPS = 12;
const PER_COURSE = 2;
/** Where they land, around the red circle: x, y of the stamp's middle and its width, in px. */
const SLOTS: [number, number, number][] = [
  [175, 720, 250],
  [905, 700, 270],
  [140, 1010, 230],
  [945, 990, 240],
  [205, 1290, 260],
  [880, 1280, 250],
  [400, 660, 210],
  [690, 1395, 220],
  [365, 1400, 215],
  [640, 640, 205],
  [110, 1530, 200],
  [975, 1530, 205],
];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("圖片產生失敗"));
    image.src = src;
  });
}

/** A postmark as a picture of its own, its SVG drawn by the same component the pages use. */
function stampImage(stamp: PassportStamp, page: PassportPage, courseInk: string, week: number) {
  // Rendered with the React already loaded rather than the server renderer, which would add ~190 kB.
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() =>
    root.render(<PostmarkArt stamp={stamp} page={page} courseInk={courseInk} week={week} standalone />),
  );
  const markup = host.innerHTML;
  root.unmount();
  return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
}

/** A torn-edged strip: straight-ish edges nudged in and out a little. */
function tornRect(ctx: CanvasRenderingContext2D, seed: string, x: number, y: number, w: number, h: number, jag: number) {
  const steps = 22;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) ctx.lineTo(x + (w * i) / steps, y + hash(seed, i) * jag);
  for (let i = 0; i <= steps / 4; i++) ctx.lineTo(x + w - hash(seed, 100 + i) * jag, y + (h * i * 4) / steps);
  for (let i = steps; i >= 0; i--) ctx.lineTo(x + (w * i) / steps, y + h - hash(seed, 200 + i) * jag);
  for (let i = steps / 4; i >= 0; i--) ctx.lineTo(x + hash(seed, 300 + i) * jag, y + (h * i * 4) / steps);
  ctx.closePath();
}

function scribble(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, tilt: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.font = `700 ${size}px ${SCRIBBLE}`;
  ctx.fillStyle = COLLAGE_RED;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function penArrow(ctx: CanvasRenderingContext2D, points: number[], head: number[]) {
  ctx.save();
  ctx.strokeStyle = COLLAGE_RED;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  ctx.bezierCurveTo(points[2], points[3], points[4], points[5], points[6], points[7]);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(head[0], head[1]);
  ctx.lineTo(head[2], head[3]);
  ctx.lineTo(head[4], head[5]);
  ctx.stroke();
  ctx.restore();
}

/** Draws the picture and returns it as a PNG. */
export async function makePassportCard(passport: Passport, skyline: Skyline | null | undefined, colors: string[]): Promise<Blob> {
  // The handwriting face is a web font; make sure it's in before drawing with it.
  await Promise.all([document.fonts.load(`700 60px ${SCRIBBLE}`), document.fonts.ready]).catch(() => undefined);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("圖片產生失敗");

  // Paper with grain.
  ctx.fillStyle = COLLAGE_PAPER;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const grainSrc = /url\("(.*)"\)/.exec(GRAIN)?.[1];
  if (grainSrc) {
    const grain = await loadImage(grainSrc).catch(() => null);
    const pattern = grain && ctx.createPattern(grain, "repeat");
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  // Newspaper and graph-paper scraps along the top.
  ctx.save();
  tornRect(ctx, "news", -20, 0, 640, 170, 30);
  ctx.clip();
  ctx.fillStyle = "#d3d0c8";
  ctx.fillRect(-20, 0, 660, 200);
  ctx.strokeStyle = "rgb(60 60 60 / 0.28)";
  ctx.lineWidth = 2;
  for (let y = 14; y < 200; y += 14) {
    ctx.beginPath();
    ctx.moveTo(-20, y);
    ctx.lineTo(640, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  tornRect(ctx, "grid", 560, 0, 540, 130, 26);
  ctx.clip();
  ctx.fillStyle = "#f2f0ea";
  ctx.fillRect(560, 0, 540, 160);
  ctx.strokeStyle = "rgb(90 90 90 / 0.25)";
  ctx.lineWidth = 2;
  for (let v = 560; v < 1100; v += 22) {
    ctx.beginPath();
    ctx.moveTo(v, 0);
    ctx.lineTo(v, 160);
    ctx.stroke();
  }
  for (let h = 0; h < 160; h += 22) {
    ctx.beginPath();
    ctx.moveTo(560, h);
    ctx.lineTo(1100, h);
    ctx.stroke();
  }
  ctx.restore();

  // Title on a torn white strip, circled in pen, with red notes. Kept below the story's top bar.
  scribble(ctx, "my semester in stamps", 110, 320, 52, -3);
  ctx.save();
  ctx.translate(70, 360);
  ctx.rotate((-2 * Math.PI) / 180);
  ctx.shadowColor = "rgb(0 0 0 / 0.15)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  tornRect(ctx, "title", 0, 0, 820, 160, 14);
  ctx.fillStyle = "#f8f7f3";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#3a3a3a";
  ctx.font = `900 112px ${CANVAS_FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.letterSpacing = "14px";
  ctx.fillText("學期護照", 80, 84);
  ctx.letterSpacing = "0px";
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = "#1f1f1f";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(470, 470);
  ctx.bezierCurveTo(420, 330, 1000, 300, 1020, 400);
  ctx.bezierCurveTo(1040, 500, 860, 560, 640, 556);
  ctx.bezierCurveTo(470, 552, 390, 500, 420, 420);
  ctx.stroke();
  ctx.restore();
  scribble(ctx, "Semester Passport", 600, 640, 64, -4);

  // The red circle with the city cut out in front of it.
  ctx.save();
  ctx.beginPath();
  ctx.arc(WIDTH / 2, 1030, 390, 0, Math.PI * 2);
  ctx.fillStyle = COLLAGE_RED;
  ctx.fill();
  ctx.restore();
  if (skyline && skyline.totalFloors > 0) {
    const city = citySnapshot(skyline, 1100, 825);
    const image = city && (await loadImage(city).catch(() => null));
    if (image) {
      ctx.save();
      ctx.filter = "grayscale(0.75) contrast(1.08)";
      ctx.shadowColor = "rgb(0 0 0 / 0.28)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 14;
      ctx.drawImage(image, -10, 700, 1100, 825);
      ctx.restore();
    }
  }

  // Postmarks: the newest few of every course, scattered round the circle, all printed plain.
  const firstMonday = mondayOf(parseDateKey(passport.startKey)).getTime();
  const weekOf = (dateKey: string) => Math.floor((parseDateKey(dateKey).getTime() - firstMonday) / (7 * 86400000)) + 1;
  const picks: { page: PassportPage; stamp: PassportStamp }[] = [];
  for (let round = 0; round < PER_COURSE; round++) {
    for (const page of passport.pages) {
      const stamp = page.stamps[page.stamps.length - 1 - round];
      if (stamp) picks.push({ page, stamp: { ...stamp, status: "present" } });
    }
  }
  const stamps = await Promise.all(
    picks.slice(0, MOST_STAMPS).map(async ({ page, stamp }) => ({
      page,
      stamp,
      image: await stampImage(stamp, page, inkOf(colors[page.colorIndex] ?? colors[0]), weekOf(stamp.dateKey)).catch(
        () => null,
      ),
    })),
  );
  stamps.forEach(({ page, stamp, image }, index) => {
    if (!image) return;
    const [x, y, size] = SLOTS[index];
    const key = `${page.courseId}|${stamp.dateKey}|${stamp.startTime}`;
    ctx.save();
    ctx.globalAlpha = stampOpacity(key);
    ctx.translate(x, y);
    ctx.rotate((stampTilt(stamp, key) * Math.PI) / 180);
    // The circle is the left 100 of the SVG's 180 units.
    ctx.drawImage(image, -size / 2, -size / 2, size * 1.8, size);
    ctx.restore();
  });

  // The latest class as a boarding pass.
  const latest = passport.pages
    .flatMap((page) => page.stamps.map((stamp) => ({ page, stamp })))
    .sort((a, b) => `${b.stamp.dateKey}${b.stamp.startTime}`.localeCompare(`${a.stamp.dateKey}${a.stamp.startTime}`))[0];
  if (latest) {
    ctx.save();
    ctx.translate(600, 1440);
    ctx.rotate((5 * Math.PI) / 180);
    ctx.shadowColor = "rgb(0 0 0 / 0.3)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 10;
    ctx.beginPath();
    ctx.roundRect(0, 0, 420, 150, 22);
    ctx.fillStyle = "#151515";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "rgb(255 255 255 / 0.6)";
    ctx.font = `italic 900 22px "Ticket", ${CANVAS_FONT}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText("BOARDING PASS", 30, 44);
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 40px ${CANVAS_FONT}`;
    ctx.fillText(truncateToWidth(ctx, latest.page.name, 360), 30, 94);
    ctx.fillStyle = "rgb(255 255 255 / 0.75)";
    ctx.font = `italic 700 24px "Ticket", ${CANVAS_FONT}`;
    ctx.fillText(`${latest.stamp.dateKey.replaceAll("-", ".")} · ${latest.stamp.startTime}`, 30, 130);
    ctx.restore();
  }

  // Red-pen counts, and the semester underneath, all above the story's bottom bar.
  scribble(ctx, `${passport.totalStamps} stamps!`, 70, 1535, 92, -6);
  penArrow(ctx, [250, 1445, 210, 1400, 250, 1355, 330, 1320], [300, 1310, 335, 1320, 318, 1352]);
  scribble(ctx, `${Math.round(passport.totalMinutes / 60)} hrs of class`, 90, 1615, 70, -3);
  ctx.fillStyle = "#555555";
  ctx.font = `700 30px ${CANVAS_FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(`${formatDateRange(passport.startKey, passport.endKey)} · ${passport.pages.length} 門課`, WIDTH / 2, 1672);

  return canvasToBlob(canvas);
}
