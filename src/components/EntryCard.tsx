interface EntryCardProps {
  title: string;
  description: string;
  /** `currentTarget` is the card, for what it opens to grow out of. */
  onOpen: (event: { currentTarget: HTMLElement }) => void;
}

/** A way into one of the semester's keepsakes, drawn like the 專注模式 card: the whole card is the button. */
export function EntryCard({ title, description, onOpen }: EntryCardProps) {
  return (
    <button
      type="button"
      data-expand-source
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-3xl border-2 border-ink/10 bg-white py-3 pr-3 pl-4 text-left text-ink transition-transform active:scale-[0.99] dark:border-white/10 dark:bg-white/5 dark:text-white"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-black">{title}</span>
        <span className="mt-0.5 block text-xs font-bold text-ink/60 dark:text-white/60">{description}</span>
      </span>
      <span className="shrink-0 rounded-full bg-ink px-4 py-2.5 text-sm font-black text-lime dark:bg-lime dark:text-ink">
        看看
      </span>
    </button>
  );
}
