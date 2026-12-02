import type { AppSettings } from "../schema/settings";

interface BoardSettingsProps {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
}

export function BoardSettings({ settings, onChange }: BoardSettingsProps) {
  return (
    <>
      <label className="flex items-start gap-2 text-sm font-bold">
        <input
          type="checkbox"
          checked={settings.departureBoard !== false}
          onChange={(event) => onChange({ ...settings, departureBoard: event.target.checked })}
          className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
        />
        <span>首頁的下一堂課用點陣看板顯示</span>
      </label>
      <p className="text-xs font-bold opacity-70">
        課名太長會一直捲動,點看板可以暫停。第一次顯示時要下載約 400 KB 的點陣字體,之後離線也能用。關掉就換回原本的卡片。
      </p>
    </>
  );
}
