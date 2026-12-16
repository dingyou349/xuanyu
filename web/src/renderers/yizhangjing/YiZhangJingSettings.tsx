import { Button } from "@/components/ui/button";
import { FieldSelect, SidebarSection, SwitchField } from "../../components/shared";
import type { YiZhangJingOpts } from "../../platform/yizhangjing";

type Preset = "guben" | "michuan" | "define" | "chuangong" | "tongxing";
type Settings = Required<YiZhangJingOpts> & { yizhangjingPreset: Preset };

const YIZHANGJING_PRESET_LABELS: Record<Preset, string> = {
  guben: "古本正统", michuan: "秘传口诀", define: "定义版", chuangong: "串宫压运", tongxing: "通行简法",
};

// The presets mirror the reference's controls. 神煞合参 is independent of the preset.
const base: Omit<Settings, "yizhangjingPreset" | "shenshaLayer"> = {
  shunniRule: "yangNanYinNv", mingGongMethod: "shiShang", dayunLength: 7, dayunStartAge: "mi",
  xiaoxianStart: "ri", xiaoxianDir: "chart", annualMethod: "xiaoxian", flowShenSet: "A",
  zaoZiAdjust: false, gradeSet: "standard", starNaming: "A", daoTerm: "gui", chongfanKou: "alpha",
  tongxianShow: true, dingYue: "nongli", leapRule: "half",
};
const presets: Record<Preset, typeof base> = {
  michuan: base,
  guben: { ...base, shunniRule: "menShunNvNi", mingGongMethod: "shuZhiMao", dayunLength: 10, dayunStartAge: "age1", xiaoxianDir: "always" },
  define: { ...base, shunniRule: "menShunNvNi", mingGongMethod: "shuZhiMao", dayunLength: 10, dayunStartAge: "age1", annualMethod: "liunian", xiaoxianStart: "yue", zaoZiAdjust: true, tongxianShow: false, daoTerm: "edao", chongfanKou: "beta" },
  chuangong: { ...base, shunniRule: "menShunNvNi", mingGongMethod: "shuZhiMao", dayunLength: 10, dayunStartAge: "age1", annualMethod: "liunian", flowShenSet: "B", tongxianShow: false },
  tongxing: { ...base, shunniRule: "menShunNvNi", mingGongMethod: "shuZhiMao", dayunLength: 10, dayunStartAge: "age1", tongxianShow: false },
};
const storageKey = "xuanyu.yizhangjing.settings.v1";
const boolKeys = ["zaoZiAdjust", "tongxianShow", "shenshaLayer"] as const;
type StringSettingKey = Exclude<keyof typeof base, "dayunLength" | (typeof boolKeys)[number]>;
const stringChoices: { [K in StringSettingKey]: readonly Settings[K][] } = {
  shunniRule: ["yangNanYinNv", "menShunNvNi"], mingGongMethod: ["shiShang", "shuZhiMao"],
  dayunStartAge: ["mi", "age1"], xiaoxianStart: ["ri", "yue"], xiaoxianDir: ["chart", "always"],
  annualMethod: ["xiaoxian", "liunian"], flowShenSet: ["A", "B", "C"], gradeSet: ["standard", "variant"],
  starNaming: ["A", "B", "C"], daoTerm: ["gui", "edao"], chongfanKou: ["alpha", "beta"],
  dingYue: ["nongli", "jieqi"], leapRule: ["half", "midnight"],
};
const presetKeys = Object.keys(base) as (keyof typeof base)[];

function assignStringChoice<K extends StringSettingKey>(target: Settings, key: K, raw: unknown) {
  const allowed = stringChoices[key] as readonly string[];
  if (typeof raw === "string" && allowed.includes(raw)) target[key] = raw as Settings[K];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function readYiZhangJingSettings(options: unknown): Settings {
  const provided = record(options);
  let saved: Record<string, unknown> = {};
  try { saved = record(JSON.parse(localStorage.getItem(storageKey) || "{}")); } catch { /* use defaults */ }
  // An archived/previous chart owns its settings; do not fill gaps from unrelated preferences.
  const hasOwnSettings = [...presetKeys, "shenshaLayer", "yizhangjingPreset"].some(key => key in provided);
  const values = hasOwnSettings ? provided : saved;
  const rawPreset = String(values.yizhangjingPreset || "michuan") as Preset;
  const preset = Object.hasOwn(presets, rawPreset) ? rawPreset : "michuan";
  const result: Settings = { ...presets[preset], shenshaLayer: false, yizhangjingPreset: preset };
  for (const key of Object.keys(stringChoices) as StringSettingKey[]) {
    assignStringChoice(result, key, values[key]);
  }
  if (Number(values.dayunLength) === 7 || Number(values.dayunLength) === 10) result.dayunLength = Number(values.dayunLength);
  for (const key of boolKeys) if (typeof values[key] === "boolean") result[key] = values[key] as boolean;
  return result;
}

function yiZhangJingDeviationCount(settings: Settings): number {
  return presetKeys.filter(key => settings[key] !== presets[settings.yizhangjingPreset][key]).length;
}

export function yiZhangJingOptions(settings: Settings): Settings & { yizhangjingPresetName: string } {
  const deviation = yiZhangJingDeviationCount(settings);
  return { ...settings, yizhangjingPresetName: deviation ? "自定义" : YIZHANGJING_PRESET_LABELS[settings.yizhangjingPreset] };
}

export function saveYiZhangJingSettings(settings: Settings) {
  try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* current session still works */ }
}

