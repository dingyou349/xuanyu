/** 宿盘事盘：保存同一次真实盘、输入和快照；载入前验证档案内部来源。 */
import { cloneJson, isObject, type ArchiveMetadata, type ArchiveRecord } from "../../archive/types";
import type { Chart } from "../../types";
import { customAyanamsaOf } from "../../renderers/astroSettings/astroCustomAyanamsa";
import { shiftAstroCivilTime } from "../../renderers/astroSettings/astroCivilStep";
import { buildSuzhanFields } from "./fieldsAdapter";
import { buildBoardChart, su28DataSupport, suzhanBoardSupport, suzhanCoordinate,
  type SuZhanBirth, type SuZhanChartBundle, type SuZhanChartOptions } from "./adapters";
import { buildSuzhanSnapshotText } from "./suzhanCore.js";
import { buildSuzhanSnapshotForMode } from "./ascRaMode";

export const SUZHAN_CASE_SCHEMA = "suzhan-case-v1";
const OPTION_KEYS = ["szchart", "szshape", "doubingSu28", "houseStartMode", "hsys", "zodiacal",
  "siderealAyanamsa", "userAyanT0", "userAyanDeg", "ascRaMode"] as const;
export interface SuZhanCaseSource {
  birth: SuZhanBirth;
  options: SuZhanChartOptions;
  bundle: SuZhanChartBundle;
  snapshot: string;
  planetDisplay: string[] | null;
}
export interface SuZhanCaseInput { birth: SuZhanBirth; options: SuZhanChartOptions }

function checkedBirth(raw: unknown): SuZhanBirth {
  if (!isObject(raw) || typeof raw.date !== "string" || typeof raw.time !== "string"
      || typeof raw.zone !== "string" || !raw.zone.trim()
      || (typeof raw.lat !== "number" && typeof raw.lat !== "string")
      || (typeof raw.lon !== "number" && typeof raw.lon !== "string")) throw Error("事盘时地缺失或无效。");
  try { shiftAstroCivilTime(raw.date, raw.time, "1m", 1); suzhanCoordinate(raw.lat, true); suzhanCoordinate(raw.lon, false); }
  catch { throw Error("事盘时地无效。"); }
  if (raw.gender !== undefined && raw.gender !== -1 && raw.gender !== 0 && raw.gender !== 1) throw Error("事盘性别无效。");
  if (raw.cityName !== undefined && typeof raw.cityName !== "string") throw Error("事盘地点名称无效。");
  return { date: raw.date, time: raw.time, zone: raw.zone, lat: raw.lat, lon: raw.lon,
    gender: raw.gender ?? -1, ...(raw.cityName !== undefined ? { cityName: raw.cityName } : {}) };
}
function checkedOptions(raw: unknown): SuZhanChartOptions {
  if (!isObject(raw)) throw Error("事盘盘式缺失。");
  const ranges: Array<[string, number, number]> = [["szchart", 0, 7], ["szshape", 0, 1],
    ["doubingSu28", 0, 8], ["houseStartMode", 0, 1], ["hsys", 0, 99], ["zodiacal", 0, 1]];
  for (const [key, min, max] of ranges) {
    const value = raw[key];
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) throw Error(`事盘${key}选项无效。`);
  }
  if (raw.siderealAyanamsa !== undefined && (typeof raw.siderealAyanamsa !== "string" || raw.siderealAyanamsa.length > 100))
    throw Error("事盘岁差选项无效。");
  for (const key of ["userAyanT0", "userAyanDeg"]) {
    if (raw[key] !== undefined && (typeof raw[key] !== "number" || !Number.isFinite(raw[key]))) throw Error("事盘自定义岁差无效。");
  }
  if (raw.ascRaMode !== undefined && raw.ascRaMode !== "improved" && raw.ascRaMode !== "classic")
    throw Error("事盘上升取法无效。");
  if ((raw.zodiacal === 1 || raw.doubingSu28 === 4) && typeof raw.siderealAyanamsa === "string"
      && raw.siderealAyanamsa.trim().toLowerCase() === "user") customAyanamsaOf(raw.userAyanT0, raw.userAyanDeg);
  return {
    szchart: raw.szchart as number, szshape: raw.szshape as number, doubingSu28: raw.doubingSu28 as number,
    houseStartMode: raw.houseStartMode as number, hsys: raw.hsys as number, zodiacal: raw.zodiacal as number,
    ...(typeof raw.siderealAyanamsa === "string" ? { siderealAyanamsa: raw.siderealAyanamsa } : {}),
    ...(typeof raw.userAyanT0 === "number" ? { userAyanT0: raw.userAyanT0 } : {}),
    ...(typeof raw.userAyanDeg === "number" ? { userAyanDeg: raw.userAyanDeg } : {}),
    ...(raw.ascRaMode === "improved" || raw.ascRaMode === "classic" ? { ascRaMode: raw.ascRaMode } : {}),
  };
}
function checkedPlanetDisplay(value: unknown): string[] | null {
  if (value === null) return null;
  if (!Array.isArray(value) || value.some(item => typeof item !== "string")) throw Error("事盘星曜显示选项无效。");
  return [...value];
}
function checkedSnapshot(input: SuZhanCaseInput, chartValue: unknown, nongli: unknown, planetDisplay: string[] | null): string {
  if (!isObject(chartValue) || !isObject(chartValue.chart) || !isObject(nongli)) throw Error("事盘盘面或农历缺失。");
  const board = buildBoardChart(chartValue as any);
  board.nongli = nongli;
  const data = su28DataSupport(board, planetDisplay);
  const support = suzhanBoardSupport(input.options.szchart, input.options.szshape, board);
  if (!data.ok || !support.ok) throw Error(`事盘盘面无效：${data.reason || support.reason || "缺少数据"}`);
  const engineZodiacal = /sidereal|恒星|^1$/i.test(`${chartValue.chart.zodiacal ?? ""}`) ? 1 : input.options.zodiacal;
  const fields = buildSuzhanFields(input.birth, input.options, { hsys: input.options.hsys, zodiacal: engineZodiacal });
  let text: string;
  try { text = input.options.ascRaMode
    ? buildSuzhanSnapshotForMode(board, nongli, fields, planetDisplay, input.options.ascRaMode)
    : `${buildSuzhanSnapshotText({ chart: board, nongli }, fields, planetDisplay) || ""}`; }
  catch { throw Error("事盘快照无法由保存的盘面生成。"); }
  if (!text.trim() || text.startsWith("未取数") || text.startsWith("快照生成失败")) throw Error("事盘快照缺失。");
  return text;
}
function optionsIdentity(options: SuZhanChartOptions | Record<string, unknown>): string {
  return JSON.stringify(OPTION_KEYS.map(key => options[key] ?? null));
}

