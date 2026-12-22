import { DIRECT_TRUE_TIME_OPTIONS, TRUE_DIRECT_TIME_OPTIONS } from "../../components/time/civilTimeOptions";
import { TextInput, FieldSelect, SidebarSection, type FieldSelectOption } from "../../components/shared";
import { FieldRow } from "../../components/shared/FieldLayout";
import { PAIPAN_OPTIONS, SCHOOL_OPTIONS, qijuMethodOptionsFor, qijuMethodSelectValue,
  ZHISHI_OPTIONS, KONG_MODE_OPTIONS, MA_MODE_OPTIONS, YIXING_OPTIONS, ZHIRUN_LEAP_OPTIONS,
  GODS_PRESET_OPTIONS, JIGONG_MODE_OPTIONS, ANGAN_MODE_OPTIONS, SHIFT_ZHIFU_OPTIONS,
  YEARJIA_JU_OPTIONS, DAYJIA_JU_OPTIONS, KEJIA_FENDUN_OPTIONS, JINHAN_MENPAI_OPTIONS,
  YUEJIA_QIJU_OPTIONS, godsPresetApplies } from "../../platform/qimen/DunJiaOptions.js";
import { TAIYI_ACCUM_OPTIONS, TAIYI_DAY_CONST_OPTIONS, TAIYI_STYLE_OPTIONS, TAIYI_YEAR_BOUND_OPTIONS } from "../../platform/sanshi";
import { TAIYI_SCHOOL_OPTIONS } from "../../platform/taiyi/taiyiSchool.js";
import { ASC_RA_OPTIONS, normalizeAscRaMode } from "../../platform/suzhan/ascRaMode";
import { normalizeQimenOverlayOptions } from "../../platform/qimen/qimenOverlays.js";
import { ASTRO_SIDEBAR_HOUSES, ASTRO_SIDEBAR_ZODIACS } from "../astroSettings/AstroSidebarSelect";
import { QiMenJianChuField } from "../qimen/QiMenJianChu";
import { QiMenOverlayControls } from "../qimen/QiMenOverlay";
import { asSanshiSourceChart, isRecord } from "./sanshiTypes";

type Value = string | number | boolean;
type Choice = { value: string | number; label: string };
type ExtraField = { key: string; label: string; options: readonly Choice[]; defaultValue: Value; boolean?: boolean };
const choices = <T extends string | number,>(...pairs: [T, string][]): { value: T; label: string }[] => pairs.map(([value, label]) => ({ value, label }));
const binary = (off: string, on: string) => choices([0, off], [1, on]);

