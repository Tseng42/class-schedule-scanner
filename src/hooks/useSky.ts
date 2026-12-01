import { useEffect, useMemo, useState } from "react";
import { skyLook, type SkyLook } from "../services/sky/sky";

/** The sky for this minute, or null when it's off. While it's on, the status bar takes its color. */
export function useSky(enabled: boolean): SkyLook | null {
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60000));

  useEffect(() => {
    if (!enabled) return;
    const update = () => setMinute(Math.floor(Date.now() / 60000));
    update();
    const timer = window.setInterval(update, 60000);
    // Timers stall while the page is hidden; catch up on return.
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [enabled]);

  const look = useMemo(() => (enabled ? skyLook(new Date(minute * 60000)) : null), [enabled, minute]);

  useEffect(() => {
    if (!look) return;
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const before = metas.map((meta) => meta.content);
    for (const meta of metas) meta.content = meta.media.includes("dark") ? look.dark[0] : look.light[0];
    return () => metas.forEach((meta, index) => (meta.content = before[index]));
  }, [look]);

  return look;
}
