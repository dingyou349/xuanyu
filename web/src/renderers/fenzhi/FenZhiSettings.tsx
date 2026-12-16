import { useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { CityPickerModal } from "@/components/CityPickerModal";
import { CivilPlaceField } from "@/components/time/CivilTimeControls";
import { TextInput, FieldSelect } from "@/components/shared";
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

export function FenZhiSettings({
  era,
  draft,
  currentYear,
  place,
  options,
  onEraChange,
  onDraftChange,
  onCommitYear,
  onShiftYear,
  onThisYear,
  onPlaceChange,
  onOptionsChange,
}: {
  era: Era;
  draft: string;
  currentYear: number;
  place: FenZhiPlace;
  options: FenZhiChartOptions;
  onEraChange: (era: Era) => void;
  onDraftChange: (value: string) => void;
  onCommitYear: () => void;
  onShiftYear?: (direction: -1 | 1) => void;
  onThisYear: () => void;
  onPlaceChange: (place: FenZhiPlace) => void;
  onOptionsChange: (options: Partial<FenZhiChartOptions>) => void;
}) {
  const [picker, setPicker] = useState(false);
  const isSidereal = options.zodiacal === 1;

  return (
    <section
      data-workbench-settings=""
      className="fenzhi-settings-content fenzhi-settings-panel"
      aria-label="节气时空控制"
    >
      <div className="fenzhi-settings-group">
        <header className="fenzhi-settings-group-head">
          <span className="fenzhi-settings-group-title">纪元与年份</span>
          <span className="fenzhi-settings-group-hint xy-telemetry-num">
            {era === "BC" ? `BC 1–${FENZHI_YEAR_LIMIT.BC}` : `AD 1–${FENZHI_YEAR_LIMIT.AD}`}
          </span>
        </header>
        <div className="fenzhi-settings-two-col">
          <FieldSelect
            label="纪元"
            value={era}
            onChange={onEraChange}
            options={[
              { value: "AD", label: "公元" },
              { value: "BC", label: "公元前" },
            ]}
          />
          <FieldRow wrapControl label="年份" density="compact">
            <TextInput
              aria-label="年份"
              type="number"
              inputMode="numeric"
              min={1}
              max={FENZHI_YEAR_LIMIT[era]}
              step={1}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onBlur={onCommitYear}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  event.preventDefault();
                  onCommitYear();
                }
              }}
            />
          </FieldRow>
        </div>
        <div className="fenzhi-settings-year-actions">
          {onShiftYear && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onShiftYear(-1)}
            >
              <ChevronLeft size={13} aria-hidden="true" />
              <span>前一年</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onThisYear}
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>回今年（{currentYear}）</span>
          </Button>
          {onShiftYear && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onShiftYear(1)}
            >
              <span>后一年</span>
              <ChevronRight size={13} aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      <div className="fenzhi-settings-group">
        <header className="fenzhi-settings-group-head">
          <span className="fenzhi-settings-group-title">观测坐标</span>
          <span className="fenzhi-settings-group-hint xy-telemetry-num">UTC{place.zone}</span>
        </header>
        <CivilPlaceField
          label={`地点 · UTC${place.zone}`}
          aria-label="经纬度选择"
          cityName={place.name}
          latitude={place.latitude}
          longitude={place.longitude}
          onClick={() => setPicker(true)}
        />
      </div>

      <div className="fenzhi-settings-group">
        <header className="fenzhi-settings-group-head">
          <span className="fenzhi-settings-group-title">交节星盘制式</span>
          <span className="fenzhi-settings-group-hint">同步作用于星盘与宿盘</span>
        </header>
        <div className="fenzhi-settings-stack">
          <FieldSelect
            label="黄道制式"
            value={options.zodiacal}
            onChange={(zodiacal) => onOptionsChange({ zodiacal })}
            options={[
              { value: 0, label: "回归黄道" },
              { value: 1, label: "恒星黄道" },
            ]}
          />
          <FieldSelect
            label="分宫制"
            value={options.hsys}
            onChange={(hsys) => onOptionsChange({ hsys })}
            searchable
            options={[...ASTRO_FULL_HOUSE_SYSTEMS]}
          />
          {isSidereal && (
            <div className="fenzhi-settings-sidereal">
              <FieldSelect
                label="岁差制"
                searchable
                value={options.siderealAyanamsa}
                onChange={(siderealAyanamsa) => onOptionsChange({ siderealAyanamsa })}
                options={ASTRO_SIDEREAL_AYANAMSA_OPTIONS}
              />
              {options.siderealAyanamsa === "user" && (
                <div className="fenzhi-settings-two-col">
                  <FieldRow wrapControl label="参考历元 JD" density="compact">
                    <TextInput
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={options.userAyanT0}
                      onChange={(event) => onOptionsChange({ userAyanT0: event.target.value })}
                    />
                  </FieldRow>
                  <FieldRow wrapControl label="基准岁差角" density="compact">
                    <TextInput
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={options.userAyanDeg}
                      onChange={(event) => onOptionsChange({ userAyanDeg: event.target.value })}
                    />
                  </FieldRow>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <CityPickerModal
        staged
        isOpen={picker}
        resetOnReopen
        applySelectedZone
        timeZoneDate={era === "AD" && /^\d{4}$/.test(draft) ? `${draft}-01-01` : undefined}
        initialCityName={place.name || "当前坐标"}
        initialLatitude={place.latitude}
        initialLongitude={place.longitude}
        initialZone={place.zone}
        onCancel={() => setPicker(false)}
        onConfirm={(location) => {
          onPlaceChange({
            latitude: location.latitude,
            longitude: location.longitude,
            zone: location.zone,
            name: location.fullName || location.city || "",
          });
          setPicker(false);
        }}
      />
    </section>
  );
}