const SANSHI_EXTRA_FIELDS: ExtraField[] = [
  { key:"zhiShiType", label:"值使", options:ZHISHI_OPTIONS, defaultValue:0 },
  { key:"kongMode", label:"空亡", options:KONG_MODE_OPTIONS, defaultValue:"day" },
  { key:"yimaMode", label:"驿马", options:MA_MODE_OPTIONS, defaultValue:"day" },
  { key:"shiftPalace", label:"移星", options:YIXING_OPTIONS, defaultValue:0 },
  { key:"fengJu", label:"封局", options:binary("未封局", "已封局"), defaultValue:false, boolean:true },
  { key:"zhirunLeapDays", label:"置闰天数", options:ZHIRUN_LEAP_OPTIONS, defaultValue:9 },
  { key:"yearJiaJu", label:"年家定局", options:YEARJIA_JU_OPTIONS, defaultValue:"sanyuan" },
  { key:"dayJiaJu", label:"日家定局", options:DAYJIA_JU_OPTIONS, defaultValue:"yiyuan" },
  { key:"keJiaFenDun", label:"刻家分遁", options:KEJIA_FENDUN_OPTIONS, defaultValue:"zihou" },
  { key:"keZiZhengHuanShi", label:"子正换时", options:binary("子时23点起", "子正0点换时"), defaultValue:false, boolean:true },
  { key:"jinhanMenPai", label:"八门排法", options:JINHAN_MENPAI_OPTIONS, defaultValue:"book" },
  { key:"yueJiaQiJuType", label:"月家起局", options:YUEJIA_QIJU_OPTIONS, defaultValue:0 },
  { key:"godsPreset", label:"八神取神", options:GODS_PRESET_OPTIONS, defaultValue:"baihu_xuanwu" },
  { key:"jiGongMode", label:"中宫寄宫", options:JIGONG_MODE_OPTIONS, defaultValue:"kun" },
  { key:"anGanMode", label:"暗干", options:ANGAN_MODE_OPTIONS, defaultValue:"off" },
  { key:"showAnZhi", label:"暗支（随暗干）", options:binary("不显示", "显示"), defaultValue:false, boolean:true },
  { key:"kongMarkBoth", label:"空亡标注", options:binary("单一模式", "日空时空并标"), defaultValue:false, boolean:true },
  { key:"showAllKong", label:"四柱空亡", options:binary("不显示", "显示年月日时空"), defaultValue:false, boolean:true },
  { key:"shiftZhiFuMode", label:"移星值符", options:SHIFT_ZHIFU_OPTIONS, defaultValue:"follow" },
  ...["feiXingShun", "feiMenShun", "feiShenShun"].map((key,index) => ({ key, label:["九星飞法", "九门飞法", "九神飞法"][index], options:binary("阳顺阴逆", "两遁皆顺飞"), defaultValue:false, boolean:true })),
  { key:"feiMenZhongCan", label:"中门飞宫", options:binary("不参与", "参与飞宫"), defaultValue:true, boolean:true },
  { key:"feiMenZhongShow", label:"中宫门位显示", options:binary("留空", "标中"), defaultValue:false, boolean:true },
  ...["mixTian", "mixXing", "mixMen", "mixShen"].map((key,index) => ({ key, label:["天盘层", "九星层", "八门层", "九神层"][index], options:choices(["", "默认"], ["zhuan", "转盘"], ["fei", "飞盘"]), defaultValue:"" })),
  { key:"gameTheory", label:"博弈", options:binary("关闭", "开启"), defaultValue:0 },
  { key:"taiyiYearBound", label:"年月计交界", options:TAIYI_YEAR_BOUND_OPTIONS, defaultValue:"pillar" },
  { key:"taiyiDayConst", label:"日计积日", options:TAIYI_DAY_CONST_OPTIONS, defaultValue:"sync" },
  ...Object.entries(TAIYI_SCHOOL_OPTIONS).map(([key, options]) => ({
    key:`taiyiSchool_${key}`, label:({ jishen:"计神方向", wenchang:"文昌重留", keJianChen:"客算间辰", sanji:"三基起宫", youshen:"游神方向" } as Record<string, string>)[key] || key,
    options:options as Choice[], defaultValue:"default",
  })),
  { key:"seHaiMethod", label:"涉害取舍", options:choices(["app","仅下贼上（默认）"],["standard","标准深浅两向"],["mengzhongji","直取孟仲季"]), defaultValue:"app" },
  { key:"seHaiBoundary", label:"涉害起讫", options:choices(["app","计起点不计本家（默认）"],["both","两端皆计"],["neither","皆不计"]), defaultValue:"app" },
  { key:"shiRuKe", label:"始入课", options:binary("并入重审", "单列·九法变十法"), defaultValue:false, boolean:true },
  { key:"yearShenShaSort", label:"年神排序", options:choices(["sanyuan","四利三元序"],["suigui","太岁排轮"]), defaultValue:"sanyuan" },
  { key:"yinyangSystem", label:"昼夜阳阴归属", options:choices(["danmu","旦暮系"],["yinyang","星历阳阴系"]), defaultValue:"danmu" },
  { key:"tuWangShuai", label:"土旺衰", options:choices(["siji","四季月土旺"],["huotu","火土同宫"]), defaultValue:"siji" },
];

export function initialSanshiExtras(chart: unknown): Record<string, Value> {
  const params = asSanshiSourceChart(chart)?.params ?? {};
  const saved = isRecord(params.options) ? params.options : {};
  const taiyiSchoolSaved = isRecord(saved.taiyiSchool) ? saved.taiyiSchool : undefined;
  const result: Record<string, Value> = { ...normalizeQimenOverlayOptions(saved) };
  SANSHI_EXTRA_FIELDS.forEach(field => {
    const legacySchool = field.key.startsWith("taiyiSchool_") ? taiyiSchoolSaved?.[field.key.slice(12)] : undefined;
    const raw = saved[field.key] ?? legacySchool;
    if (field.boolean) {
      result[field.key] = raw === true || raw === 1 || raw === "1" ? true : raw === false || raw === 0 || raw === "0" ? false : field.defaultValue;
    } else {
      result[field.key] = field.options.find(item => String(item.value) === String(raw))?.value ?? field.defaultValue;
    }
  });
  // 三式有独立的宫制和黄道选项；新盘默认整宫制，不继承宿主命盘的设置。
  const hsys = saved.hsys ?? 0;
  result.hsys = ASTRO_SIDEBAR_HOUSES.find(item => String(item.value) === String(hsys))?.value ?? 0;
  result.zodiacal = Number(saved.zodiacal ?? 0) === 1 ? 1 : 0;
  result.siderealAyanamsa = String(saved.siderealAyanamsa || "lahiri");
  result.userAyanT0 = String(saved.userAyanT0 ?? "");
  result.userAyanDeg = String(saved.userAyanDeg ?? "");
  result.outerCoord = saved.outerCoord === "equatorial" ? "equatorial" : "ecliptic";
  if (saved.ascRaMode === "classic" || saved.ascRaMode === "improved") result.ascRaMode = saved.ascRaMode;
  result.showWeakSolid = saved.showWeakSolid !== false;
  return result;
}

