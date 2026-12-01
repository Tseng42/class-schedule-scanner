import { useCallback, useEffect, useState } from "react";
import { isMorphing } from "../lib/expandTransition";
import { byLevel } from "../services/achievements/achievements";

/** Badges not awarded yet. Kept outside the page so leaving it before they're shown doesn't lose them. */
let waiting: string[] = [];

const CHECK_MS = 500;

/**
 * Holds new badges until it's a good moment: half a second after arriving, with no window open and
 * no focus session running. `shown` is what to award now.
 */
export function useAwardQueue(busy: boolean) {
  const [pending, setPending] = useState(waiting);
  const [open, setOpen] = useState(false);

  const add = useCallback((keys: string[]) => {
    waiting = [...waiting, ...keys.filter((key) => !waiting.includes(key))].sort(byLevel);
    setPending(waiting);
  }, []);

  const take = useCallback((keys: string[]) => {
    waiting = waiting.filter((key) => !keys.includes(key));
    setPending(waiting);
    if (waiting.length === 0) setOpen(false);
  }, []);

  const queued = pending.length > 0;
  useEffect(() => {
    if (!queued || open || busy) return;
    const timer = window.setInterval(() => {
      if (document.hidden || isMorphing() || document.querySelector('[aria-modal="true"]')) return;
      setOpen(true);
    }, CHECK_MS);
    return () => window.clearInterval(timer);
  }, [queued, open, busy]);

  return { shown: open && queued ? pending : null, add, take };
}
