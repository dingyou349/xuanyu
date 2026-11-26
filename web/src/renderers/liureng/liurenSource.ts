import { civilYmdExists } from "../../platform/calendar/civilCalendar";
import { LIUREN_QI_METHODS } from "../../platform/liureng/compute";
import { ZiList } from "../../platform/liureng/LRConst.js";
import { ZHANDUAN_CATEGORIES } from "../../platform/liureng/LRZhanDuanDoc.js";
import { buildLiurenWorkbenchPan, type LiurenOptions } from "../../platform/liureng/workbench";
import { buildLiurenPanelsFromEngine } from "../../platform/liureng/panels";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { readJinKouBirth, type JinKouBirth } from "../../platform/jinkou/birth";
import { liuyaoCoordinate, type LiuYaoTimePlaceValue } from "../liuyao/LiuYaoTimePlace";
import { coordinateToNearestMinute } from "../../platform/coordinateDegrees";
import { GanZiWuXing } from "../../platform/liureng/LRConst.js";
import { buildLiuRengSnapshotText } from "../../platform/sanshi/liuRengSnapshotSlice.js";

const branches: string[] = ZiList;
const object = (value: unknown): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};

export function placeFrom(params: Record<string, any>): LiuYaoTimePlaceValue {
  return { date: String(params.date || ""), time: String(params.time || ""), zone: String(params.zone || ""),
    latitude: liuyaoCoordinate(params.latitude ?? params.lat, "latitude"), longitude: liuyaoCoordinate(params.longitude ?? params.lon, "longitude"),
    cityName: String(params.cityName ?? params.place ?? "") };
}

export function optionsFrom(params: Record<string, any>, strict = false): LiurenOptions {
  const raw = { ...params, ...object(params.options) };
  const one = (key: string, allowed: string[], fallback: string) => {
    if (raw[key] === undefined || raw[key] === null) return fallback;
    if (allowed.includes(String(raw[key]))) return String(raw[key]);
    if (strict) throw Error(`存档的六壬选项 ${key} 无效`);
    return fallback;
  };
  const number = (key: string, allowed: number[], fallback: number) => {
    if (raw[key] === undefined || raw[key] === "") return fallback;
    if (strict && raw[key] === null) throw Error(`存档的六壬选项 ${key} 无效`);
    if (allowed.includes(Number(raw[key]))) return Number(raw[key]);
    if (strict) throw Error(`存档的六壬选项 ${key} 无效`);
    return fallback;
  };
  const bit = (key: string, fallback: boolean) => {
    if (raw[key] === undefined || raw[key] === null) return fallback;
    if (raw[key] === true || raw[key] === 1 || raw[key] === "1") return true;
    if (raw[key] === false || raw[key] === 0 || raw[key] === "0") return false;
    if (strict) throw Error(`存档的六壬选项 ${key} 无效`);
    return fallback;
  };
  return {
    zhangshengElem: one("zhangshengElem", ["", "木", "火", "土", "金", "水"], ""),
    guirengType: number("guirengType", [0, 1, 2, 3, 4], 2), timeAlg: number("timeAlg", [0, 1], 0),
    castMethod: one("castMethod", LIUREN_QI_METHODS.map(item => item.key), "zheng"),
    yueMode: raw.yuejiangMethod === "manual" && raw.yueMode === undefined ? "manual" : one("yueMode", ["zhongqi", "jieqi", "richan", "manual"], "zhongqi"),
    manualYue: one("manualYue", branches, branches.includes(String(raw.yuejiang)) ? String(raw.yuejiang) : "子"),
    fenZhouYe: raw.fenZhouYe === undefined && ["day", "night"].includes(raw.diurnal) ? raw.diurnal : one("fenZhouYe", ["chenhun", "maoyou", "yinshen", "day", "night"], "chenhun"),
    seHaiMethod: one("seHaiMethod", ["app", "standard", "mengzhongji"], "app"), seHaiBoundary: one("seHaiBoundary", ["app", "both", "neither"], "app"),
    shiRuKe: bit("shiRuKe", false), xiangOn: bit("xiangOn", false),
    zhanCategory: one("zhanCategory", ZHANDUAN_CATEGORIES.map((item: any) => item.key), "general"),
    yearShenShaSort: one("yearShenShaSort", ["sanyuan", "suigui"], "sanyuan"), yinyangSystem: one("yinyangSystem", ["danmu", "default", "yinyang"], "danmu"),
    tuWangShuai: one("tuWangShuai", ["siji", "huotu"], "siji"), xuanShiZhi: one("xuanShiZhi", ["", ...branches], ""),
    yanShuNum: String(raw.yanShuNum ?? ""), after23NewDay: bit("after23NewDay", true), lateZiHourUseNextDay: bit("lateZiHourUseNextDay", true),
  };
}

