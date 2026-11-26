/**
 * 紫微「逐字引擎」适配器 —— 把本端参数交给原版引擎 `platform/zeri/ZiweiCalc.js` 计算。
 *
 * 为什么要走逐字引擎：本端 `platform/ziwei/ziweiCalculation.ts` 是**只覆盖 6 个开关的重写实现**，
 * 而「流派预设」的十档里有七档需要它不认识的开关（大限跨度/星集/天伤天使/借宫/太岁入卦/中限/活盘/气数位）。
 * 原版引擎（逐字随包在 `platform/zeri/`）已完整实现这些开关，且**产出形状与本端 `ZiWeiHouseData`
 * 字段一一对应**（实测 lifeHouseIndex / wuxingJuText / lifeMaster / bodyMaster / houses 全同），
 * 故这里做单点接入：把选项写进 `ZWEngineOptions` 单例（原版 UI 就是这么做的，引擎与 AI 快照都读它），
 * 再调 `calcZiwei`。
 *
 *  只在**有非默认开关**时使用（见 `ziweiExtraNeedsLocalEngine` / `ziweiNeedsLocalEngine`）：
 * 全默认仍走原路径，避免无谓的引擎切换与字节回归。
 */
import { calcZiwei } from "../zeri/ZiweiCalc.js";
import { detectPatterns } from "../zeri/ziweiPatterns.js";
import { ZWEngineOptions } from "../zeri/ziweiOptions.js";
import { readZiWeiEngineOptions, DEFAULT_ZIWEI_ENGINE_OPTIONS, type ZiWeiEngineOptions } from "./ziweiOptions";
import { readZiWeiExtraOptions } from "./ziweiExtraOptions";

export interface VerbatimZiweiResult {
  kind: "ziwei";
  engine: "ziwei-verbatim";
  chart: Record<string, any>;
  houses: any[];
  wuxingJuText: string;
  lifePalace: any;
  bodyPalace: any;
  dayMaster: string;
  lifeLord: string;
  bodyLord: string;
  patterns: any[];
  engineOptions: ZiWeiEngineOptions;
  extras: Record<string, unknown>;
}

function num(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** 与 `useTimeStepper` / 面板参数同口径的出生数据；缺经度时退回 0（引擎侧只用于真太阳时校正）。 */
function birthOf(params: Record<string, any>) {
  const lon = params.longitude ?? params.lon ?? params.gpsLon;
  const lat = params.latitude ?? params.lat ?? params.gpsLat;
  return {
    date: String(params.date ?? ""),
    time: String(params.time ?? ""),
    zone: String(params.zone ?? "+08:00"),
    lon: lon === undefined ? 0 : num(lon, 0),
    lat: lat === undefined ? 0 : num(lat, 0),
    gpsLon: lon === undefined ? 0 : num(lon, 0),
    gpsLat: lat === undefined ? 0 : num(lat, 0),
    ad: params.ad === undefined ? 1 : num(params.ad, 1),
    // 原版 `assembleNatalChart` 取 `Number(birth.gender) !== 0` → 0=女；本端参数是 male/female。
    gender: String(params.gender ?? "male") === "female" ? 0 : 1,
  };
}

export function calculateZiweiViaVerbatimEngine(params: Record<string, any>): VerbatimZiweiResult {
  const base = readZiWeiEngineOptions(params);
  const extras = readZiWeiExtraOptions(params);
  // 合并后的完整选项：6 个强类型键 + 扩展键（同名者以扩展键的校验结果为准，值域一致）。
  const merged: Record<string, unknown> = { ...base, ...extras };
  // 单例写入：原版引擎与 AI 快照都读 `ZWEngineOptions`（原版 UI 亦如此）。
  Object.assign(ZWEngineOptions as Record<string, unknown>, merged);

  const chart = calcZiwei(birthOf(params), {
    ...merged,
    // 日界两开关来自全局设置（原版 `ZiWeiMain` 同口径）；缺省沿用引擎默认。
    after23NewDay: params.after23NewDay,
    lateZiHourUseNextDay: params.lateZiHourUseNextDay,
  }) as Record<string, any>;

  if (!chart || !Array.isArray(chart.houses)) {
    throw new Error("紫微逐字引擎未返回有效盘面");
  }

  const patterns = (() => {
    try {
      return detectPatterns(chart) || [];
    } catch {
      return [];
    }
  })();

  const lifeIdx = Number(chart.lifeHouseIndex);
  const bodyIdx = Number(chart.bodyHouseIndex);
  const dayPillar = String(chart?.fourColumns?.day?.ganzi ?? chart?.nongli?.dayGanZi ?? "");
  return {
    kind: "ziwei",
    engine: "ziwei-verbatim",
    chart,
    houses: chart.houses,
    wuxingJuText: String(chart.wuxingJuText ?? ""),
    lifePalace: chart.houses[lifeIdx],
    bodyPalace: chart.houses[bodyIdx],
    dayMaster: dayPillar.charAt(0),
    lifeLord: String(chart.lifeMaster ?? ""),
    bodyLord: String(chart.bodyMaster ?? ""),
    patterns,
    engineOptions: base ?? { ...DEFAULT_ZIWEI_ENGINE_OPTIONS },
    extras,
  };
}
