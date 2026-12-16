/**
 * 择日（zeri）条件注册表桥接 + UI 树工具。
 *
 * 十家条件注册表（天星/奇门/黄历/八字/太乙/紫微/六壬/三式/七政/印度）直接取用
 * `src/platform/zeri/` 逐字随包的原版引擎注册表（conditionTypes 单一真值源）。
 * UI 树模型与原版工作台同构（链式：组节点不持 op，兄弟第 2 个起各带 joiner），
 * 编译一律走各家原版 compile 函数——绝不在前端重写判据。
 *
 * 「停用」是移动端 UI 层加性字段（原版无）：`enabled === false` 的节点在编译前被
 * 剔除（compileUiTree 内 filterEnabled），编译预览与实际扫描用同一棵过滤后的树，
 * 不给用户看假结果；引擎本体零改动。
 */
import * as CT from "../../platform/zeri/conditionTypes.js";
import * as CG from "../../platform/zeri/conditionGlyph.js";
import * as QMCT from "../../platform/zeri/qimenConditionTypes.js";
import * as HLCT from "../../platform/zeri/huangliZeriConditionTypes.js";
import * as BZCT from "../../platform/zeri/baziZeriConditionTypes.js";
import * as TYCT from "../../platform/zeri/taiyiZeriConditionTypes.js";
import * as ZWCT from "../../platform/zeri/ziweiZeriConditionTypes.js";
import * as LRCT from "../../platform/zeri/liurengZeriConditionTypes.js";
import * as SSCT from "../../platform/zeri/sanshiZeriConditionTypes.js";
import * as QZCT from "../../platform/zeri/qizhengZeriConditionTypes.js";
import * as INCT from "../../platform/zeri/indiaZeriConditionTypes.js";
import { zeriErrorMessage, type ZeriConditionFieldSpec } from "./zeriTypes";

export type ZeriJoiner = "all" | "any" | "xor";

export interface ZeriUiLeaf {
  kind?: "leaf";
  type: string;
  negate?: boolean;
  /** 移动端加性「停用」开关（缺省=启用）；编译前剔除。 */
  enabled?: boolean;
  joiner?: ZeriJoiner;
  params: Record<string, unknown>;
}

export interface ZeriUiGroup {
  kind: "group";
  negate?: boolean;
  enabled?: boolean;
  joiner?: ZeriJoiner;
  children: ZeriUiNode[];
}

export type ZeriUiNode = ZeriUiLeaf | ZeriUiGroup;

export interface ZeriConditionTypeSpec {
  category?: string;
  label?: string;
  defaults?: Record<string, unknown>;
  fields?: ZeriConditionFieldSpec[];
  validate?: (params: Record<string, unknown>) => string;
  compile?: (params: Record<string, unknown>) => unknown;
  summary?: (params: Record<string, unknown>) => string;
  keyDeps?: unknown;
}

export interface ZeriConditionRegistry {
  /** 分册键（与 ZERI_WORKBENCH_TABS.key 对应）。 */
  key: string;
  /** 中文名（页签/标题用）。 */
  label: string;
  /** 是否已有可用分册面板（十分册全部在批）；未接面板的家注册表在但页签「尚未支持」。 */
  inBatch: boolean;
  /** 星阙本地找局工作台的初始条件和地点策略。 */
  scanDefaults?: { condition: string; location?: "beijing" };
  types: Record<string, ZeriConditionTypeSpec>;
  newLeaf: (type: string, joiner?: ZeriJoiner) => ZeriUiLeaf;
  newGroup: (joiner?: ZeriJoiner) => ZeriUiGroup;
  compile: (tree: ZeriUiNode) => unknown;
  summary: (leaf: ZeriUiLeaf) => string;
  /** 连接门中文（原版 JOINER_CN 单源）。 */
  joiners: Record<string, string>;
}