export function birthFrom(params: Record<string, any>, place: LiuYaoTimePlaceValue): JinKouBirth | null {
  const raw = object(params.options);
  if (Object.hasOwn(raw, "liurengBirth")) return readJinKouBirth(raw.liurengBirth);
  const latitude = liuyaoCoordinate(place.latitude, "latitude"), longitude = liuyaoCoordinate(place.longitude, "longitude");
  if (!place.date || !place.time || !place.zone || latitude === undefined || longitude === undefined) return null;
  return { ...place, latitude, longitude, gender: params.gender === "female" ? "female" : "male", after23NewDay: true, lateZiHourUseNextDay: true };
}

export function validPlace(place: LiuYaoTimePlaceValue): boolean {
  const date = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(place.date);
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(place.time);
  if (!date || !civilYmdExists(Number(date[1]), Number(date[2]), Number(date[3])) || !time ||
      Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] || 0) > 59 ||
      liuyaoCoordinate(place.latitude, "latitude") === undefined || liuyaoCoordinate(place.longitude, "longitude") === undefined) return false;
  try { chartZoneCurrentCivil(new Date(), place.zone); return true; } catch { return false; }
}

/** Both the workbench and AI use the same saved event and calculation settings. */
export function liurenEventRequests(params: Record<string, any>, options: LiurenOptions) {
  const place = placeFrom(params);
  if (!validPlace(place)) throw Error("请先填写完整、有效的起课时间和地点。");
  const latitude = liuyaoCoordinate(place.latitude, "latitude")!, longitude = liuyaoCoordinate(place.longitude, "longitude")!;
  const basis = { date: place.date, time: place.time, zone: place.zone, latitude, longitude,
    gender: params.gender === "female" ? "female" : "male" };
  const sourceOptions = object(params.options);
  const astroSettings = Object.fromEntries(["hsys", "zodiacal", "siderealAyanamsa", "userAyanT0", "userAyanDeg"]
    .flatMap(key => {
      const value = params[key] ?? sourceOptions[key];
      return value === undefined || value === null || value === "" ? [] : [[key, value]];
    }));
  return { place,
    calendar: { kind: "liureng-gods", name: "六壬同课", params: { ...basis, options: {
      timeAlg: options.timeAlg, after23NewDay: options.after23NewDay, lateZiHourUseNextDay: options.lateZiHourUseNextDay } } },
    astro: { kind: "astrology", name: "六壬同课", params: { ...basis, ...astroSettings }, fullAstrology: true },
  };
}

export function liurenBirthRequest(birth: JinKouBirth) {
  return { kind: "liureng-gods", name: "六壬卜卦人", params: {
    date: birth.date, time: birth.time, zone: birth.zone, latitude: birth.latitude, longitude: birth.longitude,
    gender: birth.gender === "female" ? "female" : "male",
    options: { after23NewDay: birth.after23NewDay, lateZiHourUseNextDay: birth.lateZiHourUseNextDay },
  } };
}

