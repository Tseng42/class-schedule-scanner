import { useEffect, useRef, useState, type PointerEvent } from "react";
import { accentHex } from "../lib/theme";
import type { Skyline, SkylineLot } from "../services/skyline/skylineData";
import { drawFlatCity } from "../services/skyline/skylineCard";
import { NIGHT_LIGHT, SkylineScene, type CityLight } from "../services/skyline/skylineScene";

interface SkylineViewProps {
  skyline: Skyline;
  /** Lets a finger turn the city and tap a building. */
  interactive?: boolean;
  onPick?: (lot: SkylineLot | null) => void;
  /** Turns the city by this much when it changes (the ‹ › buttons). */
  turn?: number;
  /** Told when the device can't draw WebGL and the city is a flat picture that can't turn. */
  onFlat?: () => void;
  /** Where the sun is; night when left out. */
  light?: CityLight;
  className?: string;
}

/**
 * The course signs over the city, after the user's reference: a black board with the course name in
 * white on a thin post. Nearest first; one that would cover another is left out.
 */
function drawSigns(overlay: HTMLCanvasElement, signs: { name: string; x: number; y: number }[]) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(overlay.clientWidth * ratio));
  const height = Math.max(1, Math.round(overlay.clientHeight * ratio));
  // Resizing clears and reallocates, so only when the size changed (this runs every traffic frame).
  if (overlay.width !== width) overlay.width = width;
  if (overlay.height !== height) overlay.height = height;
  const ctx = overlay.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, overlay.clientWidth, overlay.clientHeight);
  ctx.font = `900 11px ${getComputedStyle(overlay).fontFamily}`;
  ctx.textBaseline = "middle";
  const placed: [number, number, number, number][] = [];
  for (const sign of signs) {
    const label = sign.name.length > 8 ? `${sign.name.slice(0, 7)}…` : sign.name;
    const boxWidth = ctx.measureText(label).width + 14;
    const boxHeight = 20;
    const x = sign.x * overlay.clientWidth;
    const y = sign.y * overlay.clientHeight;
    // Raise it on a taller post when another sign is in the way; give up after a few tries.
    const overlaps = (box: [number, number, number, number]) =>
      placed.some(([bx, by, bw, bh]) => box[0] < bx + bw + 4 && bx < box[0] + box[2] + 4 && box[1] < by + bh + 4 && by < box[1] + box[3] + 4);
    let post = 14;
    let box: [number, number, number, number] = [x - boxWidth / 2, y - post - boxHeight, boxWidth, boxHeight];
    while (overlaps(box) && post < 14 + 3 * (boxHeight + 6)) {
      post += boxHeight + 6;
      box = [x - boxWidth / 2, y - post - boxHeight, boxWidth, boxHeight];
    }
    if (overlaps(box)) continue;
    placed.push(box);
    ctx.strokeStyle = "#202022";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - post);
    ctx.stroke();
    ctx.fillStyle = "#202022";
    ctx.fillRect(...box);
    // A faint light edge keeps the board apart from a night sky.
    ctx.strokeStyle = "rgb(247 244 236 / 0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(box[0] + 0.5, box[1] + 0.5, box[2] - 1, box[3] - 1);
    ctx.fillStyle = "#f7f4ec";
    ctx.textAlign = "center";
    ctx.fillText(label, x, box[1] + boxHeight / 2 + 0.5);
  }
}

/** Long enough for every building to finish rising. */
const RISE_SECONDS = 1.3;
/** Radians per CSS pixel dragged. */
const DRAG_SPEED = 0.008;
/** A press that moves less than this is a tap. */
const TAP_SLOP = 8;

function prefersStill(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The semester's city in WebGL, rising once when shown; a flat drawing where WebGL isn't available. */
export function SkylineView({
  skyline,
  interactive = false,
  onPick,
  turn = 0,
  onFlat,
  light = NIGHT_LIGHT,
  className = "",
}: SkylineViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const signsRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<SkylineScene | null>(null);
  const drawRef = useRef<() => void>(() => {});
  const dragRef = useRef<{ id: number; x: number; startX: number; startY: number; moved: boolean } | null>(null);
  const [flat, setFlat] = useState(false);
  const onFlatRef = useRef(onFlat);
  onFlatRef.current = onFlat;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const colors = accentHex();
    const scene = SkylineScene.create(canvas);
    sceneRef.current = scene;
    let frame = 0;
    let startedAt = prefersStill() ? -Infinity : performance.now();
    let progress = 0;
    let clock = 0;
    // Cars and people drive round only in the full-screen city, and not with reduced motion.
    const traffic = interactive && !prefersStill();

    const fit = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    };

    if (!scene) {
      setFlat(true);
      onFlatRef.current?.();
      const drawFlat = () => {
        fit();
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawFlatCity(ctx, skyline, colors, 0, 0, canvas.width, canvas.height);
      };
      drawFlat();
      const observer = new ResizeObserver(drawFlat);
      observer.observe(canvas);
      return () => observer.disconnect();
    }

    scene.setLight(light);
    scene.setCity(skyline, colors);
    const draw = () => {
      scene.render(progress, clock);
      // Signs go up once the buildings have.
      const overlay = signsRef.current;
      if (overlay) drawSigns(overlay, progress >= RISE_SECONDS ? scene.signs() : []);
    };
    drawRef.current = draw;
    const tick = (time: number) => {
      progress = Math.min(RISE_SECONDS, (time - startedAt) / 1000);
      clock = time / 1000;
      draw();
      if (progress < RISE_SECONDS || traffic) frame = requestAnimationFrame(tick);
    };
    fit();
    if (startedAt === -Infinity) {
      progress = RISE_SECONDS;
      draw();
    } else {
      frame = requestAnimationFrame(tick);
    }
    const observer = new ResizeObserver(() => {
      fit();
      draw();
    });
    observer.observe(canvas);
    const restart = () => {
      // Hidden tabs skip frames; once back, just show the city risen.
      if (document.visibilityState === "visible" && progress < RISE_SECONDS) {
        startedAt = -Infinity;
        progress = RISE_SECONDS;
        draw();
      }
    };
    document.addEventListener("visibilitychange", restart);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", restart);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [skyline, light, interactive]);

  // The ‹ › buttons turn by a quarter step each press.
  const lastTurn = useRef(turn);
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || turn === lastTurn.current) return;
    scene.yaw += (turn - lastTurn.current) * (Math.PI / 6);
    lastTurn.current = turn;
    drawRef.current();
  }, [turn]);

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    const scene = sceneRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > TAP_SLOP) drag.moved = true;
    if (!scene || !drag.moved) return;
    scene.yaw -= (event.clientX - drag.x) * DRAG_SPEED;
    drag.x = event.clientX;
    drawRef.current();
  };

  const handlePointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.id !== event.pointerId || drag.moved) return;
    const scene = sceneRef.current;
    if (!scene) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 2 - 1;
    const y = ((event.clientY - box.top) / box.height) * 2 - 1;
    onPick?.(scene.pick(x, y));
  };

  const view = (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-flat={flat || undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => (dragRef.current = null)}
      className={`block size-full ${interactive && !flat ? "cursor-grab touch-none active:cursor-grabbing" : ""} ${className}`}
    />
  );
  // Course signs only in the full-screen city; the small pictures stay uncluttered.
  if (!interactive || flat) return view;
  return (
    <div className="relative size-full">
      {view}
      <canvas ref={signsRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
    </div>
  );
}
