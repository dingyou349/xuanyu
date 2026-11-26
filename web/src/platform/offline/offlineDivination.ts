// @ts-nocheck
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
import { calculateZiweiFull } from "../ziwei/ziweiCalculation";
import { offlineTechniqueUnavailable } from "./offlineUnavailable";
import { computeLiuyaoCase } from "../liuyao/compute";
import { computeTaiyiPan } from "../taiyi/compute";
import { computeLiurenCase } from "../liureng/compute";

/**
 * 计算紫微斗数命盘（原版排盘表与安星算法移植；运限层与金标核销见 ziwei 覆盖台账）
 */
export function computeZiwei(params: any): any {
  return calculateZiweiFull(params);
}

export function computeLiuyao(params: any): any {
  // 六爻是原版纯前端算法：这里执行逐字移植的原版引擎（非近似、非示例）。
  const computed = computeLiuyaoCase(params || {});
  if (!computed.ok) {
    return offlineTechniqueUnavailable("guazhan", computed.error || "六爻起卦/分析失败");
  }
  return computed;
}

export function computeTarot(_params: any): any {
  offlineTechniqueUnavailable(
    "tarot",
    "塔罗应采用原生 Rust 牌组/牌阵引擎（14 牌组 71 牌阵），离线固定三牌一律拒绝"
  );
}

export function computeFengshui(_params: any): any {
  offlineTechniqueUnavailable(
    "fengshui",
    "风水罗盘/纳气/八宅等算法尚未支持离线计算（此前返回固定标记盘）"
  );
}

export function computeFenzhi(_params: any): any {
  offlineTechniqueUnavailable(
    "fenzhi",
    "分至节气需真实瑞士星历（原生 Rust 通道），离线写死节气表一律拒绝"
  );
}

export function computeLingqijing(_params: any): any {
  offlineTechniqueUnavailable(
    "lingqijing",
    "灵棋经已由原生 Rust 引擎实现（125 读/126 种子/165 卦辞校验），离线固定卦一律拒绝"
  );
}

export function computePlanetarium(_params: any): any {
  offlineTechniqueUnavailable(
    "planetarium",
    "天文馆应由真实星表与星历服务提供，离线固定参数一律拒绝"
  );
}

export function computeTaiyi(params: any): any {
  // 太乙是原版纯前端算法：执行逐字移植的原版 core（十六宫/主客算/断法/数理/格局/纳音）。
  const computed = computeTaiyiPan(params || {});
  if (!computed.ok) {
    return offlineTechniqueUnavailable("taiyi", computed.error || "太乙排盘失败");
  }
  return computed;
}

export function computeLiuren(params: any): any {
  // 六壬天地盘/四课/三传为原版纯前端算法：执行逐字提取的原版函数体。
  const computed = computeLiurenCase(params || {});
  if (!computed.ok) {
    return offlineTechniqueUnavailable("liureng-gods", computed.error || "六壬起课失败");
  }
  return computed;
}
