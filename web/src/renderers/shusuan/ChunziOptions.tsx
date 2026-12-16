import React, { useId } from "react";
import { Solar } from "lunar-javascript";
import { TextInput, FieldSelect } from "../../components/shared";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";

const branches = Array.from("子丑寅卯辰巳午未申酉戌亥");
const mansions = [["角","角"],["亢","亢"],["氐","氐"],["房","房"],["心","心"],["尾","尾"],["箕","箕"],
  ["斗","斗"],["牛","牛"],["女","女"],["虛","虚"],["危","危"],["室","室"],["壁","壁"],
  ["奎","奎"],["婁","娄"],["胃","胃"],["昴","昴"],["畢","毕"],["觜","觜"],["參","参"],
  ["井","井"],["鬼","鬼"],["柳","柳"],["星","星"],["張","张"],["翼","翼"],["軫","轸"]];

export interface ChunziSettings {
  chunziKeMode: string;
  chunziKe: number;
  chunziLunarMode: string;
  chunziLunarMonth: number | "";
  chunziLunarDay: number | "";
  chunziMansion: string;
  chunziHourBranch: string;
  chunziResultLimit: number;
  chunziLookupCode: string;
  chunziKeyword: string;
  chunziTags: string;
}

export function chunziBirthAnchors(date: string): Pick<ChunziSettings, "chunziLunarMonth" | "chunziLunarDay"> {
  const civil = parseCivilInputDate(date);
  if (!civil) return { chunziLunarMonth: "", chunziLunarDay: "" };
  if (civil.year >= 1 && civil.year <= 9999) {
    try {
      const lunar = Solar.fromYmd(civil.year, civil.month, civil.day).getLunar();
      return { chunziLunarMonth: Math.abs(lunar.getMonth()), chunziLunarDay: lunar.getDay() };
    } catch { /* Keep the reference's civil fallback outside the lunar calendar's domain. */ }
  }
  return { chunziLunarMonth: civil.month, chunziLunarDay: Math.min(civil.day, 30) };
}

export function readChunziSettings(source: Record<string, unknown>, result: Record<string, unknown>, date = ""): ChunziSettings {
  const number = (value: unknown, fallback: number | "") => {
    const n = value == null || value === "" ? NaN : Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const anchors = chunziBirthAnchors(date);
  const keMode = typeof source.chunziKeMode === "string" && ["manual", "none"].includes(source.chunziKeMode) ? source.chunziKeMode : "auto";
  const lunarMode = typeof source.chunziLunarMode === "string" && ["manual", "none"].includes(source.chunziLunarMode) ? source.chunziLunarMode : "auto";
  return {
    chunziKeMode: keMode,
    chunziKe: number(source.chunziKe, 3) as number,
    chunziLunarMode: lunarMode,
    chunziLunarMonth: number(source.chunziLunarMonth, number(result.lunarMonth, anchors.chunziLunarMonth)),
    chunziLunarDay: number(source.chunziLunarDay, number(result.lunarDay, anchors.chunziLunarDay)),
    chunziMansion: mansions.find(([value, label]) => value === source.chunziMansion || label === source.chunziMansion)?.[0] ?? "",
    chunziHourBranch: String(source.chunziHourBranch ?? ""),
    chunziResultLimit: number(source.chunziResultLimit, 20) as number,
    chunziLookupCode: String(source.chunziLookupCode ?? ""),
    chunziKeyword: String(source.chunziKeyword ?? ""),
    chunziTags: String(source.chunziTags ?? ""),
  };
}

export function chunziSettingsError(settings: ChunziSettings): string {
  if (settings.chunziLunarMode !== "manual") return "";
  if (!Number.isInteger(settings.chunziLunarMonth) || Number(settings.chunziLunarMonth) < 1 || Number(settings.chunziLunarMonth) > 12)
    return "农历月须为 1 至 12 的整数。";
  if (!Number.isInteger(settings.chunziLunarDay) || Number(settings.chunziLunarDay) < 1 || Number(settings.chunziLunarDay) > 30)
    return "农历日须为 1 至 30 的整数。";
  return "";
}

export function ChunziOptions({ settings, setSettings }: {
  settings: ChunziSettings; setSettings: React.Dispatch<React.SetStateAction<ChunziSettings>>;
}) {
  const id = useId();
  const update = <K extends keyof ChunziSettings>(key: K, value: ChunziSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));
  const numeric = (key: "chunziLunarMonth" | "chunziLunarDay", label: string, max: number) =>
    <div className="nanji-number-field"><label htmlFor={`${id}-${key}`}>{label}</label>
      <TextInput id={`${id}-${key}`} type="number" min={1} max={max} step={1} value={settings[key]}
        onChange={(event) => update(key, event.target.value === "" ? "" : event.target.valueAsNumber)} />
    </div>;
  const textField = (key: "chunziLookupCode" | "chunziKeyword" | "chunziTags", label: string, placeholder: string, maxLength: number) =>
    <div className="nanji-number-field"><label htmlFor={`${id}-${key}`}>{label}</label>
      <TextInput id={`${id}-${key}`} maxLength={maxLength} value={settings[key]} placeholder={placeholder}
        onChange={(event) => update(key, event.target.value)} />
    </div>;
  return <>
    <FieldSelect label="刻法（仅标注）" value={settings.chunziKeMode} onChange={(value) => update("chunziKeMode", value)}
      title="刻数用于起盘信息标注；候选条文以原书数据为准。"
      options={[{ value:"auto", label:"自动换算" }, { value:"manual", label:"手动指定" }, { value:"none", label:"不取刻数" }]} />
    {settings.chunziKeMode === "manual" && <FieldSelect label="刻数（仅标注）" value={settings.chunziKe} onChange={(value) => update("chunziKe", value)}
      options={Array.from({length:10}, (_, i) => ({ value:i + 1, label:`${i + 1}刻` }))} />}
    <FieldSelect label="月日匹配" value={settings.chunziLunarMode} onChange={(value) => update("chunziLunarMode", value)}
      options={[{ value:"auto", label:"随当前日期" }, { value:"manual", label:"手动月日" }, { value:"none", label:"关闭" }]} />
    {settings.chunziLunarMode === "manual" && <div className="shusuan-options-pair shusuan-options-pair--short">
      {numeric("chunziLunarMonth", "农历月", 12)}{numeric("chunziLunarDay", "农历日", 30)}
    </div>}
    <FieldSelect label="宿名" value={settings.chunziMansion} onChange={(value) => update("chunziMansion", value)}
      options={[{ value:"", label:"缺省（室）" }, ...mansions.map(([value, label]) => ({ value:value!, label:label! }))]} />
    <FieldSelect label="时辰" value={settings.chunziHourBranch} onChange={(value) => update("chunziHourBranch", value)}
      options={[{ value:"", label:"按本命时支" }, ...branches.map((value) => ({ value, label:value }))]} />
    <FieldSelect label="显示数量" value={settings.chunziResultLimit} onChange={(value) => update("chunziResultLimit", value)}
      options={[10,20,30,50].map((value) => ({ value, label:`${value}条` }))} />
    {textField("chunziLookupCode", "条文代码", "可批量：毕龙6巳、室巨9未", 512)}
    {textField("chunziKeyword", "关键词", "如：先去父、妻宫", 256)}
    {textField("chunziTags", "多标签", "逗号分隔，如：先去父,石皮", 512)}
  </>;
}