export function liurenBirthYear(liureng: any): string {
  const raw = String(liureng?.fourColumns?.year?.ganzi || liureng?.nongli?.yearGanZi || liureng?.nongli?.yearJieqi || liureng?.nongli?.year || "");
  const yearGanZi = raw.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/)?.[0];
  if (!yearGanZi) throw Error("未返回卜卦人生年干支。");
  return yearGanZi;
}

export function liurenSnapshotParams(place: LiuYaoTimePlaceValue) {
  return { date: place.date, time: place.time, zone: place.zone,
    lon: coordinateToNearestMinute(liuyaoCoordinate(place.longitude, "longitude")!, "e", "w"),
    lat: coordinateToNearestMinute(liuyaoCoordinate(place.latitude, "latitude")!, "n", "s") };
}

// The v3.14 Java /liureng/gods response supplies these maps in HashMap order.
// Keep the calculation's values and retain new keys if older sources differ.
const SNAPSHOT_MAP_ORDER: Record<string, string[]> = {
  xun: ["遁丁", "旬空", "旬首", "旬丁", "旬尾"],
  season: ["金", "水", "木", "火", "土"],
  gods: ["禄勋", "日德", "驿马"],
  godsGan: ["干墓(水土同)", "游都", "长生(水土同)"],
  godsMonth: ["月破", "月德", "天德"],
  godsZi: ["咸池", "华盖", "日破", "亡神", "劫煞", "支将", "金神"],
};

const TAI_SUI_SNAPSHOT_ORDER = ["贯索", "吊客", "官符", "天德", "岁驾", "死符", "岁破", "天空", "丧门", "暴败", "白虎", "病符"];

function orderedGods(value: unknown, order: string[]) {
  const values = object(value);
  const keys = [...new Set([...order, ...Object.keys(values)])];
  return Object.fromEntries(keys.filter(name => Object.hasOwn(values, name)).map(name => [name, values[name]]));
}

export function liurenSnapshotGods(raw: Record<string, any>): Record<string, any> {
  const ordered = { ...raw };
  for (const [key, order] of Object.entries(SNAPSHOT_MAP_ORDER)) ordered[key] = orderedGods(raw[key], order);
  if (raw.godsYear?.taisui1) {
    ordered.godsYear = { ...raw.godsYear, taisui1: orderedGods(raw.godsYear.taisui1, TAI_SUI_SNAPSHOT_ORDER) };
  }
  return ordered;
}

export function liurenSnapshotText(course: FrozenLiurenCourse, place: LiuYaoTimePlaceValue, options: LiurenOptions, gender: number): string {
  const raw = course.lrGods;
  if (!raw?.nongli || !course.chartLite || !course.castOverride || !validPlace(place)) throw Error("六壬未取得完整同课四柱和昼夜星历");
  const elem = options.zhangshengElem || GanZiWuXing[course.meta.dayGanZi[0]];
  const text = buildLiuRengSnapshotText(liurenSnapshotParams(place), liurenSnapshotGods(raw), course.meta.runyear || null, course.chartLite,
    options.guirengType, elem, gender, { ...options, yueJiangMethod: options.yueMode,
      castOverride: course.castOverride, benmingZhi: course.meta.benmingZhi, xingnianZhi: course.meta.xingnianZhi });
  const transmission = text?.split("[三传]\n")[1]?.split("\n[")[0] || "";
  if (!course.sanChuan.cuang.every((value: string, index: number) =>
    transmission.includes(`| ${["初传", "中传", "末传"][index]} | ${value} |`))) throw Error("六壬快照与同课三传不一致");
  return text;
}

type FrozenLiurenCourse = ReturnType<typeof buildLiurenWorkbenchPan>;
type FrozenLiurenEnvelope = { version: 1; signature: string; course: FrozenLiurenCourse };

