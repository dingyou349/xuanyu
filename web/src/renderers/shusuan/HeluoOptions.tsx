import type React from "react";
import { TextInput, FieldSelect, SwitchField } from "../../components/shared";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../../platform/yizhangjing/dayBoundary.js";

export interface HeluoSettings {
  jiGongMode: string;
  quHuaGong: string;
  pureGanKunVariant: string;
  liuNianStep2: string;
  liuYueMode: string;
  zhiZunEnabled: boolean;
  showDays: boolean;
  huangdiOffset: string;
}

/** Values edited in the native workbench, kept with the current chart. */
export interface HeluoAdvancedOptions {
  heluoAdvanced: boolean;
  heluoSourceMode: "birth" | "manual";
  heluoTimeAlg: string;
  heluoAfter23NewDay: string;
  heluoLateZiHourUseNextDay: string;
  heluoZone: string;
  heluoLongitude: string;
  heluoLatitude: string;
  heluoSouthMonth: string;
  heluoYangLing: string;
  heluoYearPillar: string;
  heluoMonthPillar: string;
  heluoDayPillar: string;
  heluoHourPillar: string;
}

export function readHeluoAdvancedOptions(params: Record<string, unknown>): HeluoAdvancedOptions {
  const options: Record<string, unknown> = params.options && typeof params.options === "object"
    ? (params.options as Record<string, unknown>)
    : {};
  const stored: Record<string, unknown> = { ...options, ...params };
  return {
    heluoAdvanced: stored.heluoAdvanced === true || stored.heluoAdvanced === 1 || stored.heluoAdvanced === "1",
    heluoSourceMode: stored.heluoSourceMode === "manual" ? "manual" : "birth",
    heluoTimeAlg: String(stored.heluoTimeAlg ?? params.timeAlg ?? options.timeAlg ?? 1),
    heluoAfter23NewDay: String(stored.heluoAfter23NewDay ?? params.after23NewDay ?? options.after23NewDay ?? defaultAfter23NewDay()),
    heluoLateZiHourUseNextDay: String(stored.heluoLateZiHourUseNextDay ?? params.lateZiHourUseNextDay ?? options.lateZiHourUseNextDay ?? defaultLateZiHourUseNextDay()),
    heluoZone: String(stored.heluoZone ?? params.zone ?? "+08:00"),
    heluoLongitude: String(stored.heluoLongitude ?? params.lon ?? params.longitude ?? params.gpsLon ?? ""),
    heluoLatitude: String(stored.heluoLatitude ?? params.lat ?? params.latitude ?? params.gpsLat ?? ""),
    heluoSouthMonth: String(stored.heluoSouthMonth ?? params.southMonth ?? options.southMonth ?? "none"),
    heluoYangLing: String(stored.heluoYangLing ?? "auto"),
    heluoYearPillar: String(stored.heluoYearPillar ?? ""),
    heluoMonthPillar: String(stored.heluoMonthPillar ?? ""),
    heluoDayPillar: String(stored.heluoDayPillar ?? ""),
    heluoHourPillar: String(stored.heluoHourPillar ?? ""),
  };
}

export const DEFAULT_HELUO_SETTINGS: HeluoSettings = {
  jiGongMode: "manualSanYuan", quHuaGong: "tuWangKunGen", pureGanKunVariant: "current",
  liuNianStep2: "ying", liuYueMode: "ying", zhiZunEnabled: true, showDays: true, huangdiOffset: "2697",
};

/** Restore the workbench choices carried by this chart. */
export function readHeluoSettings(input: Record<string, unknown>): HeluoSettings {
  const choice = (key: keyof HeluoSettings, values: string[]) => values.includes(String(input[key]))
    ? String(input[key]) : DEFAULT_HELUO_SETTINGS[key] as string;
  const bit = (key: 'zhiZunEnabled' | 'showDays') => input[key] === false || input[key] === 0 || input[key] === '0'
    ? false : input[key] === true || input[key] === 1 || input[key] === '1' ? true : DEFAULT_HELUO_SETTINGS[key];
  return {
    jiGongMode: choice('jiGongMode', ['manualSanYuan', 'legacy']),
    quHuaGong: choice('quHuaGong', ['tuWangKunGen', 'siFangBoOnly']),
    pureGanKunVariant: choice('pureGanKunVariant', ['current', 'alt']),
    liuNianStep2: ['ying', 'sequential'].includes(String(input.liuNianStep2 ?? input.liunianStep2))
      ? String(input.liuNianStep2 ?? input.liunianStep2) : DEFAULT_HELUO_SETTINGS.liuNianStep2,
    liuYueMode: choice('liuYueMode', ['ying', 'legacy']),
    zhiZunEnabled: bit('zhiZunEnabled'), showDays: bit('showDays'),
    huangdiOffset: input.huangdiOffset == null ? DEFAULT_HELUO_SETTINGS.huangdiOffset : String(input.huangdiOffset),
  };
}

export function HeluoOptions({ settings, setSettings }: {
  settings: HeluoSettings; setSettings: React.Dispatch<React.SetStateAction<HeluoSettings>>;
}) {
  const update = <K extends keyof HeluoSettings>(key: K, value: HeluoSettings[K]) =>
    setSettings(current => ({ ...current, [key]: value }));
  return <>
    <FieldSelect label="五寄中宫" value={settings.jiGongMode} onChange={v => update("jiGongMode", v)}
      options={[{value:"manualSanYuan",label:"三元表"},{value:"legacy",label:"旧法·性别"}]} />
    <FieldSelect label="取化工法" value={settings.quHuaGong} onChange={v => update("quHuaGong", v)}
      options={[{value:"tuWangKunGen",label:"土王寄坤艮"},{value:"siFangBoOnly",label:"四方卦不取土用"}]} />
    <FieldSelect label="纯乾坤落爻" value={settings.pureGanKunVariant} onChange={v => update("pureGanKunVariant", v)}
      options={[{value:"current",label:"通行"},{value:"alt",label:"异本反向"}]} />
    <FieldSelect label="流年次步" value={settings.liuNianStep2} onChange={v => update("liuNianStep2", v)}
      options={[{value:"ying",label:"应爻法"},{value:"sequential",label:"逐爻法"}]} />
    <FieldSelect label="流月起月" value={settings.liuYueMode} onChange={v => update("liuYueMode", v)}
      options={[{value:"ying",label:"应爻校准"},{value:"legacy",label:"旧版累变"}]} />
    <SwitchField label="三至尊卦" size="sm" checked={settings.zhiZunEnabled} onChange={v => update("zhiZunEnabled", v)} />
    <SwitchField label="流月列流日" size="sm" checked={settings.showDays} onChange={v => update("showDays", v)} />
    <label className="nanji-number-field"><span>纪年基准（黄帝纪元差，默认 2697）</span>
      <TextInput aria-label="纪年基准" type="number" step="1" min={0} max={16799} value={settings.huangdiOffset}
        onChange={event => update("huangdiOffset", event.target.value)} />
    </label>
  </>;
}
