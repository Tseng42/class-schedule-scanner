import pixelFontUrl from "@fontsource/fusion-pixel-10px-proportional-tc/files/fusion-pixel-10px-proportional-tc-latin-400-normal.woff2?url";

/** Dots per row: the bitmap typeface is drawn on a 10-pixel grid. */
export const ROW_DOTS = 10;
const FAMILY = "BoardPixel";
/** Until the bitmap typeface is in, the system's Chinese font stands in, coarser at this size. */
const FALLBACK = '"PingFang TC", "Microsoft JhengHei", sans-serif';

let fontPromise: Promise<boolean> | null = null;

/** Loads the bitmap typeface once; resolves false when it can't be fetched (offline on first visit). */
export function loadBoardFont(): Promise<boolean> {
  if (!fontPromise) {
    if (typeof FontFace === "undefined") return Promise.resolve(false);
    const face = new FontFace(FAMILY, `url(${pixelFontUrl}) format("woff2")`);
    fontPromise = face.load().then(
      (loaded) => {
        document.fonts.add(loaded);
        return true;
      },
      () => {
        fontPromise = null; // Try again next time.
        return false;
      },
    );
  }
  return fontPromise;
}

/** 0 = off, 1 = white, 2 = the course's color. */
export type DotColor = 0 | 1 | 2;

export interface DotRow {
  /** Columns the text takes up. */
  width: number;
  /** Row-major, `width` × ROW_DOTS. */
  dots: Uint8Array;
}

/** Digits, colons and the like are lit white, words in the course's color, as on the reference board. */
function segments(text: string, digitsWhite: boolean): { text: string; color: DotColor }[] {
  if (!digitsWhite) return [{ text, color: 2 }];
  return text
    .split(/([\d:–~.-]+)/)
    .filter(Boolean)
    .map((part) => ({ text: part, color: /^[\d:–~.-]/.test(part) ? 1 : 2 }));
}

/** Drawn this many times larger, then read at the middle of each dot, so half-pixel edges don't blur a stroke. */
const SCALE = 4;
/** Font pixels above the baseline that the 10-pixel glyphs start at; one more row below takes descenders. */
const CAP_ROWS = ROW_DOTS - 1;

/** Text turned into lit dots: drawn on a canvas, then each dot read as on or off. */
export function rasterize(text: string, fontReady: boolean, digitsWhite = true): DotRow {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return { width: 0, dots: new Uint8Array(0) };
  const font = fontReady ? `${ROW_DOTS * SCALE}px ${FAMILY}` : `${(ROW_DOTS - 1) * SCALE}px ${FALLBACK}`;
  context.font = font;
  const metrics = context.measureText(text);
  // The bitmap face sits on whole font pixels below its baseline; the stand-in is simply centred.
  const baseline = fontReady
    ? Math.round(metrics.fontBoundingBoxAscent / SCALE) * SCALE
    : Math.round(metrics.fontBoundingBoxAscent);
  const top = fontReady ? baseline / SCALE - CAP_ROWS + 1 : 0;
  const parts = segments(text, digitsWhite).map((part) => ({
    ...part,
    width: Math.max(1, Math.round(context.measureText(part.text).width / SCALE)),
  }));
  const width = Math.max(
    1,
    parts.reduce((sum, part) => sum + part.width, 0),
  );
  const height = top + ROW_DOTS + 2;
  canvas.width = width * SCALE;
  canvas.height = height * SCALE;
  context.font = font;
  context.textBaseline = "alphabetic";
  context.fillStyle = "#fff";
  const dots = new Uint8Array(width * ROW_DOTS);
  let x = 0;
  for (const part of parts) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillText(part.text, x * SCALE, fontReady ? baseline : (ROW_DOTS - 2) * SCALE);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let column = x; column < Math.min(width, x + part.width); column++) {
      for (let row = 0; row < ROW_DOTS; row++) {
        const px = column * SCALE + SCALE / 2;
        const py = (top + row) * SCALE + SCALE / 2;
        if (pixels[(py * canvas.width + px) * 4 + 3] >= 128) dots[row * width + column] = part.color;
      }
    }
    x += part.width;
  }
  return { width, dots };
}

/** Blank columns between the end of a scrolling line and its start coming round again. */
export const LOOP_GAP = 16;

/** The color at a board column, with a line wider than the board running round in a loop. */
export function dotAt(line: DotRow, column: number, row: number, offset: number, columns: number): DotColor {
  if (line.width <= columns) {
    return column < line.width ? (line.dots[row * line.width + column] as DotColor) : 0;
  }
  const period = line.width + LOOP_GAP;
  const x = (((column + offset) % period) + period) % period;
  return x < line.width ? (line.dots[row * line.width + x] as DotColor) : 0;
}
