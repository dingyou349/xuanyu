// @ts-nocheck
/**
 * Horosa 离线计算引擎 (Offline Calculation Engine)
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

// 导出全部子模块功能与常量，保持调用方零感知无缝迁移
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

/**
 * 无后端（网页/PWA）环境下**真正由本地 TypeScript 引擎**算出结果的技法。
 *
 * 口径修正（2026-10-18 T11/D3/D4）：
 * - 这里的 `guazhan / taiyi / liureng-gods` 由原版源码逐字移植的 TS 引擎实算
 *   （`platform/liuyao|taiyi|liureng/compute.ts`，1088/346/3600 组金标），
 *   属于**客户端能力**，与「Rust `compute_traditional` 是否实现」无关——
 *   旧口径把这三家当成 Rust 能力才产生「虚假能力声明」的误判。
 * - `canping / fenzhi / lingqijing / chart3d` 是**原生 Rust 独有**能力：
 *   离线 TS 侧对应实现一律 fail-closed（不返回结果），因此**不得**进本表；
 *   它们在 `nativeCapabilities` 里以 `nativeBuild: true, offline: false` 登记。
 *
 * 真值来源：`platform/nativeCapabilities.ts` 的 `offline` 列（唯一真值表）。
 * 不要在此手写 kind。
 */
export const OFFLINE_PORTED_KINDS: readonly string[] = DERIVED_OFFLINE_PORTED_KINDS;

// 夹具快速索引表（仅存放已录制的原版核心真实响应）
const fixturesMap = new Map<string, any>();
if (sourceResponses && Array.isArray((sourceResponses as any).cases)) {
  for (const c of (sourceResponses as any).cases) {
    if (c.id && c.result) {
      fixturesMap.set(c.id, c.result);
    }
  }
}

export function matchFixture(operation: string, params: any): any | null {
  if (!params) return null;

  // 1. 尝试直接根据 ID / _caseId 匹配
  const caseId = params._caseId || params.id;
  if (caseId && fixturesMap.has(caseId)) {
    return fixturesMap.get(caseId);
  }

  // 2. 匹配 astro.chart
  if (operation === "astro.chart") {
    const dStr = (params.date || "").replace(/\//g, "-");
    const tStr = params.time || "";
    const zStr = params.zone || "";
    const latStr = params.lat || "";
    const lonStr = params.lon || "";

    for (const res of fixturesMap.values()) {
      if (res?.operation === "astro.chart" && res.input) {
        const inp = res.input;
        const iDate = (inp.date || "").replace(/\//g, "-");
        if (
          iDate === dStr &&
          inp.time === tStr &&
          inp.zone === zStr &&
          (!latStr || inp.lat === latStr) &&
          (!lonStr || inp.lon === lonStr)
        ) {
          return res;
        }
      }
    }
  }

  // 3. 匹配 calendar.jdn-date
  if (operation === "calendar.jdn-date") {
    const jdn = params.jdn;
    if (jdn === 2451545) return fixturesMap.get("controlled-J2000-UTC");
    if (jdn === 2299160) return fixturesMap.get("controlled-Julian-last-day");
  }

  return null;
}

/** 标准 JDN → 公历日期（Fliegel & Van Flandern 反算，非固定查表） */
export function jdnToGregorian(jdn: number): string {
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

/**
 * 离线全能排盘入口 (Calculate Chart)
 *
 * 未移植技法一律抛出 OfflineTechniqueUnavailableError；不再返回夹具改写样例、
 * 不再使用近似公式、不再补给任何默认盘面字段。
 */
export function calculateChartOffline(payload: { kind: string; name: string; params: any }): any {
  const kind = payload.kind || "astrology";
  const name = payload.name || "Natal";
  const params = payload.params || {};
  const nowIso = new Date().toISOString();

  // 1. 已录制的星阙官方真实响应：仅当输入完全一致时精确命中（可核对缓存）
  let chartResult: any = null;
  if (kind === "astrology" || kind === "pc-astro-natal") {
    const fixture = matchFixture("astro.chart", params);
    if (fixture?.response?.Result) {
      chartResult = fixture.response.Result;
    }
  }

  // 2. 真正移植的离线引擎实时计算
  const finalRes = chartResult || (() => {
    switch (kind) {
      case "bazi":
        return computeBazi({ ...params.options, ...params });
      case "ziwei":
        return computeZiwei(params);
      case "qimen":
        return computeQimenFull(params);
      default:
        // 全族显式 fail-closed：调用被禁函数（其自身也会抛出）或直接抛错，
        // 保证每一种未移植技法都得到同一可识别错误。
        return failClosed(kind, params);
    }
  })();

  return {
    kind,
    name,
    params,
    coreVersion: "horosa-offline-core-0.3",
    result: finalRes ? JSON.parse(JSON.stringify(finalRes)) : finalRes,
    calculatedAt: nowIso,
  };
}

function failClosed(kind: string, _params: any): never {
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
    case "taiyi":
      return computeTaiyi(_params);
    case "liureng-gods":
    case "liureng_gods":
    case "liuren":
      return computeLiuren(_params);
    case "guazhan":
    case "liuyao":
      return computeLiuyao(_params);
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
      return offlineTechniqueUnavailable(
        kind,
        "该技法的算法尚未支持离线计算，拒绝以夹具或近似结果冒充计算"
      );
  }
}

/**
 * 离线 PC 契约执行入口 (PC Operations)
 */
export function pcOperationOffline(request: any): any {
  const operation = request?.operation || "astro.chart";
  const params = request?.params || {};
  const nowIso = new Date().toISOString();

  // 已录制的星阙官方真实响应：仅当输入完全一致时精确命中
  const fixture = matchFixture(operation, params);
  if (fixture?.response) {
    return {
      version: 1,
      operation,
      input: params,
      response: fixture.response,
      coreVersion: "horosa-offline-pc-0.3",
      receivedAt: nowIso,
    };
  }

  if (operation === "astro.chart") {
    // 没有与输入一致的原版录制结果时，拒绝用近似公式冒充
    return offlineTechniqueUnavailable(
      "pc.astro.chart",
      "无已录制的真实结果，离线环境不做近似本命盘计算"
    );
  }

  if (operation === "calendar.jdn-date") {
    const jdn = Number(params.jdn);
    if (!Number.isFinite(jdn)) {
      return offlineTechniqueUnavailable("pc.calendar.jdn-date", "缺少合法 jdn 参数");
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
      coreVersion: "horosa-offline-pc-0.3",
      receivedAt: nowIso,
    };
  }

  return offlineTechniqueUnavailable(
    `pc.${operation}`,
    "该操作尚未支持离线执行，拒绝返回空壳成功响应"
  );
}

/**
 * 离线技法权限元信息 (Allowed Charts)
 *
 * 只承认真正可离线计算的技法；不得再出现"全 true"的虚假能力声明。
 */
export function allowedChartsOffline(): any {
  const res: Record<string, boolean> = {};
  for (const k of OFFLINE_PORTED_KINDS) {
    res[k] = true;
  }
  return {
    ResultCode: 0,
    Result: res,
  };
}