export function buildSuZhanCase(source: SuZhanCaseSource, rawName: string, rawNotes: string): { chart: Chart; metadata: ArchiveMetadata } {
  const name = rawName.trim();
  if (!name || [...name].length > 80) throw Error("事件名称须为 1 至 80 个字符。");
  if ([...rawNotes].length > 20000) throw Error("备注最多 20,000 个字符。");
  const birth = checkedBirth(source.birth), options = checkedOptions(source.options);
  const planetDisplay = checkedPlanetDisplay(source.planetDisplay);
  const chartValue = cloneJson(source.bundle.chartValue), nongli = cloneJson(source.bundle.nongli);
  const snapshot = checkedSnapshot({ birth, options }, chartValue, nongli, planetDisplay);
  if (snapshot !== source.snapshot) throw Error("当前盘面与快照不一致，请等待重算完成。");
  const latitude = suzhanCoordinate(birth.lat, true), longitude = suzhanCoordinate(birth.lon, false);
  const params = { date: birth.date, time: birth.time, zone: birth.zone, lat: birth.lat, lon: birth.lon,
    latitude, longitude, gender: birth.gender === 0 ? "female" : "male", cityName: birth.cityName || "未命名地点",
    hsys: options.hsys, zodiacal: options.zodiacal,
    ...(options.siderealAyanamsa !== undefined ? { siderealAyanamsa: options.siderealAyanamsa } : {}),
    ...(options.userAyanT0 !== undefined ? { userAyanT0: options.userAyanT0 } : {}),
    ...(options.userAyanDeg !== undefined ? { userAyanDeg: options.userAyanDeg } : {}),
    options: { ...options, suzhanGender: birth.gender ?? -1 } };
  const chart = { kind: "suzhan", name, coreVersion: "suzhan-case-v1", calculatedAt: new Date().toISOString(), params,
    result: { schema: SUZHAN_CASE_SCHEMA, source: { birth, options, planetDisplay }, chartValue, nongli } } as Chart;
  return { chart, metadata: { name, notes: rawNotes, recordType: "case",
    settings: { schema: SUZHAN_CASE_SCHEMA, module: "suzhan", aiSnapshot: snapshot } } };
}

/** 坏档或非宿盘事盘不覆盖当前输入；显式载入时由面板重新请求真实星历。 */
export function parseSuZhanCase(record: ArchiveRecord): SuZhanCaseInput {
  if (!record || record.recordType !== "case" || record.chart?.kind !== "suzhan" || !isObject(record.settings)
      || record.settings.schema !== SUZHAN_CASE_SCHEMA || record.settings.module !== "suzhan") throw Error("不是有效的宿盘事盘。");
  const chart = record.chart, params = chart.params, result = chart.result;
  if (!isObject(params) || !isObject(result) || result.schema !== SUZHAN_CASE_SCHEMA || !isObject(result.source))
    throw Error("事盘来源缺失或无效。");
  const birth = checkedBirth(result.source.birth), options = checkedOptions(result.source.options);
  const planetDisplay = checkedPlanetDisplay(result.source.planetDisplay);
  if (params.date !== birth.date || params.time !== birth.time || params.zone !== birth.zone
      || params.latitude !== suzhanCoordinate(birth.lat, true) || params.longitude !== suzhanCoordinate(birth.lon, false)
      || !isObject(params.options) || params.options.suzhanGender !== (birth.gender ?? -1)
      || optionsIdentity(params.options) !== optionsIdentity(options)
      || params.hsys !== options.hsys || params.zodiacal !== options.zodiacal
      || (params.siderealAyanamsa ?? null) !== (options.siderealAyanamsa ?? null)
      || (params.userAyanT0 ?? null) !== (options.userAyanT0 ?? null)
      || (params.userAyanDeg ?? null) !== (options.userAyanDeg ?? null)) throw Error("事盘时地或选项与来源不一致。");
  const snapshot = checkedSnapshot({ birth, options }, result.chartValue, result.nongli, planetDisplay);
  if (record.settings.aiSnapshot !== snapshot) throw Error("事盘快照与盘面不一致。");
  // 3.14 之前的 ASC 事盘使用东点黄经，重算时要显式保留该口径。
  return { birth, options: options.ascRaMode === undefined && options.houseStartMode === 1
    ? { ...options, ascRaMode: "classic" } : options };
}
