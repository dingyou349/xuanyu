/**
 * 皇极经世（命盘侧）AI 快照 · **adapter 就绪 / 引擎未落地**（task-16 收尾）
 *
 * 共享 Rust 契约已提供 `wangji` 计算；实际请求仍取决于当前运行环境是否可访问计算服务。
 * 本适配器负责将真实原版形状的 `pan / xinyi` 格式化，空数据不会生成占位快照。
 * 当前工作台也可直接保存共享契约返回的真实结果。
 *
 * 原版来源：`components/huangji/HuangJiMain.js:188  export function buildSnapshotText(pan, xinyi, opts)`
 * （逐字留档见 `./huangjiSnapshot.ts`，源文件 sha256 = 00221655030148f3612086071ed231795e0a19abf4b9b41747664828ca4e1083）。
 *
 * 守卫：`pan` 缺失（或非对象）→ 返回 `''`；空串不覆盖旧快照（`saveTechniqueSnapshot` 语义）。
 */
import { buildHuangJiSnapshotText } from "./huangjiSnapshot";

export interface HuangJiSnapshotOptions {
  /** 原版 opts.classicSectionIndex（经典段落索引）；缺省交给原版默认。 */
  classicSectionIndex?: number;
  [key: string]: unknown;
}

/** `pan` 至少要有原版快照会读到的段（元会运世 / 值年卦 / 时方…）之一才算真实结果。 */
function hasRealPan(pan: unknown): boolean {
  if (!pan || typeof pan !== "object" || Array.isArray(pan)) return false;
  const keys = Object.keys(pan);
  if (keys.length === 0) return false;
  return keys.some((key) => /yunshi|yuanhui|guo|gua|shifang|zhiNian|year|pan|sections|snapshot/i.test(key));
}

/**
 * 皇极经世快照（面板适配 + 守卫）。
 * @returns 快照文本；无真实 pan 时返回 `''`（调用方不写该键）。
 */
export function buildHuangJiSnapshotFromPanel(
  pan: unknown,
  xinyi: unknown,
  options: HuangJiSnapshotOptions = {},
): string {
  if (!hasRealPan(pan)) return "";
  const text = buildHuangJiSnapshotText(pan, xinyi ?? null, options ?? {});
  const trimmed = `${text ?? ""}`.trim();
  // 原版无数据时的固定提示不当作快照落库（否则会给 AI 一段「暂无数据」的无用上下文）。
  if (!trimmed || /^暂无皇极经世数据$/.test(trimmed)) return "";
  return trimmed;
}

/** 共享契约提供皇极计算；不代表当前网络或运行时一定可用。 */
export const HUANGJI_ENGINE_AVAILABLE = true;
