/**
 * 离线计算引擎 - 七政四余古法 (QiZheng / GuoLao)
 *
 * 历史版本复用西洋近似引擎的星位再映射为七政十六曜，冒充"100% 契约与星阙端对齐"。
 * 七政择日/古法十二法已有原版源金标的原生 Rust 实现；本命盘在原生补齐前不得伪造。
 *
 * 现在 fail-closed：离线环境拒绝以近似结果冒充排盘。
 */
import { offlineTechniqueUnavailable } from "./offlineUnavailable";

export function computeQizhengFull(_params?: unknown): never {
  return offlineTechniqueUnavailable(
    "qizheng",
    "七政四余需调用本机高精度历算核心，当前环境暂不可用"
  );
}
