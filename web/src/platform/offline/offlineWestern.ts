// @ts-nocheck
/**
 * 离线计算引擎 - 西洋占星盘 (Western Natal Chart)
 *
 * 历史版本在这里用简化解析式（太阳/水星/火星等一阶近似、扇区插值分宫、
 * `isDiurnal = 6~18 时`）冒充"与星阙端 1:1 一致"的本命盘。这些结果与真实
 * 瑞士星历相差可达数度，属于典型的"算不出来伪装成算出来了"。
 *
 * 现在 fail-closed：离线/浏览器环境没有与该技法等价的原版算法时，一律拒绝计算，
 * 由原生 Rust（瑞士星历）或正式后端提供真实结果。
 */
import { offlineTechniqueUnavailable } from "./offlineUnavailable";

export function computeWesternChart(_params: any): any {
  offlineTechniqueUnavailable(
    "astrology",
    "本命盘需要瑞士星历（原生 Rust 引擎）或正式后端，离线近似公式会产生错误星位"
  );
}
