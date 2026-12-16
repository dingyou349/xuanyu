import { Button as ShadcnButton } from "@/components/ui/button";
import { INDIA_AYANAMSA_OPTIONS } from "../../platform/india/ayanamsaOptions";
import { AstroSidebarSelect } from "../astroSettings/AstroSidebarSelect";

export function AshtakootaSettingsSidebar({
  siderealAyanamsa,
  onChangeAyanamsa,
  onRecalculate,
}: {
  siderealAyanamsa?: unknown;
  onChangeAyanamsa: (ayanamsa: string) => void;
  onRecalculate: () => void;
}) {
  const raw = String(siderealAyanamsa || "").trim().toLowerCase();
  const value = INDIA_AYANAMSA_OPTIONS.some((option) => option.value === raw) ? raw : "lahiri";
  return (
    <aside data-workbench-settings="" className="relative-settings" aria-label="八重合设置">
      <h2>八重合设置</h2>
      <div className="relative-settings-fields">
        <AstroSidebarSelect
          label="印度岁差体系"
          ariaLabel="八重合印度岁差体系"
          value={value}
          onChange={onChangeAyanamsa}
          options={INDIA_AYANAMSA_OPTIONS.map((item) => ({ value: String(item.value), label: item.label }))}
        />
      </div>
      <p className="relative-settings-note">八重合依据双方恒星月亮星宿计分，仅需配置印度岁差，不套用西洋流派或分宫制。</p>
      <ShadcnButton variant="outline" size="sm" type="button" className="w-full" onClick={onRecalculate}>
        重算八重合
      </ShadcnButton>
    </aside>
  );
}
