// @ts-nocheck
/**
 * 离线计算引擎 - 印度占星 (Vedic / Jyotish)
 *
 * 历史版本在西洋近似引擎之上叠加简化 ayanamsa 偏移冒充"100% 契约与星阙精度对齐"，
 * 星位与真实 Swiss 结果不符。印度占星的完整算法已移植为原生 Rust（india_*.rs，
 * 22 份原版 oracle），必须走原生通道。
 *
 * 现在 fail-closed：离线环境拒绝以近似结果冒充排盘。
 */
import { offlineTechniqueUnavailable } from "./offlineUnavailable";

export function computeIndiaFull(_params: any): any {
  offlineTechniqueUnavailable(
    "india",
    "印度占星已由原生 Rust（含 22 份基准样本）实现，离线近似一律拒绝"
  );
}