export const ZERI_CONDITION_REGISTRIES: Record<string, ZeriConditionRegistry> = {
  tianxing: {
    key: "tianxing", label: "天星择日", inBatch: true,
    types: CT.CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: CT.newLeaf, newGroup: CT.newGroup, compile: CT.compileTree,
    summary: CG.conditionSummaryText as (leaf: ZeriUiLeaf) => string,
    joiners: CT.JOINER_CN,
  },
  qimen: {
    key: "qimen", label: "奇门择日", inBatch: true,
    scanDefaults: { condition: "pattern_ji" },
    types: QMCT.QIMEN_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: QMCT.newQimenLeaf, newGroup: QMCT.newQimenGroup, compile: QMCT.compileQimenTree,
    summary: QMCT.qimenLeafSummary, joiners: CT.JOINER_CN,
  },
  huangli: {
    key: "huangli", label: "黄历择日", inBatch: true,
    scanDefaults: { condition: "tianshen_dao" },
    types: HLCT.HUANGLI_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: HLCT.newHuangliLeaf, newGroup: HLCT.newHuangliGroup, compile: HLCT.compileHuangliTree,
    summary: HLCT.huangliLeafSummary, joiners: CT.JOINER_CN,
  },
  bazi: {
    key: "bazi", label: "八字择日", inBatch: true,
    scanDefaults: { condition: "shensha_has", location: "beijing" },
    types: BZCT.BAZI_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: BZCT.newBaziLeaf, newGroup: BZCT.newBaziGroup, compile: BZCT.compileBaziTree,
    summary: BZCT.baziLeafSummary, joiners: CT.JOINER_CN,
  },
  taiyi: {
    key: "taiyi", label: "太乙择日", inBatch: true,
    scanDefaults: { condition: "geju_kind", location: "beijing" },
    types: TYCT.TAIYI_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: TYCT.newTaiyiLeaf, newGroup: TYCT.newTaiyiGroup, compile: TYCT.compileTaiyiTree,
    summary: TYCT.taiyiLeafSummary, joiners: CT.JOINER_CN,
  },
  ziwei: {
    key: "ziwei", label: "紫微择日", inBatch: true,
    scanDefaults: { condition: "ming_zhu_xing", location: "beijing" },
    types: ZWCT.ZIWEI_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: ZWCT.newZiweiLeaf, newGroup: ZWCT.newZiweiGroup, compile: ZWCT.compileZiweiTree,
    summary: ZWCT.ziweiLeafSummary, joiners: CT.JOINER_CN,
  },
  liureng: {
    key: "liureng", label: "六壬择日", inBatch: true,
    scanDefaults: { condition: "ke_name", location: "beijing" },
    types: LRCT.LIURENG_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: LRCT.newLiurengLeaf, newGroup: LRCT.newLiurengGroup, compile: LRCT.compileLiurengTree,
    summary: LRCT.liurengLeafSummary, joiners: CT.JOINER_CN,
  },
  sanshi: {
    key: "sanshi", label: "三式择日", inBatch: true,
    scanDefaults: { condition: "lr_ke_name", location: "beijing" },
    types: SSCT.SANSHI_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: SSCT.newSanshiLeaf, newGroup: SSCT.newSanshiGroup, compile: SSCT.compileSanshiTree,
    summary: SSCT.sanshiLeafSummary, joiners: CT.JOINER_CN,
  },
  qizheng: {
    key: "qizheng", label: "七政择日", inBatch: true,
    types: QZCT.QIZHENG_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: QZCT.newQizhengLeaf, newGroup: QZCT.newQizhengGroup, compile: QZCT.compileQizhengTree,
    summary: QZCT.qizhengLeafSummary, joiners: CT.JOINER_CN,
  },
  india: {
    key: "india", label: "印度择日", inBatch: true,
    types: INCT.INDIA_CONDITION_TYPES as Record<string, ZeriConditionTypeSpec>,
    newLeaf: INCT.newIndiaLeaf, newGroup: INCT.newIndiaGroup, compile: INCT.compileIndiaTree,
    summary: INCT.indiaLeafSummary, joiners: CT.JOINER_CN,
  },
};

// ─────────────────────── UI 树工具（链式模型） ───────────────────────

export function isUiGroup(node: ZeriUiNode): node is ZeriUiGroup {
  return !!node && ((node as ZeriUiGroup).kind === "group" || Array.isArray((node as ZeriUiGroup).children));
}

/** 组内子节点连接门（首子恒 all；链式左折叠，与原版 compileChain 同律）。 */
export function childJoiner(node: ZeriUiNode): ZeriJoiner {
  const j = (node as ZeriUiLeaf).joiner;
  return j === "any" || j === "xor" ? j : "all";
}

export function getAt(root: ZeriUiNode, path: number[]): ZeriUiNode | null {
  let node: ZeriUiNode | null = root;
  for (const idx of path) {
    if (!node || !isUiGroup(node)) return null;
    node = node.children[idx] ?? null;
  }
  return node;
}

export function mapAt(root: ZeriUiNode, path: number[], fn: (node: ZeriUiNode) => ZeriUiNode): ZeriUiNode {
  if (!path.length) return fn(root);
  const [head, ...rest] = path;
  if (!isUiGroup(root)) return root;
  const children = root.children.map((child, i) => (i === head ? mapAt(child, rest, fn) : child));
  return { ...root, children };
}

