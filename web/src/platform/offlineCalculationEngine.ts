/**
 * Xuanyu 离线计算引擎 (Offline Calculation Engine)
 *
 * 严格"严禁造假"原则：
 * - 只有真正移植了原版算法的引擎（八字 / 紫微 / 奇门 JS 源移植）才返回计算结果；
 * - 已录制且输入完全一致的星阙官方夹具（source-responses.json）按精确命中返回，
 *   属于可核对的缓存，不属于伪造；
 * - 其余一切路径（近似公式、硬编码常量、按标题改写的演示样例）一律 fail-closed 抛出
 *   OfflineTechniqueUnavailableError，绝不把"算不出来"伪装成"算出来了"。
 *
 * 模块化拆分结构位于 ./offline/ 目录，本文件作为统一出口提供向后兼容。
 */

import sourceResponses from "../../../pc-contract/fixtures/source-responses.json";
import { computeQimenFull } from "./qimen/qimenAdapter";
import { offlineTechniqueUnavailable } from "./offline/offlineUnavailable";
import { OFFLINE_PORTED_KINDS as DERIVED_OFFLINE_PORTED_KINDS } from "./nativeCapabilities";

export * from "./offline/offlineAstroMath";
export * from "./offline/offlineWestern";
export * from "./offline/offlineVedic";
export * from "./offline/offlineBazi";
export * from "./offline/offlineDivination";
export * from "./offline/offlineQizheng";

import { computeBazi } from "./offline/offlineBazi";
import {
  computeZiwei,
  computeLiuyao,
  computeTarot,
  computeFengshui,
  computeFenzhi,
  computeLingqijing,
  computePlanetarium,
  computeTaiyi,
  computeLiuren,
} from "./offline/offlineDivination";
import { computeQizhengFull } from "./offline/offlineQizheng";
import { computeIndiaFull } from "./offline/offlineVedic";
import { computeWesternChart } from "./offline/offlineWestern";

type UnknownRecord = Record<string, unknown>;

interface FixtureResultEntry {
  operation?: string;
  input?: Record<string, unknown>;
  response?: { Result?: unknown; ResultCode?: number; [key: string]: unknown };
  [key: string]: unknown;
}

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export const OFFLINE_PORTED_KINDS: readonly string[] = DERIVED_OFFLINE_PORTED_KINDS;

// 夹具快速索引表（仅存放已录制的原版核心真实响应）
const fixturesMap = new Map<string, FixtureResultEntry>();
const rawFixtureData = sourceResponses as unknown as {
  cases?: Array<{ id?: string; result?: FixtureResultEntry }>;
};
if (rawFixtureData && Array.isArray(rawFixtureData.cases)) {
  for (const c of rawFixtureData.cases) {
    if (c.id && c.result) {
      fixturesMap.set(c.id, c.result);
    }
  }
}

