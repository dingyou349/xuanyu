/** A source prefix and independently calculated technique layers. */
export interface MountBudgetSource {
  prefix: string;
  layers: { key: string; title: string; content: string }[];
}

export interface MountBudgetResult {
  text: string;
  budgetChars: number;
  rawChars: number;
  clipped: string[];
  omitted: string[];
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
  ['mistral', 131_072], ['grok', 262_144],
];

export function mountBudgetForModel(model?: string): number {
  const name = (model || '').trim().toLowerCase();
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
  if (rawChars <= budget) return { text: textFor(all), budgetChars: budget, rawChars, clipped: [], omitted: [] };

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
    return { text: [compactNotice, keptPrefix, keptFacts].filter(Boolean).join('\n\n'), budgetChars: budget, rawChars, clipped, omitted: dropped.map(layer => layer.title) };
  }
  const overhead = [prefix, ...active.map(layer => `【${layer.title}】\n`), notice, facts].filter(Boolean).join('\n\n').length;
  let left = Math.max(0, budget - overhead);
  const result = new Map<(typeof all)[number], string>();
  const clipped: string[] = [];
  const sorted = [...active].sort((a, b) => a.content.length - b.content.length);
  sorted.forEach((layer, index) => {
    const share = Math.floor(left / (sorted.length - index));
    const take = Math.min(layer.content.length, Math.max(share, Math.min(600, layer.content.length)), left);
    const content = clipContent(layer.content, take);
    result.set(layer, content);
    if (content !== layer.content) clipped.push(layer.title);
    left -= content.length;
  });
  let text = [prefix, ...active.map(layer => `【${layer.title}】\n${result.get(layer) || ''}`), notice, facts].filter(Boolean).join('\n\n');
  // A single enormous mandatory prefix or fact block can itself exceed the
  // available budget. Keep the explicit marker rather than silently slicing.
  if (text.length > budget) text = clipContent(text, budget);
  return { text, budgetChars: budget, rawChars, clipped, omitted: dropped.map(layer => layer.title) };
}