export function removeAt(root: ZeriUiNode, path: number[]): ZeriUiNode {
  if (!path.length) return root;
  const [head, ...rest] = path;
  if (!isUiGroup(root)) return root;
  if (!rest.length) {
    return { ...root, children: root.children.filter((_, i) => i !== head) };
  }
  return { ...root, children: root.children.map((child, i) => (i === head ? removeAt(child, rest) : child)) };
}

export function appendChild(root: ZeriUiNode, path: number[], child: ZeriUiNode): ZeriUiNode {
  return mapAt(root, path, (node) => {
    if (!isUiGroup(node)) return node;
    return { ...node, children: [...node.children, child] };
  });
}

/** 剔除停用节点（enabled === false）；组被剔空后组自身也剔除；根组恒保留（空根=编译报错，如实呈现）。 */
export function filterEnabled(node: ZeriUiNode): ZeriUiNode | null {
  if ((node as ZeriUiNode).enabled === false) return null;
  if (!isUiGroup(node)) return node;
  const children = node.children.map((child) => filterEnabled(child)).filter((child): child is ZeriUiNode => !!child);
  return { ...node, children };
}

export interface ZeriCompileOutcome {
  ok: boolean;
  /** 编译产物（后端条件树；扫描/快照实际消费形）。 */
  compiled?: unknown;
  error?: string;
  /** 启用的叶数（停用节点已剔除）。 */
  enabledLeaves: number;
  /** 全部停用的叶数。 */
  disabledLeaves: number;
}

function countLeaves(node: ZeriUiNode, acc = { enabled: 0, disabled: 0 }) {
  if ((node as ZeriUiNode).enabled === false) {
    if (!isUiGroup(node)) acc.disabled += 1;
    return acc;
  }
  if (isUiGroup(node)) {
    node.children.forEach((child) => countLeaves(child, acc));
  } else {
    acc.enabled += 1;
  }
  return acc;
}

/** UI 树 → 原版 compile（先剔停用；空条件/非法条件如实返回错误，绝不吞）。 */
export function compileUiTree(registry: ZeriConditionRegistry, tree: ZeriUiNode): ZeriCompileOutcome {
  const counts = countLeaves(tree);
  const filtered = filterEnabled(tree);
  if (!filtered || (isUiGroup(filtered) && filtered.children.length === 0)) {
    return { ok: false, error: counts.disabled > 0 ? "全部条件已停用：无启用条件" : "请先添加至少一条征象条件", enabledLeaves: 0, disabledLeaves: counts.disabled };
  }
  try {
    const compiled = registry.compile(filtered);
    return { ok: true, compiled, enabledLeaves: counts.enabled, disabledLeaves: counts.disabled };
  } catch (error: unknown) {
    return { ok: false, error: zeriErrorMessage(error, String(error)), enabledLeaves: counts.enabled, disabledLeaves: counts.disabled };
  }
}

/** 优先使用分册的初始条件。无指定条件的分册使用首个可编译条件。 */
export function defaultTreeFor(registry: ZeriConditionRegistry): ZeriUiNode {
  if (registry.scanDefaults) {
    return { ...registry.newGroup("all"), children: [registry.newLeaf(registry.scanDefaults.condition)] };
  }
  for (const type of Object.keys(registry.types)) {
    const leaf = registry.newLeaf(type);
    try {
      registry.compile({ ...registry.newGroup("all"), children: [leaf] });
      return { ...registry.newGroup("all"), children: [leaf] };
    } catch {
      // 该类型缺省参数即不合法/未实现——继续找下一个；找不到就空根
    }
  }
  return { ...registry.newGroup("all"), children: [] };
}

/** 树文本（快照/预览共用；与原版 describeTreeLines 同构：组无 op，兄弟第 2 起带门中文）。 */
export function describeUiTree(registry: ZeriConditionRegistry, node: ZeriUiNode, depth = 0, index = 0, out: string[] = []): string[] {
  const indent = "  ".repeat(depth);
  const gate = index > 0 ? `${registry.joiners[childJoiner(node)] || registry.joiners.all} ` : "";
  const off = node.enabled === false ? "（停用）" : "";
  if (isUiGroup(node)) {
    out.push(`${indent}${gate}${node.negate ? "非·" : ""}分组(${node.children.length}条)${off}`);
    node.children.forEach((child, i) => describeUiTree(registry, child, depth + 1, i, out));
    return out;
  }
  let setting = "";
  try {
    setting = `${registry.summary(node) || ""}`;
  } catch {
    setting = node.type;
  }
  out.push(`${indent}${gate}${node.negate ? "非 " : ""}${setting || node.type}${off}`);
  return out;
}

