import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { FieldSelect } from "../../components/shared";
import { NumericTimeBasisSelect } from "../../components/time/CivilTimeControls";
import type { HeluoAdvancedOptions, HeluoSettings } from "./HeluoOptions";
import {
  HELUO_PILLAR_KEYS,
  HELUO_PILLAR_NAMES,
  heluoBoxStyle,
  heluoControlStyle,
  heluoGridStyle,
  type FourPillars,
  type HeluoResult,
} from "./heluoNativeModel";

export interface HeluoBirthFormSectionProps {
  dateStr: string;
  timeStr?: string;
  referenceLayout: boolean;
  sourceMode: "birth" | "manual";
  zone: string;
  solarMode: string;
  longitude: string;
  latitude: string;
  after23: string;
  lateZi: string;
  southMonth: string;
  yangLing: string;
  pillars: FourPillars;
  actualPillars: FourPillars;
  birthReady: boolean;
  pillarsAreValid: boolean;
  canCalculate: boolean;
  busy: boolean;
  error: string;
  native: HeluoResult | null;
  heluoSettings: HeluoSettings;
  onSourceModeChange: (mode: "birth" | "manual") => void;
  onZoneChange: (v: string) => void;
  onSolarModeChange: (v: string) => void;
  onLongitudeChange: (v: string) => void;
  onLatitudeChange: (v: string) => void;
  onAfter23Change: (v: string) => void;
  onLateZiChange: (v: string) => void;
  onSouthMonthChange: (v: string) => void;
  onYangLingChange: (v: string) => void;
  onPillarChange: (key: keyof FourPillars, value: string) => void;
  onSettingChange: <K extends keyof HeluoSettings>(key: K, value: HeluoSettings[K]) => void;
  onCalculate: () => void;
  publishAdvanced?: (patch: Partial<HeluoAdvancedOptions>) => void;
}

