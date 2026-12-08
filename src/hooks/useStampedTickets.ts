import { useCallback, useEffect, useRef, useState } from "react";
import type { AttendanceStatus } from "../schema/schedule";
import { attendanceKey } from "../services/scheduling/attendance";
import type { CourseOccurrence } from "../services/scheduling/nextClass";
import { holdSync } from "../services/sync/syncTrigger";
import { asksMood } from "../services/mood/moodJournal";

/** How long a marked ticket stays, stamped, with 復原 next to it. */
const UNDO_MS = 5000;
/** Longer when it also offers the mood faces, so there's time to pick one. */
const MOOD_UNDO_MS = 8000;

/** Seconds a ticket marked `status` stays, for telling screen-reader users. */
export function stampSeconds(status: AttendanceStatus): number {
  return (asksMood(status) ? MOOD_UNDO_MS : UNDO_MS) / 1000;
}
/** Keep in step with .ticket-row in index.css. */
const FOLD_MS = 300;

export interface StampedTicket {
  key: string;
  occurrence: CourseOccurrence;
  status: AttendanceStatus;
  /** Time's up: it's folding away. */
  leaving: boolean;
}

/**
 * Tickets marked a moment ago. The mark itself is saved at once; what waits is the upload, because
 * syncing merges marks and would bring one back after it was taken away. Leaving the page ends the wait.
 */
export function useStampedTickets() {
  const [stamped, setStamped] = useState<StampedTicket[]>([]);
  /** key → ends that ticket's wait. */
  const waits = useRef(new Map<string, () => void>());

  const drop = useCallback((key: string) => {
    waits.current.get(key)?.();
    setStamped((tickets) => tickets.filter((ticket) => ticket.key !== key));
  }, []);

  const stamp = useCallback(
    (occurrence: CourseOccurrence, status: AttendanceStatus) => {
      const key = attendanceKey(occurrence);
      waits.current.get(key)?.();
      const release = holdSync();
      const stay = stampSeconds(status) * 1000;
      const fold = window.setTimeout(() => {
        release();
        setStamped((tickets) => tickets.map((ticket) => (ticket.key === key ? { ...ticket, leaving: true } : ticket)));
      }, stay);
      const remove = window.setTimeout(() => drop(key), stay + FOLD_MS);
      waits.current.set(key, () => {
        window.clearTimeout(fold);
        window.clearTimeout(remove);
        release();
        waits.current.delete(key);
      });
      setStamped((tickets) => [
        ...tickets.filter((ticket) => ticket.key !== key),
        { key, occurrence, status, leaving: false },
      ]);
    },
    [drop],
  );

  useEffect(() => {
    const pending = waits.current;
    const endAll = () => {
      for (const end of [...pending.values()]) end();
    };
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      endAll();
      setStamped([]);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      endAll();
    };
  }, []);

  return { stamped, stamp, drop };
}
