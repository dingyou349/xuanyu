import type { AiSendContextResult } from './aiSendContext';
import {
  anchorFromTechniqueRoute,
  resolveTechniqueRoute,
  type AnchoredEvidenceEntry,
  type ChartAnchorRef,
  type ToolTraceRecord,
} from './provenanceContracts';
import {
  readProvenanceEntriesSync,
  saveProvenanceBundle,
  saveProvenanceBundleSync,
} from './provenanceStore';

type EvidenceKind = 'chart' | 'material' | 'tool';

export type TurnEvidenceEntry = {
  id: string;
  kind: EvidenceKind;
  label: string;
  text: string;
  selectedExcerpt: boolean;
  /** 高模型遵循率短码（如 "E1".."E24"） */
  shortCode?: string;
  /** 完整未截断原文（仅保留于内存与本机 IndexedDB，不写入 localStorage） */
  fullText?: string;
  /** 自动绑定的盘面精确锚点 */
  anchor?: ChartAnchorRef;
  /** 对应技法键（如 "bazi" | "ziwei" | "natal" | "solarreturn"） */
  techniqueKey?: string;
  /** 产生该依据的工具名 */
  toolName?: string;
  /** 原始文本字符数 */
  rawChars?: number;
};

const MAX_ENTRIES = 24;
const MAX_EXCERPT = 2400;
const marker = /【(本机依据|依据):([^】\n]{1,80})】/g;
const shortCodeMarker = /[\[【]\s*(E[1-9][0-9]?(?:\s*[,，、]\s*E?[1-9][0-9]?)*)\s*[\]】](?!\()/gi;
const combinedMarker = /【(本机依据|依据):([^】\n]{1,80})】|[\[【]\s*(E[1-9][0-9]?(?:\s*[,，、]\s*E?[1-9][0-9]?)*)\s*[\]】](?!\()/gi;
const idPattern = /^[0-9a-f]{12}-[1-9][0-9]?$/;
const storageKey = (owner: string, answer: string) => `xuanyu.ai.answer-evidence.v1:${encodeURIComponent(owner)}:${answer}`;

function sections(text: string) {
  return text.split(/(?=^【[^】\n]+】[ \t]*\n)/m).filter(section => section.trim());
}

function transformOutsideCode(text: string, transform: (segment: string) => string): string {
  if (!text) return text;
  const keep: string[] = [];
  const masked = text.replace(/(```[\s\S]*?(?:```|$))|(`[^`\n]*`)/g, (match) => {
    keep.push(match);
    return `\u0000CODE_${keep.length - 1}\u0000`;
  });
  const transformed = transform(masked);
  return transformed.replace(/\u0000CODE_(\d+)\u0000/g, (_, idx: string) => keep[Number(idx)] ?? '');
}

function inferEvidenceAnchor(kind: EvidenceKind, label: string, text: string): ChartAnchorRef | undefined {
  if (kind === 'material') return undefined;

  let route = resolveTechniqueRoute(label);
  if (!route) {
    // 若标题较泛（如“本轮排盘与技法”），从正文首部标题行探测具体技法
    const head = text.slice(0, 240);
    const subHeading = /^(?:【([^】\n]+)】|\[([^\]\n]+)\])/m.exec(head);
    const candidate = subHeading?.[1] || subHeading?.[2];
    if (candidate) {
      route = resolveTechniqueRoute(candidate);
    }
    if (!route) {
      route = resolveTechniqueRoute(head.split('\n')[0] || '');
    }
  }
  if (!route) return undefined;

  let entityType: string | undefined;
  let techniqueKey = route.key;
  if (route.menu === 'bazi') {
    if (/大运|交运/i.test(label)) {
      entityType = 'dayun';
      techniqueKey = 'dayun';
    } else if (/流年|目标年/i.test(label) || /^目标年[： :]/m.test(text)) {
      entityType = 'liunian';
      techniqueKey = 'dayun';
    } else {
      entityType = 'chart';
    }
  } else if (route.menu === 'ziwei') {
    if (/四化/i.test(label)) {
      entityType = 'sihua';
      techniqueKey = 'sihua';
    } else if (/流年|大限/i.test(label) || /^目标年[： :]/m.test(text) || /^流年命宫/m.test(text)) {
      entityType = 'palace';
    } else {
      entityType = 'chart';
    }
  } else if (route.menu === 'direction') {
    entityType = 'technique';
  }

  return anchorFromTechniqueRoute(route, {
    label: label.slice(0, 120),
    techniqueKey,
    ...(entityType ? { entityType } : {}),
  });
}

function parseShortCodeNumbers(expr: string): number[] {
  return expr
    .split(/[,，、]/)
    .map((part) => part.trim().replace(/^e/i, ''))
    .filter((part) => /^[1-9][0-9]?$/.test(part))
    .map((part) => Number(part));
}

function rewriteEvidenceMarkers(
  content: string,
  entries: readonly TurnEvidenceEntry[],
  opts: {
    onTagged: (kind: string, id: string) => string;
    onShortCode: (entry: TurnEvidenceEntry | undefined) => string;
  },
): string {
  const byShortCode = new Map<string, TurnEvidenceEntry>();
  entries.forEach((entry, idx) => byShortCode.set((entry.shortCode || `E${idx + 1}`).toUpperCase(), entry));
  return transformOutsideCode(content, (segment) =>
    segment.replace(combinedMarker, (rawMatch, kind?: string, id?: string, expr?: string) => {
      if (kind && id !== undefined) return opts.onTagged(kind, id);
      if (expr) {
        const nums = parseShortCodeNumbers(expr);
        if (!nums.length || !entries.length) return rawMatch;
        return nums.map((num) => opts.onShortCode(byShortCode.get(`E${num}`) ?? entries[num - 1])).join('');
      }
      return rawMatch;
    }),
  );
}

export function createTurnEvidence() {
  const prefix = Array.from(crypto.getRandomValues(new Uint8Array(6)), byte => byte.toString(16).padStart(2, '0')).join('');
  const entries: TurnEvidenceEntry[] = [];
  const dispatched = new Set<string>();

  function add(kind: EvidenceKind, label: string, value: string, alreadyClipped = false, toolName?: string) {
    const fullText = value.trim();
    if (entries.length >= MAX_ENTRIES || fullText.length < 4 || /^未提供[：:]|^当前没有|^用户已关闭|^【以下技法因预算不足/.test(fullText)) return [];
    const existing = entries.find(entry => entry.kind === kind && entry.label === label && (entry.fullText ?? entry.text) === fullText);
    if (existing) return [existing];

    const target = kind === 'chart' ? fullText.search(/^(?:目标年[： :]|流年命宫|所在大限)/m) : -1;
    const start = target > MAX_EXCERPT / 2 ? Math.max(0, fullText.lastIndexOf('\n', target - 1) + 1) : 0;
    const excerpt = fullText.slice(start, start + MAX_EXCERPT).replace(/[\uD800-\uDBFF]$/, '');
    const index = entries.length + 1;
    const shortCode = `E${index}`;
    const cleanLabel = label.slice(0, 120);
    const anchor = inferEvidenceAnchor(kind, cleanLabel, fullText);

    const entry: TurnEvidenceEntry = {
      id: `${prefix}-${index}`,
      shortCode,
      kind,
      label: cleanLabel,
      text: excerpt,
      fullText,
      selectedExcerpt: alreadyClipped || excerpt !== fullText || /(?:已裁剪|已截断)/.test(fullText),
      ...(anchor ? { anchor, techniqueKey: anchor.techniqueKey } : {}),
      ...(toolName ? { toolName } : {}),
      rawChars: fullText.length,
    };
    entries.push(entry);
    return [entry];
  }

  function addSections(kind: EvidenceKind, label: string, text: string, toolName?: string) {
    return sections(text).flatMap(section => {
      const heading = /^【([^】\n]+)】[ \t]*\n/.exec(section);
      const name = heading?.[1] || label;
      return add(name.startsWith('命主实况') ? 'material' : kind, name, heading ? section.slice(heading[0].length) : section, false, toolName);
    });
  }

  return {
    addContext(context: AiSendContextResult) {
      return [
        ...addSections('chart', '本轮排盘与技法', context.sourceText),
        ...addSections('material', '本机资料', context.material.text.split('\n\n【提示：本机资料已达本轮字符预算')[0]),
      ];
    },
    addTool(name: string, label: string, content: string) {
      if (name === 'search_materials') {
        try {
          const result = JSON.parse(content) as { hits: { title: string; text: string; truncated: boolean }[] };
          return result.hits.flatMap(hit => add('material', hit.title, hit.text, hit.truncated, name));
        } catch { return []; }
      }
      if (name === 'read_enabled_materials') return addSections('material', label, content.split('\n\n【提示：本机资料已达本轮字符预算')[0], name);
      if (name === 'get_current_context' || name === 'calculate_technique') return addSections('chart', label, content, name);
      return add('tool', label, content, false, name);
    },
    markDispatched(items: readonly TurnEvidenceEntry[]) {
      for (const entry of items) dispatched.add(entry.id);
    },
    entries(): TurnEvidenceEntry[] {
      return [...entries];
    },
    toAnchoredEntries(): AnchoredEvidenceEntry[] {
      return toAnchoredEvidenceEntries(entries);
    },
    finish(content: string) {
      const used = new Set<string>();
      const accept = (entryId: string) => { used.add(entryId); return `【本机依据:${entryId}】`; };
      const text = rewriteEvidenceMarkers(content, entries, {
        onTagged(kind, id) {
          if (kind === '依据' && dispatched.has(id)) return accept(id);
          if (kind === '依据' && /^[1-9][0-9]*$/.test(id)) {
            const byIndex = entries[Number(id) - 1];
            if (byIndex && dispatched.has(byIndex.id)) return accept(byIndex.id);
          }
          return '（依据无法核对）';
        },
        onShortCode(entry) {
          return entry && dispatched.has(entry.id) ? accept(entry.id) : '（依据无法核对）';
        },
      });
      return { text, entries: entries.filter(entry => used.has(entry.id)) };
    },
  };
}

export function addEvidenceGuide<T extends { role: string; content: string }>(messages: T[], entries: readonly TurnEvidenceEntry[]): T[] {
  if (!entries.length || messages[0]?.role !== 'system') return messages;
  const guide = entries
    .map((entry, idx) => {
      const code = entry.shortCode || `E${idx + 1}`;
      const preview = entry.text.slice(0, 72).replace(/\s+/g, ' ');
      return `[${code}] 【依据:${entry.id}】 ${entry.label} · 片段起始「${preview}」`;
    })
    .join('\n');
  const firstId = entries[0]?.id || '<id>';
  return [
    {
      ...messages[0],
      content: `${messages[0].content}\n\n本轮依据索引（均为请求中的资料）。请在关键结论后优先标注短码如 [E1]、[E2]（亦可兼容 【依据:${firstId}】），区分原始资料、排盘结果和你的解读。不可引用索引之外的标记。\n${guide}`,
    },
    ...messages.slice(1),
  ];
}

export function withoutEvidenceMarkers(text: string): string {
  return transformOutsideCode(text, (segment) =>
    segment
      .replace(marker, '')
      .replace(shortCodeMarker, ''),
  );
}

/**
 * 将 `TurnEvidenceEntry[]` 转换为契约完整的 `AnchoredEvidenceEntry[]`。
 */
function toAnchoredEvidenceEntries(entries: readonly TurnEvidenceEntry[]): AnchoredEvidenceEntry[] {
  return entries.map((entry, idx) => {
    const shortCode = entry.shortCode || `E${idx + 1}`;
    const anchor = entry.anchor ?? inferEvidenceAnchor(entry.kind, entry.label, entry.fullText ?? entry.text);
    return {
      id: entry.id,
      shortCode,
      kind: entry.kind,
      label: entry.label,
      text: entry.text,
      ...(entry.fullText !== undefined ? { fullText: entry.fullText } : {}),
      selectedExcerpt: entry.selectedExcerpt,
      ...(anchor ? { anchor } : {}),
      ...(entry.techniqueKey || anchor?.techniqueKey
        ? { techniqueKey: entry.techniqueKey || anchor?.techniqueKey }
        : {}),
      ...(entry.toolName ? { toolName: entry.toolName } : {}),
      ...(entry.rawChars !== undefined ? { rawChars: entry.rawChars } : {}),
    };
  });
}

/**
 * 异步保存完整溯源数据包（完整原文 + 工具轨迹）至本机 IndexedDB。
 */
export function saveTurnEvidenceBundle(
  owner: string,
  evidenceBundleId: string,
  entries: readonly TurnEvidenceEntry[],
  toolTraces?: readonly ToolTraceRecord[],
  fullSystemPrompt?: string,
): Promise<boolean> {
  return saveProvenanceBundle(owner, evidenceBundleId, {
    entries: toAnchoredEvidenceEntries(entries),
    ...(toolTraces ? { toolTraces } : {}),
    ...(fullSystemPrompt !== undefined ? { fullSystemPrompt } : {}),
  });
}

function serializeForLocalStorage(entries: readonly TurnEvidenceEntry[]): TurnEvidenceEntry[] {
  return entries.slice(0, MAX_ENTRIES).map((entry, idx) => ({
    id: entry.id,
    kind: entry.kind,
    label: entry.label.slice(0, 120),
    text: entry.text.slice(0, MAX_EXCERPT),
    selectedExcerpt: entry.selectedExcerpt,
    ...(entry.shortCode ? { shortCode: entry.shortCode } : { shortCode: `E${idx + 1}` }),
    ...(entry.anchor ? { anchor: entry.anchor } : {}),
    ...(entry.techniqueKey ? { techniqueKey: entry.techniqueKey } : {}),
    ...(entry.toolName ? { toolName: entry.toolName } : {}),
    ...(entry.rawChars !== undefined ? { rawChars: entry.rawChars } : {}),
  }));
}

export function saveTurnEvidence(owner: string, answer: string, entries: readonly TurnEvidenceEntry[]): boolean {
  if (!entries.length) return true;
  const anchored = toAnchoredEvidenceEntries(entries);
  saveProvenanceBundleSync(owner, answer, { entries: anchored });
  try {
    localStorage.setItem(storageKey(owner, answer), JSON.stringify(serializeForLocalStorage(entries)));
    return true;
  } catch { return false; }
}

function isValidStoredEntry(entry: unknown): entry is TurnEvidenceEntry {
  if (!entry || typeof entry !== 'object') return false;
  const candidate = entry as Partial<TurnEvidenceEntry>;
  return (
    typeof candidate.id === 'string' &&
    idPattern.test(candidate.id) &&
    (candidate.kind === 'chart' || candidate.kind === 'material' || candidate.kind === 'tool') &&
    typeof candidate.label === 'string' &&
    candidate.label.length <= 120 &&
    typeof candidate.text === 'string' &&
    candidate.text.length > 0 &&
    candidate.text.length <= MAX_EXCERPT &&
    typeof candidate.selectedExcerpt === 'boolean'
  );
}

export function readTurnEvidence(owner: string, answer: string): TurnEvidenceEntry[] {
  const memoryEntries = readProvenanceEntriesSync(owner, answer);
  const memoryById = new Map(memoryEntries.map((item) => [item.id, item]));

  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey(owner, answer)) || 'null');
    if (Array.isArray(value) && value.length <= MAX_ENTRIES) {
      const parsed = value.filter(isValidStoredEntry).map((entry, idx) => {
        const mem = memoryById.get(entry.id);
        const anchor = entry.anchor ?? mem?.anchor ?? inferEvidenceAnchor(entry.kind, entry.label, mem?.fullText ?? entry.text);
        return {
          ...entry,
          shortCode: entry.shortCode ?? mem?.shortCode ?? `E${idx + 1}`,
          ...(anchor ? { anchor } : {}),
          ...(entry.techniqueKey || anchor?.techniqueKey ? { techniqueKey: entry.techniqueKey || anchor?.techniqueKey } : {}),
          ...(mem?.fullText ? { fullText: mem.fullText } : {}),
        };
      });
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Fall through to provenanceStore sync cache.
  }

  return memoryEntries.slice(0, MAX_ENTRIES);
}

export function answerEvidenceMarkdown(text: string, entries: readonly TurnEvidenceEntry[]): string {
  const indices = new Map<string, number>();
  const available = new Set(entries.map(entry => entry.id));
  const formatLink = (id: string) => {
    if (!indices.has(id)) indices.set(id, indices.size + 1);
    return `[依据 ${indices.get(id)}](#wence-evidence-${id})`;
  };

  return rewriteEvidenceMarkers(text, entries, {
    onTagged(kind, id) {
      if (kind === '本机依据') return !idPattern.test(id) || !available.has(id) ? '（本机依据不可用）' : formatLink(id);
      if (kind === '依据') {
        if (idPattern.test(id) && available.has(id)) return formatLink(id);
        if (/^[1-9][0-9]*$/.test(id)) {
          const byIndex = entries[Number(id) - 1];
          return byIndex && idPattern.test(byIndex.id) ? formatLink(byIndex.id) : '（本机依据不可用）';
        }
      }
      return '（依据无法核对）';
    },
    onShortCode(entry) {
      return entry && idPattern.test(entry.id) ? formatLink(entry.id) : '（本机依据不可用）';
    },
  });
}
