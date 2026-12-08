import { tapHaptic } from "../lib/haptics";
import type { Mood } from "../schema/schedule";
import { MOODS, MOOD_COLORS } from "../services/mood/moodJournal";

/** A round face in the mood's color: the mouth goes from a frown (1) through flat (3) to a smile (5). */
export function MoodFace({ mood, size = 28 }: { mood: Mood; size?: number }) {
  const curve = (mood - 3) / 2;
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" width={size} height={size} className="shrink-0">
      <circle cx="16" cy="16" r="14.5" fill={MOOD_COLORS[mood]} stroke="#0b0b0d" strokeWidth="1.5" />
      <circle cx="11.5" cy="13" r="1.8" fill="#0b0b0d" />
      <circle cx="20.5" cy="13" r="1.8" fill="#0b0b0d" />
      <path
        d={`M10.5 ${21 - curve * 2} Q16 ${21 + curve * 5} 21.5 ${21 - curve * 2}`}
        fill="none"
        stroke="#0b0b0d"
        strokeWidth="1.8"
        strokeLinecap="round"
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
