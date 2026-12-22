import { tapHaptic } from "../lib/haptics";
import type { Mood } from "../schema/schedule";
import { MOODS, MOOD_COLORS } from "../services/mood/moodJournal";

const LINE = "#1d1d22";

/** Eyes for each mood: squeezed shut (1), plain dots (2–4), happy arcs (5). */
function Eyes({ mood }: { mood: Mood }) {
  if (mood === 1) {
    return (
      <path
        d="M9.5 11.5 L13 13.5 L9.5 15.5 M22.5 11.5 L19 13.5 L22.5 15.5"
        fill="none"
        stroke={LINE}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  if (mood === 5) {
    return (
      <path
        d="M9.5 14.5 Q11.5 11 13.5 14.5 M18.5 14.5 Q20.5 11 22.5 14.5"
        fill="none"
        stroke={LINE}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    );
  }
  return (
    <>
      <circle cx="11.5" cy="13.5" r="1.5" fill={LINE} />
      <circle cx="20.5" cy="13.5" r="1.5" fill={LINE} />
    </>
  );
}

/** Mouths, frown to grin, so the five tell apart by shape as well as color. */
const MOUTHS: Record<Mood, string> = {
  1: "M11 22.5 Q16 18.5 21 22.5",
  2: "M12 21.5 Q16 19.5 20 21.5",
  3: "M12 20.5 L20 20.5",
  4: "M11.5 19.5 Q16 23 20.5 19.5",
  5: "M10.5 18.5 Q16 25.5 21.5 18.5 Z",
};

/** A pastel round face with thin line features, after the user's reference. */
export function MoodFace({ mood, size = 28 }: { mood: Mood; size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" width={size} height={size} className="shrink-0">
      <circle cx="16" cy="16" r="15" fill={MOOD_COLORS[mood]} />
      <Eyes mood={mood} />
      <path
        d={MOUTHS[mood]}
        fill={mood === 5 ? LINE : "none"}
        stroke={LINE}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface MoodPickerProps {
  /** Read out for the whole row, e.g. "微積分 今天 09:10–11:00 心情". */
  label: string;
  selected?: Mood;
  onSelect: (mood: Mood) => void;
}

/** 心情點名: five faces, 很差 to 很好. Tapping another one changes it. */
export function MoodPicker({ label, selected, onSelect }: MoodPickerProps) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      {MOODS.map(({ mood, label: moodLabel }) => {
        const isSelected = mood === selected;
        return (
          <button
            key={mood}
            type="button"
            aria-pressed={isSelected}
            aria-label={moodLabel}
            title={moodLabel}
            onClick={() => {
              tapHaptic();
              onSelect(mood);
            }}
            className={`grid size-9 place-items-center rounded-full transition-[transform,opacity] active:scale-90 ${
              isSelected ? "scale-110 ring-2 ring-ink dark:ring-white" : selected ? "opacity-45" : ""
            }`}
          >
            <MoodFace mood={mood} />
          </button>
        );
      })}
    </div>
  );
}