export function YiZhangJingSettings({ settings, onChange, gender, onGenderChange, disabled = false }: {
  settings: Settings;
  onChange: (settings: Settings) => void;
  gender: "male" | "female";
  onGenderChange: (gender: "male" | "female") => void;
  disabled?: boolean;
}) {
  const change = <K extends keyof Settings>(key: K, value: Settings[K]) => onChange({ ...settings, [key]: value });
  const applyPreset = (preset: Preset) => onChange({ ...presets[preset], yizhangjingPreset: preset, shenshaLayer: settings.shenshaLayer });
  const deviation = yiZhangJingDeviationCount(settings);
  const select = (label: string, key: keyof Settings, choices: [string | number, string][], extraDisabled = false) =>
    <FieldSelect label={label} value={settings[key] as string | number} disabled={disabled || extraDisabled}
      onChange={value => change(key, value as never)} options={choices.map(([value, title]) => ({ value, label: title }))} />;

  return <SidebarSection title="一掌经选项" storageKey="yizhangjing.options">
    <div className="yizhangjing-settings-grid">
      <FieldSelect label="性别" value={gender} disabled={disabled} onChange={onGenderChange}
        options={[{ value: "male", label: "男" }, { value: "female", label: "女" }]} />
      <FieldSelect label="流派预设" value={deviation ? "custom" : settings.yizhangjingPreset} disabled={disabled}
        onChange={value => { if (value !== "custom") applyPreset(value as Preset); }}
        options={[
          ...(["guben", "michuan", "define", "chuangong", "tongxing"] as Preset[]).map(value => ({ value, label: `${YIZHANGJING_PRESET_LABELS[value]}${value === "michuan" ? " ★" : ""}` })),
          { value: "custom", label: "自定义", disabled: !deviation },
        ]} />
      {deviation > 0 && <div className="yizhangjing-deviation"><span>已改 {deviation} 项</span>
        <Button size="sm" disabled={disabled} onClick={() => applyPreset(settings.yizhangjingPreset)} variant="outline" type="button">还原「{YIZHANGJING_PRESET_LABELS[settings.yizhangjingPreset]}」</Button></div>}
      {select("顺逆规则", "shunniRule", [["yangNanYinNv", "阳男阴女"], ["menShunNvNi", "男顺女逆"]])}
      {select("命宫定法", "mingGongMethod", [["shiShang", "时上起命"], ["shuZhiMao", "数至卯"]])}
      {select("定月法", "dingYue", [["nongli", "农历月"], ["jieqi", "节气月"]])}
      {select("闰月细则", "leapRule", [["half", "十五折半"], ["midnight", "夜半折半"]], settings.dingYue === "jieqi")}
      {select("星名系统", "starNaming", [["A", "A·主流"], ["B", "B·异名"], ["C", "C·改名"]])}
      {select("六道术语", "daoTerm", [["gui", "鬼道·修罗道"], ["edao", "饿鬼道·阿修罗道"]])}
      {select("品级分类", "gradeSet", [["standard", "主流"], ["variant", "变体·天驿归凶"]])}
      {select("大限运长", "dayunLength", [[7, "一宫7年"], [10, "一宫10年"]])}
      {select("大限起运", "dayunStartAge", [["mi", "秘传起运"], ["age1", "1岁连续"]])}
      {select("逐年法", "annualMethod", [["xiaoxian", "小限"], ["liunian", "流年十二神"]])}
      {settings.annualMethod === "xiaoxian" ? <>
        {select("小限起宫", "xiaoxianStart", [["ri", "日柱宫"], ["yue", "月柱宫"]])}
        {select("小限顺逆", "xiaoxianDir", [["chart", "随盘向"], ["always", "一律顺行"]])}
      </> : select("流年十二神", "flowShenSet", [["A", "甲组·太阳系"], ["B", "乙组·六合系"], ["C", "丙组·岁破系"]])}
      {select("重犯口诀", "chongfanKou", [["alpha", "常见组"], ["beta", "异传组"]])}
      <SwitchField label="早子调宫" checked={settings.zaoZiAdjust} disabled={disabled} onChange={value => change("zaoZiAdjust", value)} />
      <SwitchField label="童限" checked={settings.tongxianShow} disabled={disabled} onChange={value => change("tongxianShow", value)} />
      <SwitchField label="神煞合参" checked={settings.shenshaLayer} disabled={disabled} onChange={value => change("shenshaLayer", value)} />
    </div>
  </SidebarSection>;
}
