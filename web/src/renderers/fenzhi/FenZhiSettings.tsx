import { useState } from "react";
import { CityPickerModal } from "@/components/CityPickerModal";
import { CivilPlaceField } from "@/components/time/CivilTimeControls";
import { XQInput, XQSelect } from "@/components/xq-ui";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Button } from "@/components/ui/button";
import type { JieqiPlace } from "../../platform/jieqiYear";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";

export type FenZhiPlace = JieqiPlace & { name: string };
export type FenZhiChartOptions = {
  hsys: number;
  zodiacal: number;
  siderealAyanamsa: string;
  userAyanT0: string;
  userAyanDeg: string;
};

export const FENZHI_YEAR_LIMIT = { AD: 16799, BC: 12999 };
type Era = keyof typeof FENZHI_YEAR_LIMIT;

export function FenZhiSettings({ era, draft, currentYear, place, options, onEraChange, onDraftChange, onCommitYear,
  onThisYear, onPlaceChange, onOptionsChange }: {
  era: Era;
  draft: string;
  currentYear: number;
  place: FenZhiPlace;
  options: FenZhiChartOptions;
  onEraChange: (era: Era) => void;
  onDraftChange: (value: string) => void;
  onCommitYear: () => void;
  onThisYear: () => void;
  onPlaceChange: (place: FenZhiPlace) => void;
  onOptionsChange: (options: Partial<FenZhiChartOptions>) => void;
}) {
  const [picker, setPicker] = useState(false);
  const isSidereal = options.zodiacal === 1;
  return <section data-workbench-settings="" className="fenzhi-settings-content xy-workbench-side grid min-w-0 gap-2 rounded-xl border border-xy-border bg-xy-surface p-2.5"
    aria-label="节气时空控制">
    <div className="fenzhi-settings-grid grid min-w-0 gap-2.5">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] gap-2">
        <XQSelect label="纪元" value={era} onChange={onEraChange}
          options={[{ value: "AD", label: "公元" }, { value: "BC", label: "公元前" }]} />
        <FieldRow wrapControl label="年份" density="compact">
          <XQInput aria-label="年份" type="number" inputMode="numeric" min={1} max={FENZHI_YEAR_LIMIT[era]} step={1}
            value={draft} onChange={event => onDraftChange(event.target.value)} onBlur={onCommitYear}
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); onCommitYear(); } }} />
        </FieldRow>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <XQSelect label="黄道制式" value={options.zodiacal} onChange={zodiacal => onOptionsChange({ zodiacal })}
          options={[{ value: 0, label: "回归黄道" }, { value: 1, label: "恒星黄道" }]} />
        <XQSelect label="分宫制" value={options.hsys} onChange={hsys => onOptionsChange({ hsys })}
          searchable options={[...ASTRO_FULL_HOUSE_SYSTEMS]} />
      </div>
      <CivilPlaceField label={`地点 · UTC${place.zone}`} aria-label="经纬度选择" cityName={place.name}
        latitude={place.latitude} longitude={place.longitude} onClick={() => setPicker(true)} />
    </div>
    {isSidereal && <div className="grid min-w-0 items-end gap-2 min-[480px]:grid-cols-3">
      <XQSelect label="岁差制" searchable value={options.siderealAyanamsa}
        onChange={siderealAyanamsa => onOptionsChange({ siderealAyanamsa })} options={ASTRO_SIDEREAL_AYANAMSA_OPTIONS} />
      {options.siderealAyanamsa === "user" && <>
        <FieldRow wrapControl label="参考历元 JD" density="compact">
          <XQInput type="number" inputMode="decimal" step="any" value={options.userAyanT0}
            onChange={event => onOptionsChange({ userAyanT0: event.target.value })} />
        </FieldRow>
        <FieldRow wrapControl label="基准岁差角" density="compact">
          <XQInput type="number" inputMode="decimal" step="any" value={options.userAyanDeg}
            onChange={event => onOptionsChange({ userAyanDeg: event.target.value })} />
        </FieldRow>
      </>}
    </div>}
    <Button type="button" variant="outline" size="sm" className="md:hidden" onClick={onThisYear}>回今年（{currentYear}）</Button>
    <CityPickerModal staged isOpen={picker} resetOnReopen applySelectedZone
      timeZoneDate={era === "AD" && /^\d{4}$/.test(draft) ? `${draft}-01-01` : undefined}
      initialCityName={place.name || "当前坐标"} initialLatitude={place.latitude} initialLongitude={place.longitude} initialZone={place.zone}
      onCancel={() => setPicker(false)} onConfirm={location => {
        onPlaceChange({ latitude: location.latitude, longitude: location.longitude, zone: location.zone, name: location.fullName || location.city || "" });
        setPicker(false);
      }} />
  </section>;
}
