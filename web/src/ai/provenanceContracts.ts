import { mergeRouteTable } from "./provenanceRouteCatalog";

/**
 * 盘面元素精确锚点引用。
 * 用于回答内嵌微章、依据卡片与双向盘面联动（定位到具体菜单、子页及盘面实体）。
 */
export interface ChartAnchorRef {
  /** 规范计算引擎 kind（如 "astrology" | "bazi" | "ziwei" | "qizhengkin" | "qimen" | "liureng-gods" | "guazhan" | "india" | "synastry"） */
  kind: string;
  /** 规范主菜单 id，对照 TECHNIQUE_MENU（如 "astrochart" | "direction" | "bazi" | "ziwei" | "guolao" | "indiachart" | "relativechart" | "dunjia" | "liureng" | "guazhan"） */
  menuId: string;
  /** 可选子标签 id（如星运 28 门技法 id、"Comp"、"huangli"、"tongshu" 等） */
  subtabId?: string;
  /** 可选实体类型（如 "planet" | "aspect" | "house" | "pillar" | "dayun" | "liunian" | "palace" | "star" | "sihua" | "yao" | "qimen-palace" | "qimen-door" | "qimen-star" | "dasha" | "technique"） */
  entityType?: string;
  /** 可选实体规范键或定位符（如 "Sun" | "day_pillar" | "palace_ming" | "yao_1" | "Jupiter-MC"） */
  entityKey?: string;
  /** 可选人类可读展示标签（如 "日柱辛酉"、"命宫武曲"、"太阳返照"） */
  label?: string;
  /** 可选对应源技法键（如 "natal" | "bazi" | "dayun" | "ziwei" | "sihua" | "solarreturn"） */
  techniqueKey?: string;
  /** 可选高亮提示文本（用于 1.5s 脉冲框聚焦与滚动定位匹配） */
  highlightText?: string;
}

/**
 * 发送给模型的系统上下文分层类别（全链路透明透视）。
 */
export type ContextLayerKind =
  | "expert-base"
  | "chart-premise"
  | "technique"
  | "subject-facts"
  | "personal-style"
  | "personalization"
  | "memory"
  | "bundle-prompt"
  | "materials"
  | "template"
  | "history";

/**
 * 单层上下文的透明统计摘要（供发送前透视抽屉与历史轮次「推演账单」共用）。
 */
export interface ContextLayerSummary {
  /** 层唯一标识（如 "layer:technique:bazi" 或 "layer:materials"） */
  id: string;
  /** 分层类别 */
  kind: ContextLayerKind;
  /** 展示标题 */
  title: string;
  /** 对应技法键（仅 kind === "technique" 时通常有值） */
  techniqueKey?: string;
  /** 对应盘面锚点 */
  anchor?: ChartAnchorRef;
  /** 注入状态 */
  status: "ready" | "clipped" | "omitted" | "missing" | "disabled";
  /** 原始字符数 */
  rawChars: number;
  /** 实际纳入请求的字符数 */
  sentChars: number;
  /** 轻量摘要或首段预览（避免将超大正文重复写入 ChatMessage） */
  excerpt?: string;
  /** 关联依据短码（如 "E1"） */
  evidenceCode?: string;
  /** 关联完整依据 id（如 "<hex12>-1"） */
  evidenceId?: string;
}

/**
 * 单步工具调用的完整轨迹记录（入参、返回预览、耗时、审批与关联依据）。
 */
export interface ToolTraceRecord {
  /** 步骤 id（与 PiAgent step.id 对齐） */
  id: string;
  /** 工具名（如 "read_enabled_materials" | "search_materials" | "calculate_technique"） */
  toolName: string;
  /** 人类可读展示名称 */
  label: string;
  /** 步骤状态 */
  state: "sent" | "approved" | "denied" | "error";
  /** 入参 JSON 或人类可读摘要 */
  argsSummary?: string;
  /** 返回内容轻量预览（供消息气泡内联预览） */
  resultPreview?: string;
  /** 完整返回正文（仅存入本机 provenanceStore IndexedDB，不写入 localStorage ChatMessage） */
  fullResultText?: string;
  /** 原始返回字符数 */
  resultChars?: number;
  /** 是否发生截断 */
  truncated?: boolean;
  /** 工具执行耗时（毫秒） */
  durationMs?: number;
  /** 时间戳 */
  timestamp?: number;
  /** 本步骤产出的依据条目 id 列表 */
  evidenceIds?: string[];
  /** 错误信息（若有） */
  error?: string;
}

