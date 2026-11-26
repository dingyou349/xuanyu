/**
 * 奇门年卦（原版 QiMengHelper.getGua + /gua/desc 释文）纯函数移植。
 *
 * 真值来源（均取自原版 Windows 工程，非本仓库自造）：
 *   · 年→卦名：`astrostudy/src/main/resources/qimeng/奇门年卦.xlsx` 的 **qimeng 工作表**
 *     （QiMengHelper 显式 `workbook.getSheet("qimeng")`，并只收 year > 0 的行）。
 *     `web/src/data/qimenYearGua.json` 即该表 1–10230 年的逐行导出。
 *     注意：`rust/horosa-contract/src/data/ziwei/qimeng_yeargua.json` 提取的是同文件
 *     Sheet1（1631 行、仅 32 个卦名、键为 60/61 步长的另一序列），不是 QiMengHelper
 *     读取的年表，不能按公历年直接查。
 *   · 卦名→释文：`astrostudycn/src/main/resources/gua/*.json`（GuaHelper 按 name /
 *     guaname / abrname 建索引，`/gua/desc` 原样返回）。`qimenYearGuaDesc.json` 只保留
 *     年卦展示所需字段（name/desc/url/yao/卦辞），键与原版 `name` 一致。
 *     原版 `101101.json` 的 name 是「离离」而非「离」，故年卦「离」在 /gua/desc 中
 *     查不到释文——本移植保持这一真实缺数状态，绝不拿「离离」冒充「离」。
 *
 * 年界（逐字对应 NongliHelper.getNongLi）：
 *   1. 先取公历年 y 查表；
 *   2. 若公历月为 1/2，农历月不是正月，且农历年干支 == 节气年干支（立春为界），
 *      则 y -= 1 再查表（y==0 时按原版置 -1）。
 *   等价于「农历正月初一 / 立春 谁先到谁换年」；公历 1、2 月未进农历正月且未到
 *   立春时归上一年。节气年干支取 lunar-javascript 的精确立春时刻口径
 *   (`getYearInGanZhiExact`)，与原版 NongliHelper 的 jieord/立春交节一致。
 *
 * fail-closed：无效日期、表外年份（表只收公元 1–10230）、查不到卦名一律返回 null；
 * 卦名存在但释文缺失时仍返回卦名，`desc/url/yao/guaCi` 为 null，由 UI 显式标缺。
 */
import { Solar } from "lunar-javascript";
import yearGuaTable from "../../data/qimenYearGua.json";
import guaDescTable from "../../data/qimenYearGuaDesc.json";
import { civilYmdExists, parseCivilInputDate } from "./civilCalendar";
import type { CalendarDayRow } from "./monthCalendar";

export interface QimenYearGuaDescEntry {
  name: string;
  desc: string;
  url: string;
  /** 六爻，自初爻（下）至上爻（上）；1=阳爻，0=阴爻。 */
  yao: number[];
  /** 原版 gua JSON 的「卦辞」字段。 */
  guaCi: string;
  guaname?: string;
  abrname?: string;
}

export interface QimenYearGuaInfo {
  /** 年卦表所用年份（按原版年界归年后；与公历年可能相差 1）。 */
  year: number;
  /** 卦名（年卦表原值）。 */
  name: string;
  /** /gua/desc 的 desc 释文；原版索引无此卦名时为 null。 */
  desc: string | null;
  /** /gua/desc 的 url；原版索引无此卦名时为 null。 */
  url: string | null;
  /** 六爻；原版索引无此卦名时为 null。 */
  yao: number[] | null;
  /** 卦辞；原版索引无此卦名时为 null。 */
  guaCi: string | null;
  guaname: string | null;
  abrname: string | null;
}

/** 原版年卦表覆盖的公元纪年范围（QiMengHelper 只收 year > 0）。 */
export const QIMEN_YEAR_GUA_RANGE = { min: 1, max: 10230 } as const;

export interface QimenYearGuaDateInput {
  y: number;
  m: number;
  d: number;
  /** 0–23；仅影响立春当日交节前后的年界判断，缺省 12 时。 */
  hour?: number;
}

/** 兼容 buildHuangliDay 返回的日对象（读 solar.ymd / input.hour）。 */
export interface QimenYearGuaNongliInput {
  solar?: { ymd?: string };
  input?: { hour?: number };
  hour?: number;
}

export type QimenYearGuaInput = string | Date | QimenYearGuaDateInput | QimenYearGuaNongliInput;

const YEAR_GUA = yearGuaTable as Record<string, string>;
const GUA_DESC = guaDescTable as Record<string, QimenYearGuaDescEntry>;

const YMD_RE = /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2})(?::\d{1,2})?)?/;

