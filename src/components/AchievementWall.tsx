import { useMemo, useState } from "react";
import { BadgeCard } from "./BadgeCard";
import { MedalCabinet } from "./MedalCabinet";
import { BadgeArt, Medal } from "./Medal";
import type { Schedule } from "../schema/schedule";
import type { AppSettings } from "../schema/settings";
import { BADGES, LEVEL_NAMES, badgeProgress, levelKey, type BadgeDef } from "../services/achievements/achievements";
import { toDateKey } from "../services/scheduling/dateKey";
import { formatDateRange } from "../lib/formatDate";

interface AchievementWallProps {
  schedule: Schedule;
  settings: AppSettings;
}

const VIEWS = [
  { id: "cabinet", label: "櫃子" },
  { id: "list", label: "清單" },
] as const;

/** Every badge, as a case of medals or a list: earned levels in colour, the rest grey with how far along it is. */
export function AchievementWall({ schedule, settings }: AchievementWallProps) {
  const progress = useMemo(() => badgeProgress(schedule, settings, new Date()), [schedule, settings]);
  const earned = schedule.achievements ?? {};
  const [view, setView] = useState<(typeof VIEWS)[number]["id"]>("cabinet");
  const [open, setOpen] = useState<{ badge: BadgeDef; level: number } | null>(null);

  const topLevel = (badge: BadgeDef) =>
    badge.levels.reduce((top, _, index) => (earned[levelKey(badge.id, index + 1)] ? index + 1 : top), 0);

  return (
    <>
      <p className="text-xs font-bold opacity-70">
        用你記的點名、專注、作業、考試、成績和學分自動拿到,拿到就一直留著。請假和公假不會中斷「不翹課」。
      </p>
      <div className="flex gap-2" role="radiogroup" aria-label="徽章顯示方式">
        {VIEWS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={view === option.id}
            onClick={() => setView(option.id)}
            className={`rounded-full border-2 border-ink px-4 py-2 text-sm font-black transition-transform active:scale-95 ${
              view === option.id ? "bg-ink text-lime" : "bg-white text-ink"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {view === "cabinet" && (
        <MedalCabinet earned={earned} progress={progress} onOpen={(badge, level) => setOpen({ badge, level })} />
      )}
      {view === "list" && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {BADGES.map((badge) => {
            const count = progress[badge.id];
            const earnedLevels = badge.levels.filter((_, index) => earned[levelKey(badge.id, index + 1)]).length;
            const next = badge.levels[earnedLevels];
            const topEarnedAt = earned[levelKey(badge.id, topLevel(badge))];
            const level = topLevel(badge);
            const content = (
              <>
                {level > 0 ? (
                  <Medal badge={badge} level={level} size={44} className="size-11 shrink-0" />
                ) : (
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink/10 text-ink opacity-50">
                    <BadgeArt badge={badge} className="size-6" />
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5 text-sm font-black">
                    {badge.name}
                    {badge.levels.length > 1 &&
                      badge.levels.map((_, index) => (
                        <span
                          key={index}
                          className={`rounded-full px-1.5 text-[10px] leading-4 font-black ${
                            index < earnedLevels ? "bg-ink text-lime" : "bg-ink/10 text-ink/40"
                          }`}
                        >
                          {LEVEL_NAMES[index]}
                        </span>
                      ))}
                  </span>
                  <span className="text-xs font-bold opacity-70">
                    {badge.rule.replace("{n}", String(next ?? badge.levels[badge.levels.length - 1]))}
                  </span>
                  {next !== undefined && next > 1 && (
                    <span className="mt-1 flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10">
                        <span
                          className="block h-full rounded-full bg-ink"
                          style={{ width: `${Math.min(100, Math.round((count / next) * 100))}%` }}
                        />
                      </span>
                      <span className="shrink-0 text-[10px] font-black tabular-nums opacity-70">
                        {Math.min(count, next)}/{next} {badge.unit}
                      </span>
                    </span>
                  )}
                  {next === undefined && topEarnedAt && (
                    <span className="mt-0.5 text-[10px] font-black opacity-60">
                      {badge.levels.length > 1 ? "全部拿到了" : "拿到了"} ·{" "}
                      {formatDateRange(toDateKey(new Date(topEarnedAt)), toDateKey(new Date(topEarnedAt)))}
                    </span>
                  )}
                </span>
              </>
            );
            return (
              <li key={badge.id}>
                {level > 0 ? (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setOpen({ badge, level })}
                    className="flex h-full w-full gap-3 rounded-2xl bg-white px-3 py-3 text-left"
                  >
                    {content}
                  </button>
                ) : (
                  <div className="flex h-full gap-3 rounded-2xl bg-white/50 px-3 py-3">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {open && (
        <BadgeCard
          badge={open.badge}
          level={open.level}
          earnedAt={earned[levelKey(open.badge.id, open.level)]}
          count={progress[open.badge.id]}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