/**
 * 带精确盘面锚点与短码的溯源依据条目。
 * 与既有 `TurnEvidenceEntry` 保持结构兼容。
 */
export interface AnchoredEvidenceEntry {
  /** 规范唯一依据 id（如 "<hex12>-1"） */
  id: string;
  /** 面向模型的高遵循率短码（如 "E1".."E24"） */
  shortCode: string;
  /** 依据来源大类 */
  kind: "chart" | "material" | "tool";
  /** 依据标题（如 "四柱八字与十神"、"本机资料 · 滴天髓"） */
  label: string;
  /** 用于 UI 轻预览 / localStorage 兜底的摘要正文（最多 2400 字） */
  text: string;
  /** 完整原文（仅存本机 provenanceStore IndexedDB，不写入 localStorage） */
  fullText?: string;
  /** 是否经过截断或摘录 */
  selectedExcerpt: boolean;
  /** 自动绑定的精确盘面锚点 */
  anchor?: ChartAnchorRef;
  /** 对应技法键（如 "bazi" | "ziwei" | "natal" | "solarreturn"） */
  techniqueKey?: string;
  /** 产生该依据的工具名（仅工具产物时提供） */
  toolName?: string;
  /** 本条依据原始字符长度 */
  rawChars?: number;
}

/**
 * 单轮 AI 回答的「推演账单（Turn Provenance）」轻索引记录。
 * 挂载在 `ChatMessage` 与 `ChatMessageVariant` 上，支撑多版本切换与历史复核。
 */
export interface TurnProvenanceRecord {
  /** 契约版本 */
  version: 1;
  /** 关联的本机 IndexedDB 证据束主键（建议直接使用 variant.id 或 message.id） */
  evidenceBundleId: string;
  /** 本轮账单生成时间戳 */
  createdAt: number;
  /** 起盘前提快照（轻摘要） */
  chartPremise?: {
    subjectName?: string;
    recordType?: "chart" | "case";
    kind?: string;
    date?: string;
    time?: string;
    zone?: string;
    place?: string;
    latitude?: number;
    longitude?: number;
    gender?: string;
    houseSystem?: string;
    zodiac?: string;
    partnerName?: string;
    sourceSignature?: string;
    annualYear?: number;
  };
  /** 实算并纳入本轮的技法键列表 */
  mountedTechniques: string[];
  /** 未就绪/缺失的技法键列表 */
  missingTechniques?: string[];
  /** 本轮发送上下文分层统计明细 */
  layers: ContextLayerSummary[];
  /** 本轮注入的本机资料名称列表 */
  materialNames?: string[];
  /** 上下文开关与附加注入标记 */
  flags?: {
    hasSubjectFacts?: boolean;
    hasPersonalStyle?: boolean;
    hasMemory?: boolean;
    templateName?: string;
    askMode?: string;
    sourceContextEnabled?: boolean;
  };
  /** 本轮历史对话窗口统计 */
  historyWindow?: {
    count: number;
    chars: number;
    droppedCount?: number;
    hasSummary?: boolean;
  };
  /** 模型采样参数快照 */
  sampling?: {
    temperature?: number | null;
    topP?: number | null;
    thinkingLevel?: string;
  };
  /** 工具调用轻轨迹摘要（完整返回存于 provenanceStore） */
  toolTraces?: ToolTraceRecord[];
  /** 依据条数 */
  evidenceCount: number;
  /** 依据轻摘要列表 */
  evidenceSummary?: Array<{
    id: string;
    shortCode: string;
    kind: "chart" | "material" | "tool";
    label: string;
    anchor?: ChartAnchorRef;
  }>;
  /** 发送总字符数估算 */
  totalSentChars?: number;
}

