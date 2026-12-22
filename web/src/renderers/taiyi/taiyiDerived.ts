import {
  TAIYI_ACCUM_OPTIONS,
  TAIYI_DAY_CONST_OPTIONS,
  TAIYI_STYLE_OPTIONS,
  TAIYI_YEAR_BOUND_OPTIONS,
  resolveTaiyiDayConst,
  resolveTaiyiYearBound,
} from "../../platform/taiyi/compute";
import { buildTaiyiDisplaySnapshot } from "../../platform/taiyi/displaySnapshot";
import * as Duanfa from "../../platform/taiyi/taiyiDuanfa.js";
import * as Shuli from "../../platform/taiyi/taiyiShuli.js";
import * as Geju from "../../platform/taiyi/taiyiGeju.js";
import * as Nayin from "../../platform/taiyi/taiyiNayin.js";
import * as Core from "../../platform/taiyi/TaiYiCore.js";
import {
  displayText,
  isRecord,
  type TaiyiDerivedState,
  type TaiyiDerivedSuccess,
  type TaiyiDoorInfo,
  type TaiyiGejuItem,
  type TaiyiHeShenInfo,
  type TaiyiOptionItem,
  type TaiyiPanData,
  type TaiyiShiJingItem,
  type TaiyiShuliInfo,
  type TaiyiVictoryInfo,
} from "./taiyiTypes";

