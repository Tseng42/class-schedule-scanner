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

  return (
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
}
