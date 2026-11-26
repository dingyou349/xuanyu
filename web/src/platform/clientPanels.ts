import { isTauri } from "./tauriBridge";
import {
  CLIENT_ENGINE_KINDS as DERIVED_CLIENT_ENGINE_KINDS,
  NATIVE_PANEL_KINDS as DERIVED_NATIVE_PANEL_KINDS,
  isClientOwnedKind,
} from "./nativeCapabilities";

/**
 * 原生端由「面板自行调用原生 RPC」的技法（`nativeCapabilities.nativeEntry === "panel"`）。
 *
 * 这些技法的算法已在 Rust 完成并有原版金标，但没有接入 `calculate_chart` 的
 * 建盘白名单；若仍走建盘接口会被 fail-closed 拒绝，导致面板永远不可达。
 * 在原生端为它们建立空壳 Chart（result 为空），由面板按自身 RPC 真实计算：
 * 面板拿不到结果时只显示明确状态，不会伪造盘面。
 *
 * 浏览器/网页端保持原有链路（正式后端固定核心），不做短路。
 *
 * **真值来源**：`platform/nativeCapabilities.ts` 是唯一真值表，本集合由它派生
 * （一致性测试：web/tests/native-capability-consistency.test.ts）。不要在此手写 kind。
 */
export const NATIVE_PANEL_KINDS: ReadonlySet<string> = DERIVED_NATIVE_PANEL_KINDS;

/**
 * 网页端也已接入真实 RPC 的面板自算 kind：
 * 这些技法不在 `/charts/calculate` 建盘白名单内，网页同样需要建空壳 Chart，
 * 再由面板调用 `/predict/native` 或 `/api/v1/chart-rpc` 取真实结果。
 * 未列入的 panel 行（如太阳弧/推运）仍走正式后端建盘链路。
 */
export const WEB_PANEL_KINDS: ReadonlySet<string> = new Set([
  "heluo",
  "zhengchuan",
  "guice",
  "xiaoliuren",
  "feigong",
]);

/**
 * 纯历法计算、两端都由本地引擎完成的 kind（黄历/农历）：
 * 不依赖任何后端即可生成真实月历与老黄历（platform/calendar/*，lunar-javascript 真历法），
 * 因此原生端不再走建盘白名单（旧行为：真机点击报 not yet implemented）。
 *
 * 真值来源同上（`nativeEntry === "client-engine"`）。
 */
export const CLIENT_ENGINE_KINDS: ReadonlySet<string> = DERIVED_CLIENT_ENGINE_KINDS;

/**
 * 该 kind 是否由客户端自己接管计算（不走 `calculate_chart` 建盘）：
 * 1. 客户端独立模块 / 本地历法引擎：两端都成立；
 * 2. 原生面板自算：仅在原生端成立（浏览器端仍走正式后端固定核心）。
 */
export function isClientComputedKind(kind: string): boolean {
  if (isClientOwnedKind(kind)) return true;
  if (NATIVE_PANEL_KINDS.has(kind)) {
    // 网页端：仅对已接入真实 RPC 的面板建空壳；其余仍走正式建盘。
    return isTauri() || WEB_PANEL_KINDS.has(kind);
  }
  return false;
}
