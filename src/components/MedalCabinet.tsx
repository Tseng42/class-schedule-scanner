import { BadgeArt, Medal } from "./Medal";
import {
  BADGES,
  LEVEL_NAMES,
  TOTAL_LEVELS,
  levelKey,
  type BadgeDef,
  type BadgeId,
} from "../services/achievements/achievements";

interface MedalCabinetProps {
  /** Level key → when it was earned. */
  earned: Record<string, string>;
  progress: Record<BadgeId, number>;
  onOpen: (badge: BadgeDef, level: number) => void;
}

interface Tray {
  title: string;
  slots: { badge: BadgeDef; level: number }[];
}

/** A tray of three for each badge with levels, and the one-level badges sorted into trays of three. */
const TRAYS: Tray[] = [
  ...BADGES.filter((badge) => badge.levels.length > 1).map((badge) => ({
    title: badge.name,
    slots: badge.levels.map((_, index) => ({ badge, level: index + 1 })),
  })),
  ...[
    { title: "考試", ids: ["prep", "examWeek", "target"] },
    { title: "學期與學分", ids: ["perfect", "halfway", "graduate"] },
  ].map(({ title, ids }) => ({
    title,
    slots: BADGES.filter((badge) => ids.includes(badge.id)).map((badge) => ({ badge, level: 1 })),
  })),
];

const MEDAL_SIZE = 68;

/** 收藏櫃: a velvet-lined case with a recess for every medal, empty until it's earned. */
export function MedalCabinet({ earned, progress, onOpen }: MedalCabinetProps) {
  const total = TRAYS.flatMap((tray) => tray.slots).filter(({ badge, level }) => earned[levelKey(badge.id, level)]);

  return (
    <div className="medal-case rounded-2xl p-3 text-white">
      <p className="flex items-baseline justify-between px-1 text-sm font-black">
        我的獎牌
        <span className="tabular-nums">
          {total.length} / {TOTAL_LEVELS}
        </span>
      </p>
      {TRAYS.map(({ title, slots }) => (
        <section key={title} className="mt-3">
          <h3 className="px-1 text-xs font-black text-white/80">{title}</h3>
          <ul className="medal-tray mt-1 grid grid-cols-3 gap-1 rounded-xl px-1 py-2">
            {slots.map(({ badge, level }) => {
              const has = Boolean(earned[levelKey(badge.id, level)]);
              const leveled = badge.levels.length > 1;
              const goal = badge.levels[level - 1];
              const caption = !leveled
                ? badge.name
                : has
                  ? LEVEL_NAMES[level - 1]
                  : `${Math.min(progress[badge.id], goal)}/${goal}`;
              return (
                <li key={level + badge.id}>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`${badge.name}${leveled ? ` ${LEVEL_NAMES[level - 1]}` : ""},${
                      has ? "拿到了" : leveled ? `還沒拿到,${caption} ${badge.unit}` : "還沒拿到"
                    }`}
                    onClick={() => onOpen(badge, level)}
                    className="flex w-full flex-col items-center gap-1.5 rounded-lg py-1 transition-transform active:scale-95"
                  >
                    <span className="medal-recess grid aspect-square w-full max-w-20 place-items-center rounded-full p-1">
                      {has ? (
                        <Medal badge={badge} level={level} size={MEDAL_SIZE} className="medal-resting size-full" />
                      ) : (
                        <BadgeArt badge={badge} className="size-1/2 text-white/25" />
                      )}
                    </span>
                    <span className={`text-[11px] leading-tight font-black tabular-nums ${has ? "" : "text-white/80"}`}>
                      {caption}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
