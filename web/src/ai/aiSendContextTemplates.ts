import type { AiLocalMaterial } from "./aiWorkspaceStore";

export const TEMPLATE_VARIABLES = [
  "user_prompt",
  "source_context",
  "retrieved_context",
  "conversation_history",
  "system_prompt",
] as const;

export type AiTemplateVariable = (typeof TEMPLATE_VARIABLES)[number];

export const TEMPLATE_VARIABLE_LABELS: Record<AiTemplateVariable, string> = {
  user_prompt: "本轮用户问题",
  source_context: "当前命盘 / 技法上下文",
  retrieved_context: "本次注入的本机资料（已按预算截断）",
  conversation_history: "最近对话历史",
  system_prompt: "系统提示词（不含本轮资料与模版）",
};

export const TEMPLATE_SAMPLE_VALUES: Record<AiTemplateVariable, string> = {
  user_prompt: "（示例）请分析我的命盘与当前运势",
  source_context: "（示例）命盘与技法上下文",
  retrieved_context: "（示例）本机资料片段",
  conversation_history: "[user] 上一轮问题\n[assistant] 上一轮回答",
  system_prompt: "（示例）系统提示",
};

const TEMPLATE_VARIABLE_SET = new Set<string>(TEMPLATE_VARIABLES);
const VARIABLE_LIST_TEXT = TEMPLATE_VARIABLES.map((key) => `{{${key}}}`).join("、");

export interface TemplateRenderResult {
  text: string;
  variablesUsed: AiTemplateVariable[];
}

/**
 * 严格解析模版变量。
 *
 * - 只接受 {{user_prompt}} 等已登记变量（允许 {{ name }} 形式的花括号内空格）。
 * - 未知变量、空变量、未闭合的 `{{`、多余的 `}}` 一律抛错，绝不静默回落原文。
 * - 关闭 HTML 转义：模版最终进入 system prompt 纯文本，不做网页渲染。
 */
export function renderPromptTemplate(
  source: string,
  values: Partial<Record<AiTemplateVariable, string>>,
): TemplateRenderResult {
  const text = String(source ?? "");
  if (!text.trim()) {
    throw new Error("模版内容不能为空");
  }

  const used = new Set<AiTemplateVariable>();
  let cursor = 0;
  let rendered = "";

  while (cursor < text.length) {
    const open = text.indexOf("{{", cursor);
    const strayClose = text.indexOf("}}", cursor);

    if (open < 0) {
      const rest = text.slice(cursor);
      if (strayClose >= 0) {
        throw new Error(`模版语法错误：第 ${strayClose + 1} 个字符处存在多余的 "}}"`);
      }
      rendered += rest;
      break;
    }

    if (strayClose >= 0 && strayClose < open) {
      throw new Error(`模版语法错误：第 ${strayClose + 1} 个字符处存在多余的 "}}"`);
    }

    rendered += text.slice(cursor, open);

    const close = text.indexOf("}}", open + 2);
    if (close < 0) {
      throw new Error(`模版语法错误：第 ${open + 1} 个字符处的 "{{" 未闭合`);
    }

    const rawName = text.slice(open + 2, close);
    const name = rawName.trim();
    if (!name) {
      throw new Error("模版语法错误：存在空的 {{}} 变量");
    }
    if (name.includes("{") || name.includes("}")) {
      throw new Error(`模版语法错误：变量 {{${name}}} 内不能再包含花括号`);
    }
    if (!TEMPLATE_VARIABLE_SET.has(name)) {
      throw new Error(`模版变量不受支持：{{${name}}}；可用变量：${VARIABLE_LIST_TEXT}`);
    }

    const variable = name as AiTemplateVariable;
    used.add(variable);
    rendered += values[variable] ?? "";
    cursor = close + 2;
  }

  return { text: rendered, variablesUsed: [...used] };
}

export interface AiMaterialInjectionItem {
  id: string;
  name: string;
  rawChars: number;
  injectedChars: number;
  truncated: boolean;
}