/** The saved course is a sidecar: it must never be accepted for different inputs. */
export function liurengCaseSignature(params: Record<string, any>, options: LiurenOptions): string {
  const rawOptions = object(params.options);
  const astro = Object.fromEntries(["hsys", "zodiacal", "siderealAyanamsa", "userAyanT0", "userAyanDeg"]
    .flatMap(key => {
      const value = params[key] ?? rawOptions[key];
      return value === undefined || value === null || value === "" ? [] : [[key, value]];
    }));
  const { liurengFrozenCourse: _frozen, liurengStyle: _style, ...storedOptions } = rawOptions;
  return canonicalSourceValue({
    place: placeFrom(params),
    gender: params.gender === "female" ? "female" : "male",
    options,
    storedOptions,
    astro,
  });
}

/** Serialize only JSON data. The panel text functions/Set are rebuilt on restore. */
export function serializeLiurengFrozenCourse(params: Record<string, any>, options: LiurenOptions, course: FrozenLiurenCourse): string {
  return JSON.stringify({ version: 1, signature: liurengCaseSignature(params, options), course });
}

function validFrozenCourse(course: any): course is FrozenLiurenCourse {
  return Boolean(course && typeof course === "object" && course.meta && course.layout && course.ke && course.sanChuan && course.panels &&
    Array.isArray(course.layout.downZi) && course.layout.downZi.length === 12 && Array.isArray(course.layout.upZi) && course.layout.upZi.length === 12 &&
    Array.isArray(course.layout.houseTianJiang) && course.layout.houseTianJiang.length === 12 && Array.isArray(course.ke.raw) && course.ke.raw.length === 4 &&
    Array.isArray(course.sanChuan.cuang) && course.sanChuan.cuang.length === 3 && course.sanChuan.cuang.every((value: unknown) => typeof value === "string" && value.length > 0) &&
    typeof course.meta.yearGanZi === "string" && typeof course.meta.monthGanZi === "string" && typeof course.meta.dayGanZi === "string" && typeof course.meta.timeGanZi === "string");
}

/** Read a frozen course and restore its derived panel functions without any RPC. */
export function readLiurengFrozenCourse(params: Record<string, any>, options: LiurenOptions): { status: "none" | "valid" | "invalid"; course?: FrozenLiurenCourse; error?: string } {
  const raw = object(params.options).liurengFrozenCourse;
  if (raw === undefined || raw === null || raw === "") return { status: "none" };
  try {
    const envelope = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (envelope?.version !== 1 || typeof envelope.signature !== "string" || envelope.signature !== liurengCaseSignature(params, options) || !validFrozenCourse(envelope.course))
      return { status: "invalid", error: "保存的六壬冻结课盘与当前起课参数不一致" };
    const course: any = envelope.course;
    const input = object(course.panels.input);
    const pan = { chartLite: course.chartLite, layout: course.layout, ke: course.ke, sanChuan: course.sanChuan,
      castOverride: course.castOverride, xun: course.xun, lrGods: course.lrGods };
    const panels = buildLiurenPanelsFromEngine({
      ...input,
      dayGanZi: course.meta.dayGanZi, monthGanZi: course.meta.monthGanZi, yearGanZi: course.meta.yearGanZi, timeGanZi: course.meta.timeGanZi,
      sign: input.sign || course.meta.yue || "", isDiurnal: Boolean(course.meta.isDiurnal), guirengType: Number(options.guirengType),
      zhangshengElem: options.zhangshengElem, zhanCategory: options.zhanCategory, yearShenShaSort: options.yearShenShaSort as "sanyuan" | "suigui",
      tuWangShuai: options.tuWangShuai as "siji" | "huotu", runyear: course.meta.runyear || null, benMingBranch: course.meta.benmingZhi || "", prebuilt: pan,
    });
    if (!panels.ok) return { status: "invalid", error: panels.error || "保存的六壬右栏无法恢复" };
    return { status: "valid", course: { ...course, panels } };
  } catch {
    return { status: "invalid", error: "保存的六壬冻结课盘损坏，未使用旧结果" };
  }
}
