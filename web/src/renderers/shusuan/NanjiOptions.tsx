import { Solar } from "lunar-javascript";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import React, { useId } from "react";
import { TextInput, FieldSelect } from "../../components/shared";

const STEMS = Array.from("甲乙丙丁戊己庚辛壬癸");
const BRANCHES = Array.from("子丑寅卯辰巳午未申酉戌亥");
const JIANCHU = [["建", "建"], ["除", "除"], ["滿", "满"], ["平", "平"], ["定", "定"],
  ["執", "执"], ["破", "破"], ["危", "危"], ["成", "成"], ["收", "收"], ["開", "开"], ["閉", "闭"]];
const XIU = [["角", "角"], ["亢", "亢"], ["氏", "氐"], ["房", "房"], ["心", "心"], ["尾", "尾"], ["箕", "箕"],
  ["斗", "斗"], ["牛", "牛"], ["女", "女"], ["虛", "虚"], ["危", "危"], ["室", "室"], ["壁", "壁"],
  ["奎", "奎"], ["婁", "娄"], ["胃", "胃"], ["昴", "昴"], ["畢", "毕"], ["觜", "觜"], ["參", "参"],
  ["井", "井"], ["鬼", "鬼"], ["柳", "柳"], ["星", "星"], ["張", "张"], ["翼", "翼"], ["軫", "轸"]];
const PASSWORDS = [["海異山同", "海异山同"], ["山異海同", "山异海同"], ["將脫這際", "将脱这际"], ["除柳", "除柳"],
  ["蕉局", "蕉局"], ["財勝局", "财胜局"], ["原比", "原比"], ["花牌同乾", "花牌同乾"], ["跳重", "跳重"],
  ["重肘", "重肘"], ["則要荊茨", "则要荆茨"], ["天地局", "天地局"], ["陰盛", "阴盛"]];
const choices = (values: string[]) => values.map((value) => ({ value, label: value }));
const pairs = (values: string[][]) => values.map(([value, label]) => ({ value: value!, label: label! }));
const automatic = (label: string) => ({ value: "", label });

export interface NanjiSettings {
  nanjiMode: string;
  nanjiLunarYear: number | "";
  nanjiSolarMonth: number | "";
  nanjiHourZhi: string;
  nanjiAfterLichun: boolean;
  nanjiDayGan: string;
  nanjiDayZhi: string;
  nanjiSection: string;
  nanjiJianchu: string;
  nanjiXiu: string;
  nanjiPasswordCode: string;
  nanjiChart: number;
  nanjiPalace: string;
  nanjiDegree: number | "";
}

export function nanjiBirthAnchors(date: string, time = "12:00:00") {
  const civil=parseCivilInputDate(date);
  const parts=/^(\d{2}):(\d{2})/.exec(time);
  const hour=parts ? Number(parts[1]) : 12, minute=parts ? Number(parts[2]) : 0;
  let year: number | "" = civil && civil.year >= 1 && civil.year <= 16799 ? civil.year : "";
  let month=civil?.month || 1;
  if (civil && civil.year >= 1 && civil.year <= 9999) {
    try {
      const lunar=Solar.fromYmdHms(civil.year,civil.month,civil.day,hour,minute,0).getLunar();
      year=lunar.getYear();
      const index=Array.from("寅卯辰巳午未申酉戌亥子丑").indexOf(lunar.getMonthZhiExact());
      if (index >= 0) month=index+1;
    } catch { /* Unsupported dates retain the reference's civil fallback. */ }
  }
  return {nanjiLunarYear:year,nanjiSolarMonth:month,nanjiHourZhi:BRANCHES[Math.floor((hour+1)/2)%12] || "子"};
}

export function readNanjiSettings(source: Record<string, unknown>, date: string, time?: string): NanjiSettings {
  const sourceNumber = (key: string, fallback: number | ""): number | "" => {
    const value = source[key];
    const number = value === "" || value == null ? NaN : Number(value);
    return Number.isFinite(number) ? number : fallback;
  };
  const canonical = (value: unknown, options: string[][], fallback = "") =>
    options.find(([key, label]) => value === key || value === label)?.[0] ?? fallback;
  const anchors=nanjiBirthAnchors(date,time);
  return {
    nanjiMode: source.nanjiMode === "manual" ? "manual" : "solar",
    nanjiLunarYear: sourceNumber("nanjiLunarYear", anchors.nanjiLunarYear),
    nanjiSolarMonth: sourceNumber("nanjiSolarMonth", anchors.nanjiSolarMonth),
    nanjiHourZhi: String(source.nanjiHourZhi ?? anchors.nanjiHourZhi),
    nanjiAfterLichun: source.nanjiAfterLichun !== false && source.nanjiAfterLichun !== 0 && source.nanjiAfterLichun !== "0",
    nanjiDayGan: String(source.nanjiDayGan ?? ""),
    nanjiDayZhi: String(source.nanjiDayZhi ?? ""),
    nanjiSection: String(source.nanjiSection ?? ""),
    nanjiJianchu: canonical(source.nanjiJianchu, JIANCHU),
    nanjiXiu: canonical(source.nanjiXiu, XIU),
    nanjiPasswordCode: canonical(source.nanjiPasswordCode, PASSWORDS, "海異山同"),
    nanjiChart: Number(source.nanjiChart ?? 1),
    nanjiPalace: String(source.nanjiPalace ?? ""),
    nanjiDegree: sourceNumber("nanjiDegree", 1),
  };
}