export function HeluoBirthFormSection({
  dateStr,
  timeStr,
  referenceLayout,
  sourceMode,
  zone,
  solarMode,
  longitude,
  latitude,
  after23,
  lateZi,
  southMonth,
  yangLing,
  pillars,
  actualPillars,
  birthReady,
  pillarsAreValid,
  canCalculate,
  busy,
  error,
  native,
  heluoSettings,
  onSourceModeChange,
  onZoneChange,
  onSolarModeChange,
  onLongitudeChange,
  onLatitudeChange,
  onAfter23Change,
  onLateZiChange,
  onSouthMonthChange,
  onYangLingChange,
  onPillarChange,
  onSettingChange,
  onCalculate,
}: HeluoBirthFormSectionProps) {
  const { jiGongMode, zhiZunEnabled, pureGanKunVariant, liuNianStep2, huangdiOffset, liuYueMode, quHuaGong } = heluoSettings;
  const choose = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    options: Array<{ value: string; label: string }>,
  ) => <FieldSelect label={label} value={value} onChange={onChange} options={options} />;

  return (
    <section style={heluoBoxStyle}>
      <strong>出生信息与四柱</strong>
      <div style={heluoGridStyle}>
        {choose("四柱来源", sourceMode, (v) => onSourceModeChange(v as "birth" | "manual"), [
          { value: "birth", label: "按出生时刻自动起四柱" },
          { value: "manual", label: "手工指定真实四柱" },
        ])}
      </div>
      {sourceMode === "birth" ? (
        <>
          <p>出生当地日期 {dateStr}、时间 {timeStr || "未提供"}。按真太阳时与节气交节计算四柱；请核实出生地当时的 UTC 偏移，零时区请输入 +00:00。</p>
          <div style={heluoGridStyle}>
            <label style={heluoControlStyle}>
              <span>出生时区 UTC 偏移</span>
              <ShadcnInput unstyled aria-label="出生时区 UTC 偏移" value={zone} className="xy-input" placeholder="+08:00"
                onChange={(e) => onZoneChange(e.target.value)} />
            </label>
            <NumericTimeBasisSelect label="出生时间取法" value={solarMode} legacy={false} onChange={(value) => onSolarModeChange(String(value))} />
            {solarMode !== "1" && (
              <label style={heluoControlStyle}>
                <span>出生经度（东经正、西经负）</span>
                <ShadcnInput unstyled aria-label="出生经度" value={longitude} className="xy-input" placeholder="例如 116.40"
                  onChange={(e) => onLongitudeChange(e.target.value)} />
              </label>
            )}
            {choose("子时换日", after23, onAfter23Change, [
              { value: "0", label: "午夜0点换日" }, { value: "1", label: "23点子初换日" },
            ])}
            {choose("晚子时起干", lateZi, onLateZiChange, [
              { value: "1", label: "按次日日干起时" }, { value: "0", label: "按当日日干起时" },
            ])}
            <label style={heluoControlStyle}>
              <span>出生纬度（南纬负，可选）</span>
              <ShadcnInput unstyled aria-label="出生纬度" value={latitude} className="xy-input" placeholder="例如 -33.87"
                onChange={(e) => onLatitudeChange(e.target.value)} />
            </label>
            {choose("南半球月柱", southMonth, onSouthMonthChange, [
              { value: "none", label: "不翻月柱" }, { value: "chong", label: "南半球月令对冲" },
            ])}
          </div>
          {native?.birth && (
            <div aria-label="自动四柱" style={heluoGridStyle}>
              {HELUO_PILLAR_KEYS.map((key) => <div key={key}><span>{HELUO_PILLAR_NAMES[key]}</span><strong>{actualPillars[key]}</strong></div>)}
              <div><span>公历出生年</span><strong>{String(native.birth.rawParts.year || "—")}</strong></div>
              <div><span>年柱纳音</span><strong>{native.birth.yearNaYin}</strong></div>
              <div><span>干支年起运基准（立春交节）</span><strong>{native.birth.ganzhiYearBase}年</strong></div>
              <p>已按历法重新计算四柱与干支年基准，先后天大限、流年和纪年采用同一个立春交节时刻的年柱口径。</p>
            </div>
          )}
          {!birthReady && <p role="note">自动起盘需要完整出生时刻、有效 UTC 偏移；真太阳时和平太阳时还需要出生经度。</p>}
        </>
      ) : (
        <>
          <div style={heluoGridStyle}>
            {HELUO_PILLAR_KEYS.map((key) => (
              <label key={key} style={heluoControlStyle}>
                <span>{HELUO_PILLAR_NAMES[key]}</span>
                <ShadcnInput unstyled aria-label={HELUO_PILLAR_NAMES[key]} className="xy-input" value={pillars[key]} maxLength={2}
                  onChange={(e) => onPillarChange(key, e.target.value.trim())}
                  placeholder="填写真实干支" />
              </label>
            ))}
          </div>
          {!pillarsAreValid && <p role="note">尚未取得完整有效的四柱。必须录入真实干支，不根据公历日期臆造四柱。</p>}
        </>
      )}

      <div style={heluoGridStyle}>
        {!referenceLayout && choose("五寄中宫", jiGongMode, (v) => onSettingChange("jiGongMode", v), [{ value: "manualSanYuan", label: "三元表" }, { value: "legacy", label: "旧法 · 性别" }])}
        {!referenceLayout && choose("乾坤纯卦", pureGanKunVariant, (v) => onSettingChange("pureGanKunVariant", v), [{ value: "current", label: "现行法" }, { value: "alt", label: "异本反向" }])}
        {choose("节气阴阳令", yangLing, onYangLingChange, [{ value: "auto", label: "按月支" }, { value: "yang", label: "强制阳令" }, { value: "yin", label: "强制阴令" }])}
        {!referenceLayout && choose("三至尊变法", zhiZunEnabled ? "yes" : "no", (v) => onSettingChange("zhiZunEnabled", v === "yes"), [{ value: "yes", label: "特殊变法" }, { value: "no", label: "普通翻爻" }])}
        {!referenceLayout && choose("流年变爻法", liuNianStep2, (v) => onSettingChange("liuNianStep2", v), [{ value: "ying", label: "应爻法" }, { value: "sequential", label: "逐爻法" }])}
        {!referenceLayout && sourceMode === "birth" && choose("节气取化工法", quHuaGong, (v) => onSettingChange("quHuaGong", v), [{ value: "tuWangKunGen", label: "四立土用加坤艮" }, { value: "siFangBoOnly", label: "四方卦不取土用" }])}
        {!referenceLayout && sourceMode === "birth" && (
          <label style={heluoControlStyle}>
            <span>黄帝纪年偏移</span>
            <ShadcnInput unstyled aria-label="黄帝纪年偏移" type="number" step="1" min={0} max={16799} className="xy-input"
              value={huangdiOffset} onChange={(e) => onSettingChange("huangdiOffset", e.target.value)} />
          </label>
        )}
        {!referenceLayout && choose("流月变爻法", liuYueMode, (v) => onSettingChange("liuYueMode", v), [{ value: "ying", label: "应爻校准" }, { value: "legacy", label: "旧版累变" }])}
      </div>
      <ShadcnButton unstyled type="button" className="btn btn-primary" onClick={onCalculate} disabled={busy || !canCalculate}>
        {busy ? "计算中…" : "立即排盘"}
      </ShadcnButton>
      {error && !referenceLayout && <p role="alert">{error}</p>}
    </section>
  );
}
