/** A source prefix and independently calculated technique layers. */
export interface MountBudgetSource {
  prefix: string;
  layers: { key: string; title: string; content: string }[];
}

export interface MountLayerBudgetStat {
  key: string;
  title: string;
  rawChars: number;
  keptChars: number;
  clipped: boolean;
  dropped: boolean;
}

export interface MountBudgetResult {
  text: string;
  budgetChars: number;
  rawChars: number;
  clipped: string[];
  omitted: string[];
  layerStats: Record<string, MountLayerBudgetStat>;
}

// Match the reference's conservative CJK budget. These are estimates, not a
// provider guarantee; an unknown model falls back to 24,000 characters.
const MODEL_WINDOWS: ReadonlyArray<[string, number]> = [
  ['claude-sonnet-5', 1_000_000], ['claude-sonnet-4-6', 1_000_000],
  ['claude-opus-5', 1_000_000], ['claude-opus-4-6', 1_000_000],
  ['claude-opus-4-7', 1_000_000], ['claude-opus-4-8', 1_000_000],
  ['claude-fable', 1_000_000], ['claude-mythos', 1_000_000], ['claude-haiku-5', 1_000_000],
  ['claude-', 200_000], ['gpt-6', 1_050_000], ['gpt-5', 400_000],
  ['gpt-4.1', 1_000_000], ['gpt-4o', 128_000], ['o3', 200_000],
  ['gemini-', 1_048_576], ['deepseek', 131_072], ['kimi', 262_144],
  ['qwen', 131_072], ['glm', 131_072], ['llama', 131_072],
  ['mistral', 131_072], ['grok', 262_144], ['neon', 200_000],
  ['doubao', 131_072], ['minimax', 200_000], ['hunyuan', 131_072],
  ['seed', 131_072], ['step', 131_072], ['yi-', 131_072],
  ['moonshot', 131_072], ['ernie', 131_072], ['spark', 131_072],
  ['xuanyu', 200_000],
];

export function mountBudgetForModel(model?: string): number {
  const raw = (model || '').trim().toLowerCase();
  const name = raw.includes('claude') ? raw.replace(/(\d+)\.(\d+)/g, '$1-$2') : raw;
  const windowSize = MODEL_WINDOWS.find(([match]) => name.includes(match))?.[1];
  if (!windowSize) return 24_000;
  const output = Math.max(1024, Math.min(16_384, Math.floor(windowSize / 4)));
  return Math.max(2000, Math.min(120_000, Math.floor(Math.max(1024, windowSize - output) * 0.6 * 1.6)));
}