export function nanjiSettingsError(settings: NanjiSettings): string {
  const integerInRange = (value: number | "", min: number, max: number) =>
    value === "" || (Number.isInteger(value) && value >= min && value <= max);
  if (settings.nanjiMode === "manual" && !integerInRange(settings.nanjiLunarYear, 1, 16799)) return "历年须为 1 至 16799 的整数。";
  if (settings.nanjiMode === "manual" && !integerInRange(settings.nanjiSolarMonth, 1, 12)) return "节月须为 1 至 12 的整数。";
  if (settings.nanjiDegree !== "" && (!Number.isFinite(settings.nanjiDegree) || settings.nanjiDegree < 0 || settings.nanjiDegree > 30)) return "宿度须在 0 至 30 之间。";
  return "";
}

export function NanjiOptions({ settings, setSettings }: {
  settings: NanjiSettings;
  setSettings: React.Dispatch<React.SetStateAction<NanjiSettings>>;
}) {
  const id = useId();
  const update = <K extends keyof NanjiSettings>(key: K, value: NanjiSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));
  const numeric = (key: "nanjiLunarYear" | "nanjiSolarMonth" | "nanjiDegree", label: string, min: number, max: number, step = 1) => (
    <div className="nanji-number-field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <TextInput id={`${id}-${key}`} type="number" min={min} max={max} step={step} value={settings[key]}
        onChange={(event) => update(key, event.target.value === "" ? "" : event.target.valueAsNumber)} />
    </div>
  );
  return <>
    <FieldSelect label="起盘方式" value={settings.nanjiMode} onChange={(value) => update("nanjiMode", value)}
      options={[{ value: "solar", label: "公历精算" }, { value: "manual", label: "手动古法" }]} />
    <FieldSelect label="宫部" value={settings.nanjiSection} onChange={(value) => update("nanjiSection", value)}
      options={[automatic("按本命（自出）"), ...BRANCHES.map((branch) => ({ value: `${branch}部`, label: `${branch}部` }))]} />
    <FieldSelect label="建除" value={settings.nanjiJianchu} onChange={(value) => update("nanjiJianchu", value)} options={[automatic("缺省（建）"), ...pairs(JIANCHU)]} />
    <FieldSelect label="二十八宿" value={settings.nanjiXiu} onChange={(value) => update("nanjiXiu", value)} options={[automatic("缺省（角）"), ...pairs(XIU)]} />
    <FieldSelect label="密码" value={settings.nanjiPasswordCode} onChange={(value) => update("nanjiPasswordCode", value)} options={pairs(PASSWORDS)} />
    <FieldSelect label="星图" value={settings.nanjiChart} onChange={(value) => update("nanjiChart", value)}
      options={Array.from({ length: 18 }, (_, i) => ({ value: i + 1, label: `第${i + 1}图` }))} />
    <FieldSelect label="推演宫" value={settings.nanjiPalace} onChange={(value) => update("nanjiPalace", value)} options={[automatic("按宫部（自出）"), ...choices(BRANCHES)]} />
    {numeric("nanjiDegree", "宿度", 0, 30, 0.5)}
    {settings.nanjiMode === "manual" && <>
      <div className="shusuan-options-pair shusuan-options-pair--short">
        {numeric("nanjiLunarYear", "历年", 1, 16799)}
        {numeric("nanjiSolarMonth", "节月", 1, 12)}
        <FieldSelect label="时支" value={settings.nanjiHourZhi} onChange={(value) => update("nanjiHourZhi", value)} options={choices(BRANCHES)} />
        <FieldSelect label="立春" value={settings.nanjiAfterLichun ? "1" : "0"} onChange={(value) => update("nanjiAfterLichun", value === "1")}
          options={[{ value: "1", label: "立春后" }, { value: "0", label: "立春前" }]} />
      </div>
      <FieldSelect label="日干" value={settings.nanjiDayGan} onChange={(value) => update("nanjiDayGan", value)} options={[automatic("自出（按出生时刻）"), ...choices(STEMS)]} />
      <FieldSelect label="日支" value={settings.nanjiDayZhi} onChange={(value) => update("nanjiDayZhi", value)} options={[automatic("自出（本命日支）"), ...choices(BRANCHES)]} />
    </>}
  </>;
}