/**
 * 权威技法路由表条目。
 */
export interface TechniqueRouteEntry {
  /** 规范技法键（或顶级菜单 id） */
  key: string;
  /** 规范计算引擎 kind */
  kind: string;
  /** 规范主菜单 id（严格对照 TECHNIQUE_MENU） */
  menu: string;
  /** 可选子标签 id（如 direction 28 门推运子标签、auxchart/calendar/zeri/relativechart 子标签） */
  subtab?: string;
  /** 中文标准名称 */
  label: string;
  /** 语义分类 */
  category?: "western" | "eastern" | "vedic" | "divination";
  /** 可匹配别名（含历史错误路由键、英文键、中文俗称等） */
  aliases?: readonly string[];
}

/**
 * 全项目唯一权威技法路由映射表（对照 `TECHNIQUE_MENU` 与 `DIRECTION_TECHNIQUES`）。
 */
const TECHNIQUE_ROUTE_TABLE: readonly TechniqueRouteEntry[] = mergeRouteTable();

const ROUTE_LOOKUP = new Map<string, TechniqueRouteEntry>();
const LABEL_FALLBACKS: Array<{ needle: string; entry: TechniqueRouteEntry }> = [];

function registerLookup(token: string | undefined, entry: TechniqueRouteEntry) {
  const clean = (token || "").trim().toLowerCase();
  if (!clean) return;
  if (!ROUTE_LOOKUP.has(clean)) {
    ROUTE_LOOKUP.set(clean, entry);
  }
}

for (const entry of TECHNIQUE_ROUTE_TABLE) {
  registerLookup(entry.key, entry);
  registerLookup(entry.label, entry);
  if (entry.label.length >= 2) {
    LABEL_FALLBACKS.push({ needle: entry.label.toLowerCase(), entry });
  }
  for (const alias of entry.aliases ?? []) {
    registerLookup(alias, entry);
    if (alias.length >= 2) {
      LABEL_FALLBACKS.push({ needle: alias.toLowerCase(), entry });
    }
  }
}

LABEL_FALLBACKS.sort((a, b) => b.needle.length - a.needle.length);

/**
 * 依据技法键、菜单 id、英文别名或中文标题解析规范路由。
 * 支持剥离 `（...）`、`·`、`：` 等修饰缀并按最长词优先回退匹配。
 */
export function resolveTechniqueRoute(keyOrLabel: string | undefined | null): TechniqueRouteEntry | null {
  const raw = String(keyOrLabel ?? "").trim();
  if (!raw) return null;

  const direct = ROUTE_LOOKUP.get(raw.toLowerCase());
  if (direct) return direct;

  const strippedParen = raw.replace(/[（(][^）)]*[）)]/g, "").trim();
  if (strippedParen) {
    const hit = ROUTE_LOOKUP.get(strippedParen.toLowerCase());
    if (hit) return hit;
  }

  for (const part of raw.split(/[·：:|｜/／]/)) {
    const cleanPart = part.replace(/[（(][^）)]*[）)]/g, "").trim().toLowerCase();
    if (!cleanPart) continue;
    const hit = ROUTE_LOOKUP.get(cleanPart);
    if (hit) return hit;
  }

  const lower = raw.toLowerCase();
  for (const candidate of LABEL_FALLBACKS) {
    if (lower.includes(candidate.needle)) {
      return candidate.entry;
    }
  }

  return null;
}

/**
 * 由路由条目构建标准 `ChartAnchorRef`。
 */
export function anchorFromTechniqueRoute(
  route: TechniqueRouteEntry,
  extra?: Partial<ChartAnchorRef>,
): ChartAnchorRef {
  return {
    kind: route.kind,
    menuId: route.menu,
    ...(route.subtab ? { subtabId: route.subtab } : {}),
    techniqueKey: route.key,
    label: route.label,
    ...extra,
  };
}