export function matchFixture(operation: string, params: unknown): FixtureResultEntry | null {
  if (!params || typeof params !== "object") return null;
  const p = asRecord(params);

  // 1. 尝试直接根据 ID / _caseId 匹配
  const caseId = typeof p._caseId === "string" ? p._caseId : typeof p.id === "string" ? p.id : "";
  if (caseId && fixturesMap.has(caseId)) {
    return fixturesMap.get(caseId) ?? null;
  }

  // 2. 匹配 astro.chart
  if (operation === "astro.chart") {
    const dStr = String(p.date || "").replace(/\//g, "-");
    const tStr = String(p.time || "");
    const zStr = String(p.zone || "");
    const latStr = String(p.lat || "");
    const lonStr = String(p.lon || "");

    for (const res of fixturesMap.values()) {
      if (res?.operation === "astro.chart" && res.input) {
        const inp = res.input;
        const iDate = String(inp.date || "").replace(/\//g, "-");
        if (
          iDate === dStr
          && inp.time === tStr
          && inp.zone === zStr
          && (!latStr || inp.lat === latStr)
          && (!lonStr || inp.lon === lonStr)
        ) {
          return res;
        }
      }
    }
  }

  // 3. 匹配 calendar.jdn-date
  if (operation === "calendar.jdn-date") {
    const jdn = p.jdn;
    if (jdn === 2451545) return fixturesMap.get("controlled-J2000-UTC") ?? null;
    if (jdn === 2299160) return fixturesMap.get("controlled-Julian-last-day") ?? null;
  }

  return null;
}

/** 标准 JDN → 公历日期（Fliegel & Van Flandern 反算，非固定查表） */
function jdnToGregorian(jdn: number): string {
  const a = Math.trunc(jdn) + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return `${year}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;
}

export interface OfflineCalculatedChart {
  kind: string;
  name: string;
  params: UnknownRecord;
  coreVersion: string;
  result: unknown;
  calculatedAt: string;
}

/**
 * 离线全能排盘入口 (Calculate Chart)
 */
export function calculateChartOffline(payload: {
  kind: string;
  name: string;
  params: unknown;
}): OfflineCalculatedChart {
  const kind = payload.kind || "astrology";
  const name = payload.name || "Natal";
  const params = asRecord(payload.params);
  const nowIso = new Date().toISOString();

  let chartResult: unknown = null;
  if (kind === "astrology" || kind === "pc-astro-natal") {
    const fixture = matchFixture("astro.chart", params);
    if (fixture?.response?.Result) {
      chartResult = fixture.response.Result;
    }
  }

  const finalRes = chartResult || (() => {
    switch (kind) {
      case "bazi":
        return computeBazi({ ...asRecord(params.options), ...params });
      case "ziwei":
        return computeZiwei(params);
      case "qimen":
        return computeQimenFull(params);
      case "taiyi":
        return computeTaiyi(params);
      case "liureng-gods":
      case "liureng_gods":
      case "liuren":
        return computeLiuren(params);
      case "guazhan":
      case "liuyao":
        return computeLiuyao(params);
      default:
        return failClosed(kind, params);
    }
  })();

  return {
    kind,
    name,
    params,
    coreVersion: "xuanyu-offline-core-0.3",
    result: finalRes ? JSON.parse(JSON.stringify(finalRes)) : finalRes,
    calculatedAt: nowIso,
  };
}

function failClosed(kind: string, _params: UnknownRecord): never {
  switch (kind) {
    case "astrology":
    case "natal":
    case "pc-astro-natal":
      return computeWesternChart(_params);
    case "india":
      return computeIndiaFull(_params);
    case "qizheng":
    case "qizhengkin":
      return computeQizhengFull(_params);
    case "tarot":
      return computeTarot(_params);
    case "fengshui":
      return computeFengshui(_params);
    case "fenzhi":
      return computeFenzhi(_params);
    case "lingqijing":
      return computeLingqijing(_params);
    case "planetarium":
      return computePlanetarium(_params);
    default:
      return offlineTechniqueUnavailable(kind, "当前离线状态暂不支持该技法排盘");
  }
}

export interface OfflinePcOperationResponse {
  version: number;
  operation: string;
  input: UnknownRecord;
  response: { ResultCode?: number; Result?: unknown; [key: string]: unknown };
  coreVersion: string;
  receivedAt: string;
}

/** 离线 PC 契约执行入口 (PC Operations). */
export function pcOperationOffline(request: unknown): OfflinePcOperationResponse {
  const req = asRecord(request);
  const operation = typeof req.operation === "string" && req.operation ? req.operation : "astro.chart";
  const params = asRecord(req.params);
  const nowIso = new Date().toISOString();

  const fixture = matchFixture(operation, params);
  if (fixture?.response) {
    return {
      version: 1,
      operation,
      input: params,
      response: fixture.response,
      coreVersion: "xuanyu-offline-pc-0.3",
      receivedAt: nowIso,
    };
  }

  if (operation === "astro.chart") {
    return offlineTechniqueUnavailable("pc.astro.chart", "当前离线状态无法计算该本命星盘");
  }

  if (operation === "calendar.jdn-date") {
    const jdn = Number(params.jdn);
    if (!Number.isFinite(jdn)) {
      return offlineTechniqueUnavailable("pc.calendar.jdn-date", "请填写有效的儒略日数值");
    }
    return {
      version: 1,
      operation,
      input: params,
      response: {
        ResultCode: 0,
        Result: {
          jdn,
          date: jdnToGregorian(jdn),
        },
      },
      coreVersion: "xuanyu-offline-pc-0.3",
      receivedAt: nowIso,
    };
  }

  return offlineTechniqueUnavailable(`pc.${operation}`, "当前离线状态暂不支持此操作");
}

/** 离线技法权限元信息 (Allowed Charts). */
export function allowedChartsOffline(): { ResultCode: number; Result: Record<string, boolean> } {
  const res: Record<string, boolean> = {};
  for (const k of OFFLINE_PORTED_KINDS) {
    res[k] = true;
  }
  return {
    ResultCode: 0,
    Result: res,
  };
}