export interface AiMaterialInjectionResult {
  enabledCount: number;
  injectedCount: number;
  skippedByLimit: number;
  emptyCount: number;
  rawChars: number;
  injectedChars: number;
  budgetChars: number;
  truncated: boolean;
  disabledBySetting: boolean;
  text: string;
  items: AiMaterialInjectionItem[];
}

const MATERIAL_TRUNCATION_MARKER =
  "\n\n【提示：本机资料已达本轮字符预算，后续内容被截断】";

/**
 * 把启用的本机资料拼成受预算约束的上下文块。
 *
 * 预算按最终写入 system prompt 的字符数计算（含资料标题、分隔符与截断提示）；
 * 超预算时按顺序裁剪，绝不发出“预览显示 2000 字、实际发了 5000 字”的账。
 */
export function buildMaterialContext(
  materials: AiLocalMaterial[],
  options: { enabled: boolean; budgetChars: number; maxMaterials: number },
): AiMaterialInjectionResult {
  const enabledMaterials = (Array.isArray(materials) ? materials : []).filter(
    (item) => item && item.enabled,
  );
  const nonEmpty = enabledMaterials.filter((item) => item.content.trim().length > 0);
  const emptyCount = enabledMaterials.length - nonEmpty.length;
  const budgetChars = Math.max(0, Math.floor(Number(options.budgetChars) || 0));
  const maxMaterials = Math.max(1, Math.floor(Number(options.maxMaterials) || 1));
  const rawChars = nonEmpty.reduce((sum, item) => sum + item.content.trim().length, 0);

  if (!options.enabled) {
    return {
      enabledCount: enabledMaterials.length,
      injectedCount: 0,
      skippedByLimit: 0,
      emptyCount,
      rawChars,
      injectedChars: 0,
      budgetChars,
      truncated: false,
      disabledBySetting: true,
      text: "",
      items: [],
    };
  }

  const selected = nonEmpty.slice(0, maxMaterials);
  const skippedByLimit = nonEmpty.length - selected.length;

  interface Block {
    material: AiLocalMaterial;
    text: string;
    start: number;
    end: number;
  }

  const blocks: Block[] = [];
  let offset = 0;
  selected.forEach((material) => {
    const text = `【本机资料 · ${material.name}】\n${material.content.trim()}`;
    if (blocks.length > 0) offset += 2;
    blocks.push({ material, text, start: offset, end: offset + text.length });
    offset += text.length;
  });

  const fullText = blocks.map((block) => block.text).join("\n\n");
  let text = fullText;
  let cutoff = fullText.length;
  let truncated = false;

  if (fullText.length > budgetChars) {
    truncated = true;
    if (budgetChars > MATERIAL_TRUNCATION_MARKER.length) {
      cutoff = budgetChars - MATERIAL_TRUNCATION_MARKER.length;
      text = fullText.slice(0, cutoff) + MATERIAL_TRUNCATION_MARKER;
    } else {
      cutoff = budgetChars;
      text = fullText.slice(0, budgetChars);
    }
  }

  const items: AiMaterialInjectionItem[] = blocks.map((block) => {
    const rawItemChars = block.material.content.trim().length;
    if (block.start >= cutoff) {
      return {
        id: block.material.id,
        name: block.material.name,
        rawChars: rawItemChars,
        injectedChars: 0,
        truncated: true,
      };
    }
    const injected = Math.min(block.end, cutoff) - block.start;
    return {
      id: block.material.id,
      name: block.material.name,
      rawChars: rawItemChars,
      injectedChars: Math.max(0, injected),
      truncated: block.end > cutoff,
    };
  });

  return {
    enabledCount: enabledMaterials.length,
    injectedCount: items.filter((item) => item.injectedChars > 0).length,
    skippedByLimit,
    emptyCount,
    rawChars,
    injectedChars: text.length,
    budgetChars,
    truncated,
    disabledBySetting: false,
    text,
    items,
  };
}