function Field<T extends string | number>({ label, value, onChange, options, disabled, full }: {
  label: string; value: T; onChange: (value: T) => void; options: readonly FieldSelectOption<T>[];
  disabled?: boolean; full?: boolean;
}) {
  return <div className="min-w-0" data-settings-span={full ? "full" : undefined}>
    <FieldSelect label={label} ariaLabel={`三式${label}`} value={value} options={[...options]}
      onChange={onChange} disabled={disabled} density="compact" wrapValue />
  </div>;
}

function sectionTitle(label: string, selection?: string) {
  return <span className="flex min-w-0 items-baseline gap-2">
    <span className="shrink-0">{label}</span>
    {selection && <span aria-hidden="true" className="truncate font-normal text-xy-text-secondary" title={selection}>{selection}</span>}
  </span>;
}

type Props = {
  sex:number; setSex:(v:number)=>void; paiPanType:number; setPaiPanType:(v:number)=>void;
  school:string; setSchool:(v:string)=>void; qijuMethod:string; setQijuMethod:(v:string)=>void;
  shuziReportNumber:string; setShuziReportNumber:(v:string)=>void; taiyiStyle:number; setTaiyiStyle:(v:number)=>void;
  taiyiAccum:number; setTaiyiAccum:(v:number)=>void; timeAlg:number; setTimeAlg:(v:number)=>void;
  taiyiTimeBasis:"direct"|"trueSolar"; setTaiyiTimeBasis:(v:"direct"|"trueSolar")=>void;
  after23NewDay:number; setAfter23NewDay:(v:number)=>void; lateZiHourUseNextDay:number; setLateZiHourUseNextDay:(v:number)=>void;
  chartCategory:"shi"|"ming"; setChartCategory:(v:"shi"|"ming")=>void; faRelatedPeople:string; setFaRelatedPeople:(v:string)=>void;
  guireng:number; setGuireng:(v:number)=>void; yueJiangMethod:string; setYueJiangMethod:(v:string)=>void;
  fenZhouYe:string; setFenZhouYe:(v:string)=>void; question:string; setQuestion:(v:string)=>void;
  extra:Record<string,Value>; setExtra:(key:string,value:Value)=>void;
  zeriMode?:boolean;
};