export function computeTaiyiDerived(pan: TaiyiPanData | null): TaiyiDerivedState {
  if (!pan) return null;
  try {
    const geju = (Geju.computeGeju(pan) ?? []) as TaiyiGejuItem[];
    return {
      sanyuan: Duanfa.computeSanyuan(pan),
      taisuiAlias: Duanfa.computeTaisuiAlias(pan),
      shenSuan: Duanfa.computeShenSuan(pan),
      fenye: Duanfa.computeFenye(pan),
      door: Duanfa.activeDoorJixiong(pan) as TaiyiDoorInfo | null | undefined,
      ehui: Duanfa.computeEhui(pan),
      limitYun: Duanfa.computeLimitYun(pan),
      shiJing: Duanfa.computeShiJing(pan) as TaiyiShiJingItem[] | null | undefined,
      wuziyuan: Duanfa.computeWuziyuan(pan),
      heShen: Duanfa.computeHeShen(pan) as TaiyiHeShenInfo | null | undefined,
      shuli: Shuli.computeTaiyiShuli(pan) as TaiyiShuliInfo | null | undefined,
      geju,
      nayin: Nayin.computeTaiyiNayin(pan),
      victory: Duanfa.computeVictory(pan, geju) as TaiyiVictoryInfo | null | undefined,
      snapshot: (Core.buildTaiyiSnapshotLines(pan) ?? []) as string[],
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export function resolveTaiyiStyleLabel(style: number): string {
  const list = TAIYI_STYLE_OPTIONS as readonly TaiyiOptionItem[];
  return list.find((o) => Number(o.value) === Number(style))?.label ?? (Number(style) === 5 ? "太乙命法" : "");
}

export function resolveTaiyiAccumLabel(tn: number): string {
  const list = TAIYI_ACCUM_OPTIONS as readonly TaiyiOptionItem[];
  return list.find((o) => Number(o.value) === Number(tn))?.label ?? "";
}

export function resolveTaiyiYearBoundLabel(value: unknown): string {
  const v = resolveTaiyiYearBound(value);
  return (TAIYI_YEAR_BOUND_OPTIONS as readonly TaiyiOptionItem[]).find((o) => o.value === v)?.label ?? "";
}

export function resolveTaiyiDayConstLabel(value: unknown): string {
  const v = resolveTaiyiDayConst(value);
  return (TAIYI_DAY_CONST_OPTIONS as readonly TaiyiOptionItem[]).find((o) => o.value === v)?.label ?? "";
}

export function buildTaiyiAiSnapshotLines(args: {
  pan: TaiyiPanData;
  derived: TaiyiDerivedSuccess | null;
  schoolBasis: string | null | undefined;
  nongli?: Record<string, unknown> | null;
  displaySource: "backend" | "local" | "none";
  date?: unknown;
  time?: unknown;
  zone?: unknown;
  cityName: string;
  latitude?: string | number;
  longitude?: string | number;
  timeBasis: "direct" | "trueSolar";
  after23: number;
  gameLabel: string;
  juText: string | null;
}): string[] {
  const {
    pan,
    derived: d,
    schoolBasis,
    nongli,
    displaySource,
    date,
    time,
    zone,
    cityName,
    latitude,
    longitude,
    timeBasis,
    after23,
    gameLabel,
    juText,
  } = args;
  const s = displayText;
  const pillars = isRecord(pan.ganzhi) ? pan.ganzhi : null;
  const fourPillars = pillars
    ? [pillars.year, pillars.month, pillars.day, pillars.time].filter(Boolean).join(" ")
    : displaySource === "local" && nongli
      ? [nongli.yearJieqi || nongli.year, nongli.monthGanZi, nongli.dayGanZi, nongli.time].filter(Boolean).join(" ")
      : "";
  const jieDelta = pan.jiedelta || (displaySource === "local" && typeof nongli?.jiedelta === "string" ? nongli.jiedelta : "");
  const palaceRows = Array.isArray(pan.palace16) ? pan.palace16 : [];
  return [
    ...(schoolBasis ? [`[流派与底盘口径]\n${schoolBasis}`] : []),
    `起盘时间：${date ? `${date} ${time || ""}`.trim() : "暂无数据"}${zone ? `（UTC${zone}）` : ""}${jieDelta ? `；${jieDelta}` : ""}`,
    `地点：${cityName || (latitude !== undefined && longitude !== undefined ? `${latitude}, ${longitude}` : "暂无数据")}；时间基准：${timeBasis === "trueSolar" ? "真太阳时" : "直接时间"}；${after23 === 1 ? "23点" : "24点"}换日`,
    `四柱：${fourPillars || "暂无数据"}`,
    `博弈分析：${gameLabel}`,
    `局：${s(juText)}${pan.kook?.year ? ` · ${pan.kook.year}` : ""}`,
    `太乙：${s(pan.taiyiNum)} · ${s(pan.taiyiPalace)}；文昌：${s(pan.skyeyes)}；始击：${s(pan.sf)}；太岁：${s(pan.taishui)}；合神：${s(pan.hegod)}；计神：${s(pan.jigod)}`,
    `主算/客算/定算：${s(pan.homeCal)} / ${s(pan.awayCal)} / ${s(pan.setCal)}；主大将/客大将/定大将：${s(pan.homeGeneral)} / ${s(pan.awayGeneral)} / ${s(pan.setGeneral)}；主参将/客参将/定参将：${s(pan.homeVGen)} / ${s(pan.awayVGen)} / ${s(pan.setVGen)}`,
    ...palaceRows.map(
      (row) => `· ${row.palace}：${Array.isArray(row.items) && row.items.length ? row.items.join("、") : "无临宫星曜"}`,
    ),
    ...(d
      ? [
          `断法：三垣 ${s(d.sanyuan)}；太岁古名 ${s(d.taisuiAlias)}；参将之算 ${s(d.shenSuan)}；分野 ${s(d.fenye)}；八门吉凶 ${s(d.door)}；厄会 ${s(d.ehui)}；限运 ${s(d.limitYun)}；十精 ${s(d.shiJing)}；五子元 ${s(d.wuziyuan)}；合神 ${s(d.heShen)}`,
          `数理：${s(d.shuli)}；格局：${s(d.geju)}；纳音：${s(d.nayin)}；胜负：${s(d.victory)}`,
        ]
      : ["断法/数理：暂无数据"]),
  ];
}

export function buildTaiyiFormattedSnapshot(args: {
  pan: TaiyiPanData;
  dateStr: string;
  timeStr: string;
  style: number;
  tn: number;
  timeBasis: "direct" | "trueSolar";
  after23: number;
  yearBound?: "pillar" | "lunar";
  dayConst?: "sync" | "literal";
  displaySource: "backend" | "local" | "none";
  gameLabel: string;
  includeRealtimeMeta?: boolean;
}): string {
  const { pan, dateStr, timeStr, style, tn, timeBasis, after23, yearBound, dayConst, displaySource, gameLabel, includeRealtimeMeta } = args;
  const styleLabel = resolveTaiyiStyleLabel(style);
  const accumLabel = resolveTaiyiAccumLabel(tn);
  const yb = resolveTaiyiYearBound(yearBound);
  const dc = resolveTaiyiDayConst(dayConst);
  return (
    buildTaiyiDisplaySnapshot({
      ...pan,
      dateStr: pan.dateStr || dateStr,
      timeStr: pan.timeStr || timeStr,
      ...(includeRealtimeMeta
        ? {
            realSunTime: typeof pan.realSunTime === "string" ? pan.realSunTime : "",
            lunarText: pan.lunarText || "",
          }
        : {}),
      options: {
        styleLabel,
        accumLabel,
        methodLabel: accumLabel,
        sexLabel: pan.zhao || "",
        timeBasisLabel: timeBasis === "trueSolar" ? "真太阳时" : "直接时间",
        daySwitchLabel: displaySource === "backend" ? (after23 ? "23点算第二天" : "24点算第二天") : "本地兜底",
        jiStyle: style,
        yearBound: yb,
        dayConst: dc,
        yearBoundLabel: resolveTaiyiYearBoundLabel(yb),
        dayConstLabel: resolveTaiyiDayConstLabel(dc),
        gameTheoryLabel: gameLabel,
      },
    }) || ""
  );
}