function parseYmd(raw: string): { y: number; m: number; d: number; hour?: number } | null {
  const match = YMD_RE.exec(String(raw || "").trim());
  if (!match) return null;
  return {
    y: Number(match[1]),
    m: Number(match[2]),
    d: Number(match[3]),
    hour: match[4] === undefined ? undefined : Number(match[4]),
  };
}

function normalizeHour(value: unknown): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 23 ? n : 12;
}

function resolveParts(input: QimenYearGuaInput | null | undefined): { y: number; m: number; d: number; hour: number } | null {
  if (input == null) return null;
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return {
      y: input.getFullYear(),
      m: input.getMonth() + 1,
      d: input.getDate(),
      hour: normalizeHour(input.getHours()),
    };
  }
  if (typeof input === "string") {
    const parts = parseYmd(input);
    return parts ? { ...parts, hour: normalizeHour(parts.hour) } : null;
  }
  if (typeof input !== "object") return null;

  const obj = input as Partial<QimenYearGuaDateInput> & QimenYearGuaNongliInput;
  const solarYmd = obj.solar?.ymd;
  if (typeof solarYmd === "string") {
    const parts = parseYmd(solarYmd);
    if (parts) {
      return { ...parts, hour: normalizeHour(obj.input?.hour ?? obj.hour ?? parts.hour) };
    }
  }
  if (Number.isFinite(obj.y) && Number.isFinite(obj.m) && Number.isFinite(obj.d)) {
    return {
      y: Number(obj.y),
      m: Number(obj.m),
      d: Number(obj.d),
      hour: normalizeHour(obj.hour),
    };
  }
  return null;
}

function tableYearAtBoundary(year: number, month: number, lunarMonth: number, lunarYear: string, solarYear: string): number | null {
  const tableYear = month <= 2 && lunarMonth !== 1 && lunarYear === solarYear ? year - 1 : year;
  if (tableYear < QIMEN_YEAR_GUA_RANGE.min || tableYear > QIMEN_YEAR_GUA_RANGE.max) return null;
  return tableYear;
}

/**
 * 按原版 NongliHelper 年界规则，把公历日期归到年卦表年。
 * 无效输入返回 null（表外年份也返回 null）。
 */
export function qimenYearGuaTableYearFor(
  input: QimenYearGuaInput | null | undefined,
  hourOverride?: number,
): number | null {
  const parts = resolveParts(input);
  if (!parts) return null;
  const { y, m, d } = parts;
  const hour = normalizeHour(hourOverride ?? parts.hour);
  if (![y, m, d].every(Number.isInteger) || y < 1 || !civilYmdExists(y, m, d)) return null;

  let lunar;
  try {
    lunar = Solar.fromYmdHms(y, m, d, hour, 0, 0).getLunar();
  } catch {
    return null;
  }

  // 原版：mon <= 2 && monthInt != 1 && nongli.year == nongli.yearJieqi → y -= 1。
  return tableYearAtBoundary(y, m, lunar.getMonth(), lunar.getYearInGanZhi(), lunar.getYearInGanZhiExact());
}

/** 卦名 → 原版 /gua/desc 条目；无此卦名返回 null（含原版「离」缺条目的真实情况）。 */
export function qimenGuaForName(name: string): QimenYearGuaDescEntry | null {
  const key = String(name || "").trim();
  if (!key) return null;
  return GUA_DESC[key] ?? null;
}

/**
 * 查奇门年卦。
 * 接受公历 `{ y, m, d, hour? }`、`YYYY-MM-DD` 字符串、`Date`，或 buildHuangliDay 日对象。
 * 查不到年卦（无效日期 / 表外年份）返回 null；卦名存在但释文缺失时返回 name + 空释文字段。
 */
export function qimenYearGuaFor(
  input: QimenYearGuaInput | null | undefined,
  hourOverride?: number,
): QimenYearGuaInfo | null {
  return yearGuaAt(qimenYearGuaTableYearFor(input, hourOverride));
}

export function qimenYearGuaForMonthDay(day: CalendarDayRow): QimenYearGuaInfo | null {
  const date = parseCivilInputDate(day.date);
  if (!date) return null;
  return yearGuaAt(tableYearAtBoundary(date.year, date.month, day.leap ? -day.monthInt : day.monthInt, day.year, day.yearJieqi), day.qimengYearGua);
}

function yearGuaAt(tableYear: number | null, nameOverride?: string): QimenYearGuaInfo | null {
  if (tableYear === null) return null;
  const name = nameOverride || YEAR_GUA[String(tableYear)];
  if (!name) return null;

  const entry = qimenGuaForName(name);
  return {
    year: tableYear,
    name,
    desc: entry?.desc || null,
    url: entry?.url || null,
    yao: Array.isArray(entry?.yao) && entry.yao.length === 6 ? entry.yao : null,
    guaCi: entry?.guaCi || null,
    guaname: entry?.guaname || null,
    abrname: entry?.abrname || null,
  };
}