export function SanShiOptions(p:Props) {
  const field = (key: string, { disabled, full }: { disabled?: boolean; full?: boolean } = {}) => {
    const spec = SANSHI_EXTRA_FIELDS.find(item => item.key === key)!;
    const current = spec.boolean ? (p.extra[key] ? 1 : 0) : p.extra[key] as string | number;
    return <Field key={key} label={spec.label} value={current} options={spec.options}
      disabled={disabled} full={full} onChange={value => p.setExtra(key, spec.boolean ? Number(value) === 1 : value)} />;
  };
  const zodiac = Number(p.extra.zodiacal) === 1 ? `sidereal:${p.extra.siderealAyanamsa}` : "tropical";
  const qimenCast = [
    ...(p.qijuMethod === "zhirun" && [3,4].includes(p.paiPanType) ? ["zhirunLeapDays"] : []),
    ...(p.paiPanType === 0 ? ["yearJiaJu"] : p.paiPanType === 1 ? ["yueJiaQiJuType"] : p.paiPanType === 2 ? ["dayJiaJu"] : p.paiPanType === 4 ? ["keJiaFenDun","keZiZhengHuanShi"] : p.paiPanType === 6 ? ["jinhanMenPai"] : []),
  ];
  const qimenLayout = ["godsPreset", "jiGongMode", "shiftPalace",
    ...(Number(p.extra.shiftPalace) ? ["shiftZhiFuMode"] : []), "anGanMode", "showAnZhi",
    ...(["飞盘","混合"].includes(p.school) ? ["feiXingShun","feiMenShun","feiShenShun","feiMenZhongCan", ...(p.extra.feiMenZhongCan === false ? ["feiMenZhongShow"] : [])] : []),
    ...(p.school === "混合" ? ["mixTian","mixXing","mixMen","mixShen"] : [])];
  const transitOptions = choices(["zhongqi", "中气过宫"], ["jieqi", "节气换将"], ["richan", "太阳过宫·日躔"]);
  return <div className="sanshi-option-grid">
    <FieldRow label="占问" htmlFor="sanshi-question" density="compact">
      <TextInput id="sanshi-question" aria-label="三式占问" value={p.question} maxLength={200} onChange={e => p.setQuestion(e.target.value)} placeholder="用一句话写下所问之事" />
    </FieldRow>
    <SidebarSection title="起课基准" storageKey="sanshi.options"><div className="xy-workbench-settings-grid">
      <Field label="奇门时间算法" value={p.timeAlg} onChange={p.setTimeAlg} options={TRUE_DIRECT_TIME_OPTIONS} />
      <Field label="性别" value={p.sex} onChange={p.setSex} options={choices([1,"男"],[0,"女"])} />
      <Field label="日界点" value={p.after23NewDay} onChange={p.setAfter23NewDay} options={choices([1,"23点算第二天"],[0,"24点算第二天"])} />
      <Field label="晚子时时干" value={p.lateZiHourUseNextDay} onChange={p.setLateZiHourUseNextDay} options={choices([1,"次日日干起子时"],[0,"当日日干起子时"])} />
    </div></SidebarSection>
    <SidebarSection title={sectionTitle("奇门流派", PAIPAN_OPTIONS.find((item: Choice) => item.value === p.paiPanType)?.label)}
      defaultOpen={false} storageKey="sanshi.qimen">
      <div className="xy-workbench-settings-grid">
        <Field label="奇门排盘体例" value={p.paiPanType} onChange={value => { p.setPaiPanType(value); }} options={PAIPAN_OPTIONS} full />
        <Field label="奇门盘式" value={p.school} onChange={p.setSchool} options={SCHOOL_OPTIONS} />
        <Field label="奇门起局法" value={qijuMethodSelectValue(p.paiPanType,p.qijuMethod)} onChange={p.setQijuMethod} options={qijuMethodOptionsFor(p.paiPanType)} />
        {p.qijuMethod === "shuzi" && <FieldRow label="报数" htmlFor="sanshi-shuzi-report-number" density="compact" className="col-span-full"><TextInput id="sanshi-shuzi-report-number" aria-label="三式奇门报数" value={p.shuziReportNumber} onChange={e => p.setShuziReportNumber(e.target.value)} /></FieldRow>}
        {qimenCast.map(key => field(key, { full: true }))}
        <Field label="奇门盘类" value={p.chartCategory} onChange={p.setChartCategory} options={choices<"shi" | "ming">(["shi", "事盘"], ["ming", "命盘"])} />
        {field("fengJu")}
        <FieldRow label="相关人员生年干" htmlFor="sanshi-related-people" density="compact" className="col-span-full"><TextInput id="sanshi-related-people" aria-label="三式相关人员生年干" value={p.faRelatedPeople} onChange={e => p.setFaRelatedPeople(e.target.value)} placeholder="如：甲，乙" /></FieldRow>
      </div>
      <h4 className="sanshi-setting-caption">排宫取值</h4>
      <div className="xy-workbench-settings-grid">
        {field("zhiShiType", { disabled: p.school !== "转盘", full: true })}
        {qimenLayout.map(key =>
          field(key, key === "godsPreset" ? { disabled: !godsPresetApplies({ school: p.school, mixShen: String(p.extra.mixShen || "") }) } : undefined),
        )}
        <QiMenOverlayControls options={{ ...normalizeQimenOverlayOptions(p.extra), school: p.school, mixXing: String(p.extra.mixXing ?? "") }}
          onOptionChange={p.setExtra} ariaLabelPrefix="三式" />
        <QiMenJianChuField show={p.extra.showJianChu === true} onChange={value => p.setExtra("showJianChu", value)} ariaLabelPrefix="三式" />
      </div>
      <h4 className="sanshi-setting-caption">空亡与驿马</h4>
      <div className="xy-workbench-settings-grid">
        {["kongMode", "yimaMode", "kongMarkBoth", "showAllKong"].map(key => field(key))}
      </div>
    </SidebarSection>
    <SidebarSection title={sectionTitle("太乙流派", TAIYI_STYLE_OPTIONS.find((item: Choice) => item.value === p.taiyiStyle)?.label)}
      defaultOpen={false} storageKey="sanshi.taiyi"><div className="xy-workbench-settings-grid">
      <Field label="太乙计类" value={p.taiyiStyle} onChange={p.setTaiyiStyle} options={TAIYI_STYLE_OPTIONS} disabled={p.zeriMode} />
      <Field label="太乙积年法" value={p.taiyiAccum} onChange={p.setTaiyiAccum} options={TAIYI_ACCUM_OPTIONS} />
      <Field label="太乙时间基准" value={p.taiyiTimeBasis} onChange={p.setTaiyiTimeBasis} options={DIRECT_TRUE_TIME_OPTIONS} disabled={p.zeriMode} />
      {field("taiyiYearBound", { disabled: p.zeriMode })}
      {field("taiyiDayConst", { disabled: p.zeriMode })}
      {field("gameTheory", { disabled: p.zeriMode })}
      {Object.keys(TAIYI_SCHOOL_OPTIONS).map(key => field(`taiyiSchool_${key}`))}
    </div></SidebarSection>
    <SidebarSection title={sectionTitle("六壬流派", transitOptions.find(item => item.value === p.yueJiangMethod)?.label)}
      defaultOpen={false} storageKey="sanshi.liureng"><div className="xy-workbench-settings-grid">
      <Field label="六壬换将法" value={p.yueJiangMethod} onChange={p.setYueJiangMethod} options={transitOptions} full />
      <Field label="六壬贵人法" value={p.guireng} onChange={p.setGuireng} options={choices([0,"六壬法贵人"],[1,"遁甲法"],[2,"星占法贵人"],[3,"甲戊兼牛羊"],[4,"干合阳阴贵"])} />
      <Field label="六壬昼夜" value={p.fenZhouYe} onChange={p.setFenZhouYe} options={choices(["chenhun","晨昏分昼夜"],["maoyou","卯酉分昼夜"],["yinshen","寅申分昼夜"])} />
      {["seHaiMethod", "seHaiBoundary", "shiRuKe", "yearShenShaSort", "yinyangSystem", "tuWangShuai"].map(key =>
        field(key, { disabled: key === "yinyangSystem" && p.guireng !== 0, full: key === "seHaiBoundary" }))}
    </div></SidebarSection>
    <SidebarSection title={sectionTitle("星盘显示", zodiac === "tropical" ? "回归黄道" : "恒星黄道")}
      defaultOpen={false} storageKey="sanshi.sky"><div className="xy-workbench-settings-grid">
      <Field label="黄道" value={zodiac} onChange={value => { p.setExtra("zodiacal", value === "tropical" ? 0 : 1); if (value !== "tropical") p.setExtra("siderealAyanamsa", value.slice(9)); }} options={ASTRO_SIDEBAR_ZODIACS} full />
      {zodiac === "sidereal:user" && <>
        <FieldRow label="自定义参考历元 JD" htmlFor="sanshi-user-ayan-t0" density="compact" className="col-span-full"><TextInput id="sanshi-user-ayan-t0" aria-label="三式自定义岁差参考历元JD" type="number" value={String(p.extra.userAyanT0)} onChange={e => p.setExtra("userAyanT0", e.target.value)} /></FieldRow>
        <FieldRow label="自定义岁差角" htmlFor="sanshi-user-ayan-deg" density="compact" className="col-span-full"><TextInput id="sanshi-user-ayan-deg" aria-label="三式自定义岁差角" type="number" value={String(p.extra.userAyanDeg)} onChange={e => p.setExtra("userAyanDeg", e.target.value)} /></FieldRow>
      </>}
      <Field label="宫制" value={Number(p.extra.hsys)} onChange={v => p.setExtra("hsys",v)} options={ASTRO_SIDEBAR_HOUSES} full />
      <Field label="外圈坐标" value={String(p.extra.outerCoord)} onChange={v => p.setExtra("outerCoord",v)} options={choices(["ecliptic","黄道"],["equatorial","赤道"])} />
      <Field label="虚实" value={p.extra.showWeakSolid ? 1 : 0} onChange={v => p.setExtra("showWeakSolid",v === 1)} options={binary("隐藏","显示")} />
      {p.extra.outerCoord === "equatorial" && <Field label="上升取法" value={normalizeAscRaMode(p.extra.ascRaMode)}
        onChange={value => p.setExtra("ascRaMode", value)} options={ASC_RA_OPTIONS} full />}
    </div></SidebarSection>
  </div>;
}
