import type { Dispatch, ReactNode, SetStateAction } from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";
import type { ZeriCompileOutcome } from "./zeriRegistries";
import {
  DAILY_STEP_HINT,
  DEFAULT_STEP_HINT,
  ZONE_FALLBACK,
  type ZeriScanCfg,
  type ZeriScanGeo,
} from "./zeriScanHelpers";
import { ZeriButton, ZeriInput } from "./zeriUi";

export interface ZeriScanSettingsTabProps {
  compact: boolean;
  step: "hourly" | "daily";
  needsGeo: boolean;
  zone?: string;
  cfg: ZeriScanCfg;
  setCfg: Dispatch<SetStateAction<ZeriScanCfg>>;
  geo: ZeriScanGeo;
  setGeo: Dispatch<SetStateAction<ZeriScanGeo>>;
  presets: Array<[string, number]>;
  onApplyPreset: (days: number) => void;
  paramsSlot?: ReactNode;
  optionsSummary?: string[];
  outcome: ZeriCompileOutcome;
  scanning: boolean;
  hasReferenceDefaults: boolean;
  onRunScan: () => void;
  onCancelScan: () => void;
  scanErr: string;
  pickerOpen: boolean;
  setPickerOpen: Dispatch<SetStateAction<boolean>>;
}

export function ZeriScanSettingsTab({
  compact,
  step,
  needsGeo,
  zone,
  cfg,
  setCfg,
  geo,
  setGeo,
  presets,
  onApplyPreset,
  paramsSlot,
  optionsSummary,
  outcome,
  scanning,
  hasReferenceDefaults,
  onRunScan,
  onCancelScan,
  scanErr,
  pickerOpen,
  setPickerOpen,
}: ZeriScanSettingsTabProps) {
  return (
    <div data-workbench-settings="">
      <div className="zeri-scan-label">
        {compact ? "时间范围" : `时间范围（${step === "daily" ? DAILY_STEP_HINT : DEFAULT_STEP_HINT}）`}
      </div>
      <div className="zeri-scan-row">
        <IsoDateTimeField
          label="找局起始"
          date={cfg.startDate}
          time={cfg.startTime}
          zone={geo.zone || zone}
          showTime={step !== "daily"}
          onChange={({ date, time }) => setCfg((c) => ({ ...c, startDate: date, startTime: time }))}
        />
        <span className="zeri-scan-arrow">→</span>
        <IsoDateTimeField
          label="找局结束"
          date={cfg.endDate}
          time={cfg.endTime}
          zone={geo.zone || zone}
          showTime={step !== "daily"}
          onChange={({ date, time }) => setCfg((c) => ({ ...c, endDate: date, endTime: time }))}
        />
        {presets.map(([text, days]) => (
          <ZeriButton key={text} text={text} onClick={() => onApplyPreset(days)} />
        ))}
      </div>

      {needsGeo ? (
        <div className="zeri-scan-row">
          <span className="zeri-inline-label">地点</span>
          {compact && <ZeriButton text="选择搜索地点" onClick={() => setPickerOpen(true)} />}
          <span className="zeri-inline-label">纬度</span>
          <ZeriInput
            ariaLabel="找局纬度"
            type="number"
            width={96}
            value={geo.lat ?? ""}
            onChange={(v) => setGeo((g) => ({ ...g, lat: v }))}
          />
          <span className="zeri-inline-label">经度</span>
          <ZeriInput
            ariaLabel="找局经度"
            type="number"
            width={96}
            value={geo.lon ?? ""}
            onChange={(v) => setGeo((g) => ({ ...g, lon: v, lonDms: undefined }))}
          />
          <span className="zeri-inline-label">时区 {geo.zone || zone || ZONE_FALLBACK}</span>
          {!geo.lat && !geo.lon ? (
            <span className="zeri-inline-label">默认沿用当前盘面的地点。</span>
          ) : null}
        </div>
      ) : (
        <div className="zeri-scan-label">日粒度：与地点/时刻无关（黄历日课口径）。</div>
      )}

      {!compact && (
        <div className="zeri-scan-group">
          <div className="zeri-scan-label">找局选项</div>
          {paramsSlot || (
            <div className="zeri-scan-row">
              {optionsSummary && optionsSummary.length ? optionsSummary.map((c, i) => (
                <span key={i} className="zeri-scan-option-chip">{c}</span>
              )) : <span className="zeri-inline-label">本分册无扫描参数</span>}
            </div>
          )}
        </div>
      )}

      <div className="zeri-scan-condition-summary">
        条件：{outcome.ok
          ? <span className="zeri-scan-condition-ok">已选 {outcome.enabledLeaves} 条条件</span>
          : <span className="zeri-scan-condition-err">条件有误：{outcome.error}</span>}
      </div>

      <div className="zeri-scan-actions">
        <ZeriButton
          text="找局"
          primary
          disabled={scanning || (hasReferenceDefaults && outcome.enabledLeaves === 0)}
          onClick={onRunScan}
        />
        {scanning ? <ZeriButton text="取消扫描" danger onClick={onCancelScan} /> : null}
        {!compact && (
          <span className="zeri-inline-label">
            点击结果预览，点击「采用」按该时刻和地点排盘。
          </span>
        )}
      </div>
      {scanErr ? <div role="alert" className="zeri-alert-text">{scanErr}</div> : null}
      <CityPickerModal
        staged
        isOpen={pickerOpen}
        resetOnReopen
        initialCityName={geo.pos}
        initialLatitude={geo.lat ? Number(geo.lat) : undefined}
        initialLongitude={geo.lon ? Number(geo.lon) : undefined}
        initialZone={geo.zone || zone}
        onCancel={() => setPickerOpen(false)}
        onConfirm={(location) => {
          setGeo({
            lat: String(location.latitude),
            lon: String(location.longitude),
            zone: location.zone || geo.zone,
            pos: location.fullName || location.city,
          });
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
