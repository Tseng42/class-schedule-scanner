import type { AppSettings } from "../schema/settings";

interface SkySettingsProps {
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
}

export function SkySettings({ settings, onChange }: SkySettingsProps) {
  return (
    <>
      <label className="flex items-start gap-2 text-sm font-bold">
        <input
          type="checkbox"
          checked={settings.sky === true}
          onChange={(event) => onChange({ ...settings, sky: event.target.checked })}
          className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
        />
        <span>首頁標題後面放一片會變的天空</span>
      </label>
      <p className="text-xs font-bold opacity-70">
        顏色跟著清晨、白天、黃昏、夜晚慢慢變。日出日落照臺灣中部計算,不會要求定位;不會顯示真實天氣和月相。
      </p>
    </>
  );
}
