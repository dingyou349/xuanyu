/**
 * 离线计算引擎 - 紫微斗数（真移植）与其他卜类技法（fail-closed）
 *
 * 历史版本在这里返回硬编码盘面（写死的"水地比"六爻卦、三张固定塔罗牌、
 * 固定风水标记、2026 年写死的节气表、固定灵棋卦、固定天文馆参数），
 * 并且忽略全部输入参数 —— 属于"算不出来伪装成算出来了"。
 *
 * 除紫微斗数（原版表 + 真实安星算法）外，这里一律 fail-closed：
 * 六爻/塔罗/风水/分至/灵棋经/天文馆的原版算法尚未离线移植，或已有原生 Rust 通道，
 * 必须由原生/正式后端提供真实结果。
 */
import {
  calculateZiweiFull,
  type ZiWeiCalculationParams,
  type ZiWeiFullCalculationResult,
} from "../ziwei/ziweiCalculation";
import { offlineTechniqueUnavailable } from "./offlineUnavailable";
import { computeLiuyaoCase, type LiuyaoComputeParams, type LiuyaoComputeResult } from "../liuyao/compute";
import { computeTaiyiPan, type TaiyiComputeParams, type TaiyiComputeResult } from "../taiyi/compute";
import { computeLiurenCase, type LiurenComputeParams, type LiurenComputeResult } from "../liureng/compute";

/**
 * 计算紫微斗数命盘（原版排盘表与安星算法移植；运限层与金标核销见 ziwei 覆盖台账）
 */
export function computeZiwei(params: ZiWeiCalculationParams | Record<string, unknown>): ZiWeiFullCalculationResult {
  return calculateZiweiFull(params as ZiWeiCalculationParams);
}

export function computeLiuyao(params?: LiuyaoComputeParams | Record<string, unknown>): LiuyaoComputeResult {
  // 六爻是原版纯前端算法：这里执行逐字移植的原版引擎（非近似、非示例）。
  const computed = computeLiuyaoCase((params || {}) as LiuyaoComputeParams);
  if (!computed.ok) {
    return offlineTechniqueUnavailable("guazhan", computed.error || "六爻起卦/分析失败");
  }
  return computed;
}

export function computeTarot(_params?: unknown): never {
  return offlineTechniqueUnavailable(
    "tarot",
    "塔罗完整牌阵解读需连接计算服务，当前离线环境暂不可用"
  );
}

export function computeFengshui(_params?: unknown): never {
  return offlineTechniqueUnavailable(
    "fengshui",
    "风水排盘暂未开放离线计算"
  );
}

export function computeFenzhi(_params?: unknown): never {
  return offlineTechniqueUnavailable(
    "fenzhi",
    "节气分至需调用高精度星历核心，当前离线环境暂不可用"
  );
}

export function computeLingqijing(_params?: unknown): never {
  return offlineTechniqueUnavailable(
    "lingqijing",
    "灵棋经需连接计算服务，当前离线环境暂不可用"
  );
}

export function computePlanetarium(_params?: unknown): never {
  return offlineTechniqueUnavailable(
    "planetarium",
    "天文馆需调用星表与星历服务，当前离线环境暂不可用"
  );
}

export function computeTaiyi(params?: TaiyiComputeParams | Record<string, unknown>): TaiyiComputeResult {
  // 太乙是原版纯前端算法：执行逐字移植的原版 core（十六宫/主客算/断法/数理/格局/纳音）。
  const computed = computeTaiyiPan((params || {}) as TaiyiComputeParams);
  if (!computed.ok) {
    return offlineTechniqueUnavailable("taiyi", computed.error || "太乙排盘失败");
  }
  return computed;
}

export function computeLiuren(params?: LiurenComputeParams | Record<string, unknown>): LiurenComputeResult {
  // 六壬天地盘/四课/三传为原版纯前端算法：执行逐字提取的原版函数体。
  const computed = computeLiurenCase((params || {}) as LiurenComputeParams);
  if (!computed.ok) {
    return offlineTechniqueUnavailable("liureng-gods", computed.error || "六壬起课失败");
  }
  return computed;
}