function safeSlice(text: string, length: number): string {
  let end = Math.max(0, Math.min(text.length, length));
  if (end > 0 && end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
  return text.slice(0, end);
}

/** Keep whole labelled sections when possible; always identify the omission. */
function clipContent(text: string, limit: number): string {
  if (text.length <= limit) return text;
  if (limit <= 0) return '';
  const sections: { title: string; text: string }[] = [];
  let current: { title: string; lines: string[] } = { title: '', lines: [] };
  const push = () => {
    if (current.title || current.lines.some(line => line.trim())) sections.push({ title: current.title || '前言', text: current.lines.join('\n') });
  };
  for (const line of text.split('\n')) {
    const match = line.trim().match(/^(?:\[(.+)\]|【(.+)】)$/);
    if (match) { push(); current = { title: (match[1] || match[2]).trim(), lines: [line] }; }
    else current.lines.push(line);
  }
  push();
  if (sections.some(section => section.title !== '前言')) {
    for (let count = sections.length - 1; count > 0; count--) {
      const omitted = sections.slice(count);
      const note = `\n...[已裁剪：略去${omitted.length}段（${omitted.slice(0, 3).map(s => s.title).join('、')}${omitted.length > 3 ? '等' : ''}）]`;
      const kept = sections.slice(0, count).map(section => section.text).join('\n');
      if (kept.length + note.length <= limit) return kept + note;
    }
  }
  const note = '\n...[已裁剪]';
  return limit >= note.length ? safeSlice(text, limit - note.length) + note : safeSlice(note, limit);
}

const titleOf = (title: string) => safeSlice(String(title || '未命名技法').replace(/\s+/g, ' ').trim(), 120);
const omittedNotice = (titles: string[]) => {
  if (!titles.length) return '';
  const visible: string[] = [];
  for (const title of titles) {
    if (visible.join('、').length + title.length > 4000) break;
    visible.push(title);
  }
  return `【以下技法因预算不足未纳入：${visible.join('、')}${visible.length < titles.length ? `等共${titles.length}项` : ''}】`;
};

/** Build the same source text used by preview, templates and the request. */
export function budgetMountSource(source: MountBudgetSource, facts: string, budgetChars: number): MountBudgetResult {
  const budget = Math.max(0, Math.floor(budgetChars));
  const prefix = source.prefix || '';
  const all = source.layers.filter(layer => layer.content).map(layer => ({ ...layer, title: titleOf(layer.title) }));
  const textFor = (layers: typeof all) => [prefix, ...layers.map(layer => `【${layer.title}】\n${layer.content}`), facts].filter(Boolean).join('\n\n');
  const rawChars = textFor(all).length;
  const fullLayerStats = (): Record<string, MountLayerBudgetStat> => {
    const stats: Record<string, MountLayerBudgetStat> = {};
    for (const layer of all) {
      stats[layer.key] = {
        key: layer.key,
        title: layer.title,
        rawChars: layer.content.length,
        keptChars: layer.content.length,
        clipped: false,
        dropped: false,
      };
    }
    return stats;
  };
  if (rawChars <= budget) return { text: textFor(all), budgetChars: budget, rawChars, clipped: [], omitted: [], layerStats: fullLayerStats() };

  // Each retained layer needs its label and up to 600 characters. As in the
  // reference, later layers are omitted if even that floor cannot be met.
  const active = [...all];
  const dropped: typeof all = [];
  const fixed = [prefix, facts].filter(Boolean).join('\n\n');
  const required = () => fixed.length + active.reduce((sum, layer) => sum + layer.title.length + 5 + Math.min(600, layer.content.length), 0)
    + (dropped.length ? omittedNotice(dropped.map(layer => layer.title)).length + 2 : 0);
  while (active.length && required() > budget) dropped.unshift(active.pop()!);
  const notice = omittedNotice(dropped.map(layer => layer.title));
  if (required() > budget) {
    // Preserve an explicit omission notice and the facts even when an
    // unusually long case premise alone would exhaust the entire budget.
    const compactNotice = notice.length + 2 <= budget ? notice : safeSlice('【部分技法因预算不足未纳入】', budget);
    let available = Math.max(0, budget - compactNotice.length - (compactNotice ? 2 : 0));
    const factsLimit = facts.length && prefix.length ? Math.min(facts.length, Math.floor(available / 2)) : Math.min(facts.length, available);
    const keptFacts = clipContent(facts, factsLimit);
    available = Math.max(0, available - keptFacts.length - (keptFacts && prefix ? 2 : 0));
    const keptPrefix = clipContent(prefix, available);
    const clipped = [keptPrefix !== prefix ? '案例前提' : '', keptFacts !== facts ? '命主事实' : ''].filter(Boolean);
    const layerStats: Record<string, MountLayerBudgetStat> = {};
    for (const layer of dropped) {
      layerStats[layer.key] = { key: layer.key, title: layer.title, rawChars: layer.content.length, keptChars: 0, clipped: false, dropped: true };
    }
    return { text: [compactNotice, keptPrefix, keptFacts].filter(Boolean).join('\n\n'), budgetChars: budget, rawChars, clipped, omitted: dropped.map(layer => layer.title), layerStats };
  }
  const overhead = [prefix, ...active.map(layer => `【${layer.title}】\n`), notice, facts].filter(Boolean).join('\n\n').length;
  let left = Math.max(0, budget - overhead);
  const result = new Map<(typeof all)[number], string>();
  const clipped: string[] = [];
  const layerStats: Record<string, MountLayerBudgetStat> = {};
  for (const layer of dropped) {
    layerStats[layer.key] = { key: layer.key, title: layer.title, rawChars: layer.content.length, keptChars: 0, clipped: false, dropped: true };
  }
  const sorted = active.toSorted((a, b) => a.content.length - b.content.length);
  sorted.forEach((layer, index) => {
    const share = Math.floor(left / (sorted.length - index));
    const take = Math.min(layer.content.length, Math.max(share, Math.min(600, layer.content.length)), left);
    const content = clipContent(layer.content, take);
    result.set(layer, content);
    const isClipped = content !== layer.content;
    if (isClipped) clipped.push(layer.title);
    layerStats[layer.key] = {
      key: layer.key,
      title: layer.title,
      rawChars: layer.content.length,
      keptChars: content.length,
      clipped: isClipped,
      dropped: false,
    };
    left -= content.length;
  });
  let text = [prefix, ...active.map(layer => `【${layer.title}】\n${result.get(layer) || ''}`), notice, facts].filter(Boolean).join('\n\n');
  // A single enormous mandatory prefix or fact block can itself exceed the
  // available budget. Keep the explicit marker rather than silently slicing.
  if (text.length > budget) text = clipContent(text, budget);
  return { text, budgetChars: budget, rawChars, clipped, omitted: dropped.map(layer => layer.title), layerStats };
}

/**
 * 参照星阙 snapshotSourceMismatch 口径（宁漏勿误伤）：
 * 从技法快照前部提取起盘日期时间（裁至分钟）并与当前挂载案例对比；
 * 任一侧信息缺失时返回 'unknown'，仅在确认冲突时返回 'mismatch'。
 */
export function detectSnapshotSourceMismatch(
  content: string | undefined,
  chart: { params?: { date?: string; time?: string }; recordType?: string } | null | undefined,
): 'match' | 'mismatch' | 'unknown' {
  if (!content || !chart?.params?.date || chart.recordType === 'case') return 'unknown';
  const normWhen = (raw: string) => {
    const s = raw.trim().replace('T', ' ').replace(/\//g, '-').replace(/\s+/g, ' ');
    const m = /^(-?)(\d{1,4})-(\d{1,2})-(\d{1,2})(?: (\d{1,2}):(\d{1,2}))?/.exec(s);
    if (!m) return null;
    const pad = (x: string) => x.padStart(2, '0');
    return {
      day: `${m[1]}${m[2].padStart(4, '0')}-${pad(m[3])}-${pad(m[4])}`,
      minute: m[5] !== undefined ? `${pad(m[5])}:${pad(m[6])}` : '',
    };
  };
  const recWhen = normWhen(`${chart.params.date} ${chart.params.time || ''}`);
  if (!recWhen) return 'unknown';
  const head = content.slice(0, 800);
  const dateMatch = /(?:公历生辰|出生时间|公历|日期|时间|起盘时间)\s*[：:]\s*(-?\d{1,4}[-/]\d{1,2}[-/]\d{1,2}(?:[ T]\d{1,2}:\d{1,2})?)/.exec(head);
  if (!dateMatch) return 'unknown';
  const snapWhen = normWhen(dateMatch[1]);
  if (!snapWhen) return 'unknown';
  if (snapWhen.day !== recWhen.day) return 'mismatch';
  if (snapWhen.minute && recWhen.minute && snapWhen.minute !== recWhen.minute) return 'mismatch';
  return 'match';
}
