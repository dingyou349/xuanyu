/**
 * 问策输入框 `@` 引用补全与解析（参照星阙参考端 mentions.js 口径）：
 * - 支持命盘 / 事盘 / 资料 / 模版 / 全技法（按术数域分组，支持中文、英文键、拼音首字母）/ `@技法名/` 技法段精确引用；
 * - 不可用于当前案例的技法与分段就地灰显并给出原因（如「先挂载案例」「当前为命盘，仅事盘适用」）；
 * - 发送时将 `@[技法:xxx]` 与 `@[技法段:xxx/段名]` 解析为自动挂载与分段聚焦提示，并还原正文可读性。
 */
import { matchesUserQuery } from '../locale/scriptMode';
import { ORIGINAL_COVERED_BY_CORE, SUPPORTED_TECHNIQUES } from '../aiTechniqueContext';
import {
  ANALYSIS_CASE_TECHNIQUES,
  ANALYSIS_CHART_TECHNIQUES,
  originalTechniqueLabel,
} from './originalTechniqueRegistry';
import {
  TECHNIQUE_CONTENT_SECTIONS,
  extractNamedSection,
  extractSnapshotSections,
  techniqueContentModule,
} from './techniqueContentSettings';
import { mountTechniqueDisplayName } from './mountTechniqueNames';
import type { PairSourceOption } from './pairSources';

export type ComposerMentionKind = 'source' | 'material' | 'template' | 'technique' | 'section';

export interface ComposerMentionCandidate {
  kind: ComposerMentionKind;
  type: 'chart' | 'case' | 'material' | 'template' | 'technique' | 'section';
  id: string;
  name: string;
  label: string;
  group: string;
  groupRank: number;
  key?: string;
  section?: string;
  techniqueLabel?: string;
  aliases?: string;
  available: boolean;
  why: string;
}

export interface MentionSourceContext {
  hasSource?: boolean;
  isCase?: boolean;
  selectedTechniques?: readonly string[];
  sources?: readonly PairSourceOption[];
  materials?: readonly { id: string; name: string }[];
  templates?: readonly { id: string; name: string }[];
  previewLayers?: readonly { key: string; title: string; content?: string }[];
}

const MENTION_TOKEN_RE = /@\[(命盘|事盘|资料|模版|模板|技法|技法段):((?:\\[\s\S]|[^\]\n\\]){1,200})\]/g;

const MENTION_TYPE_LABEL: Record<ComposerMentionCandidate['type'], string> = {
  chart: '命盘',
  case: '事盘',
  material: '资料',
  template: '模版',
  technique: '技法',
  section: '技法段',
};

const TECHNIQUE_PINYIN_ALIASES: Record<string, string> = {
  astrology: 'xp xingpan zhanxing zx',
  natal: 'xp xingpan benming bm',
  astrochart: 'xp xingpan zhanxing zx',
  bazi: 'bz bazi sizhu sz',
  ziwei: 'zw ziwei doushu zwds',
  vedic: 'yz yinzhan yindu ft',
  indiachart: 'yz yinzhan yindu ft',
  guolao: 'qz qizheng siyu gl guolao',
  qimen: 'qm qimen dunjia qmdj',
  liureng: 'lr liureng daliuren dlr',
  taiyi: 'ty taiyi shenshu',
  jinkou: 'jk jinkoujue jkj',
  sixyao: 'ly liuyao bagua',
  horary: 'bg bugua',
  election: 'zr zeri',
  sanshiunited: 'ss sanshi',
  huangji: 'hj huangji jingshi',
  heluo: 'hl heluo lishu',
  yizhangjing: 'yzj yizhangjing',
  germany: 'lh lianghua hbg',
  relocation: 'cz chongzhi',
  dongya: 'dy dongya',
  zhufang: 'zf zhufang',
  tarot: 'tl taluo',
  geomancy: 'dz dizhan',
  xiaoliuren: 'xlr xiaoliuren',
  xiaochengtu: 'xct xiaochengtu',
  feigong: 'fg feigong',
  lingqi: 'lq lingqijing',
  taixuan: 'tx taixuan',
  wuzhao: 'wz wuzhao',
  jingjue: 'jj jingjue',
  shenyishu: 'sys shenyishu',
};

const CHART_TECH_SET = new Set<string>(ANALYSIS_CHART_TECHNIQUES.map(k => ORIGINAL_COVERED_BY_CORE[k] || k));
const CASE_TECH_SET = new Set<string>(ANALYSIS_CASE_TECHNIQUES.map(k => ORIGINAL_COVERED_BY_CORE[k] || k));
const WESTERN_KEYS = new Set(['astrology', 'natal', 'astrochart', 'astrochart_like', 'hellenastro', 'dwadasamsa', 'transformchart', 'zodiacsystems', 'harmonic', 'draconic', 'relocation', 'germany', 'babylon', 'relative', 'horary', 'election', 'tianxing', 'mundane']);
const DIRECTION_KEYS = new Set(ANALYSIS_CHART_TECHNIQUES.slice(ANALYSIS_CHART_TECHNIQUES.indexOf('primarydirect'), ANALYSIS_CHART_TECHNIQUES.indexOf('bazi')));

function techniqueGroupMeta(rawKey: string, coreKey: string): { title: string; order: number } {
  if (WESTERN_KEYS.has(rawKey) || WESTERN_KEYS.has(coreKey)) return { title: '技法 · 西方占星', order: 0 };
  if (DIRECTION_KEYS.has(rawKey) || DIRECTION_KEYS.has(coreKey)) return { title: '技法 · 星运推运', order: 1 };
  if (CASE_TECH_SET.has(coreKey) && !CHART_TECH_SET.has(coreKey)) return { title: '技法 · 占卜术数', order: 3 };
  return { title: '技法 · 中式与印占', order: 2 };
}

function isWordChar(ch: string): boolean {
  return /[A-Za-z0-9._%+-]/.test(ch);
}

export function findComposerMentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const s = `${text || ''}`;
  const c = Math.max(0, Math.min(Number.isFinite(caret) ? caret : s.length, s.length));
  for (let i = c - 1; i >= 0; i--) {
    const ch = s[i];
    if (ch === '@') {
      if (i > 0 && isWordChar(s[i - 1])) return null;
      const query = s.slice(i + 1, c);
      if (query.length > 40 || /[\s\]\[]/.test(query)) return null;
      return { start: i, query };
    }
    if (/[\s\]\[\n]/.test(ch)) return null;
    if (c - i > 40) return null;
  }
  return null;
}

function escapeMentionName(name: string): string {
  return `${name || ''}`.replace(/[\\\]#]/g, '\\$&');
}

function unescapeMentionName(body: string): string {
  return `${body || ''}`.replace(/\\([\s\S])/g, '$1');
}

export function mentionToken(item: Pick<ComposerMentionCandidate, 'type' | 'name'>): string {
  return `@[${MENTION_TYPE_LABEL[item.type]}:${escapeMentionName(item.name)}]`;
}

export function insertComposerMention(
  text: string,
  start: number,
  end: number,
  token: string,
): { text: string; caret: number } {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const suffix = after.startsWith(' ') ? '' : ' ';
  const inserted = `${token}${suffix}`;
  return { text: `${before}${inserted}${after}`, caret: before.length + inserted.length };
}

function techniqueAvailability(coreKey: string, hasSource: boolean, isCase: boolean): { available: boolean; why: string } {
  if (!hasSource) return { available: false, why: '先挂载案例' };
  const inChart = CHART_TECH_SET.has(coreKey) || SUPPORTED_TECHNIQUES.some(t => t.key === coreKey && t.category !== 'divination');
  const inCase = CASE_TECH_SET.has(coreKey);
  if (isCase && !inCase) return { available: false, why: '当前为事盘，仅命盘适用' };
  if (!isCase && !inChart && inCase) return { available: false, why: '当前为命盘，仅事盘适用' };
  return { available: true, why: '' };
}

function sectionsForTechniqueKey(
  coreKey: string,
  previewLayers?: readonly { key: string; title: string; content?: string }[],
): string[] {
  const mod = techniqueContentModule(coreKey);
  const staticTitles = TECHNIQUE_CONTENT_SECTIONS[mod] || [];
  const layer = (previewLayers || []).find(item => item.key === coreKey || item.key === `technique:${coreKey}`);
  const dynamicTitles = extractSnapshotSections(layer?.content);
  const merged = [...staticTitles];
  for (const title of dynamicTitles) {
    if (!merged.includes(title)) merged.push(title);
  }
  return merged;
}

function matchesHead(head: string, item: { label: string; key?: string; aliases?: string }): number {
  const h = head.trim().toLowerCase();
  if (!h) return 0;
  const label = item.label.toLowerCase();
  const key = (item.key || '').toLowerCase();
  if (label === h || key === h) return 0;
  if (matchesUserQuery(label, h, { prefix: true }) || (key && key.startsWith(h))) return 1;
  const aliases = (item.aliases || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (aliases.some(a => a.startsWith(h))) return 1;
  if (matchesUserQuery(label, h) || (key && key.includes(h))) return 2;
  return -1;
}

export function buildComposerMentionCandidates(
  query: string,
  ctx: MentionSourceContext = {},
): { items: ComposerMentionCandidate[]; total: number; hiddenCount: number } {
  const hasSource = Boolean(ctx.hasSource);
  const isCase = Boolean(ctx.isCase);
  const selectedSet = new Set(ctx.selectedTechniques || []);
  const q = query.trim();
  const slashIdx = q.indexOf('/');
  const qHead = slashIdx >= 0 ? q.slice(0, slashIdx).trim() : null;
  const qTail = slashIdx >= 0 ? q.slice(slashIdx + 1).trim() : null;

  const techRecords: { key: string; label: string; aliases: string; group: string; groupRank: number; available: boolean; why: string }[] = [];
  const seenKeys = new Set<string>();
  const orderedKeys = [...ANALYSIS_CHART_TECHNIQUES, ...ANALYSIS_CASE_TECHNIQUES];
  for (const rawKey of orderedKeys) {
    const coreKey = ORIGINAL_COVERED_BY_CORE[rawKey] || rawKey;
    if (seenKeys.has(coreKey)) continue;
    if (!SUPPORTED_TECHNIQUES.some(t => t.key === coreKey)) continue;
    seenKeys.add(coreKey);
    const def = SUPPORTED_TECHNIQUES.find(t => t.key === coreKey);
    const label = originalTechniqueLabel(rawKey) || (def ? mountTechniqueDisplayName(def) : coreKey);
    const groupMeta = techniqueGroupMeta(rawKey, coreKey);
    const avail = techniqueAvailability(coreKey, hasSource, isCase);
    const aliases = [rawKey, coreKey, TECHNIQUE_PINYIN_ALIASES[coreKey] || '', TECHNIQUE_PINYIN_ALIASES[rawKey] || ''].filter(Boolean).join(' ');
    techRecords.push({
      key: coreKey,
      label,
      aliases,
      group: groupMeta.title,
      groupRank: 10 + groupMeta.order,
      available: avail.available,
      why: avail.why,
    });
  }

  // If user typed `@技法名/` -> focus exclusively on section-level candidates!
  if (qHead !== null) {
    const sectionItems: ComposerMentionCandidate[] = [];
    for (const tech of techRecords) {
      const headScore = matchesHead(qHead, tech);
      if (headScore < 0) continue;
      const sections = sectionsForTechniqueKey(tech.key, ctx.previewLayers);
      for (const sec of sections) {
        if (qTail && !matchesUserQuery(sec, qTail)) continue;
        sectionItems.push({
          kind: 'section',
          type: 'section',
          id: `${tech.key}/${sec}`,
          key: tech.key,
          section: sec,
          techniqueLabel: tech.label,
          name: `${tech.label}/${sec}`,
          label: `${tech.label} / ${sec}`,
          group: '技法段',
          groupRank: 90,
          aliases: tech.aliases,
          available: tech.available,
          why: tech.why,
        });
      }
    }
    return { items: sectionItems.slice(0, 80), total: sectionItems.length, hiddenCount: Math.max(0, sectionItems.length - 80) };
  }

  const all: ComposerMentionCandidate[] = [];

  for (const src of ctx.sources || []) {
    const type = src.recordType === 'case' ? 'case' : 'chart';
    all.push({
      kind: 'source',
      type,
      id: src.key,
      name: src.name,
      label: `${src.name}${src.birth ? ` · ${src.birth}` : ''}`,
      group: type === 'case' ? '事盘' : '命盘',
      groupRank: type === 'case' ? 1 : 0,
      available: true,
      why: '',
    });
  }
  for (const mat of ctx.materials || []) {
    if (!mat.name?.trim()) continue;
    all.push({
      kind: 'material',
      type: 'material',
      id: mat.id,
      name: mat.name.trim(),
      label: mat.name.trim(),
      group: '资料',
      groupRank: 2,
      available: true,
      why: '',
    });
  }
  for (const tpl of ctx.templates || []) {
    if (!tpl.name?.trim()) continue;
    all.push({
      kind: 'template',
      type: 'template',
      id: tpl.id,
      name: tpl.name.trim(),
      label: tpl.name.trim(),
      group: '模版',
      groupRank: 3,
      available: true,
      why: '',
    });
  }
  for (const tech of techRecords) {
    all.push({
      kind: 'technique',
      type: 'technique',
      id: tech.key,
      key: tech.key,
      name: tech.label,
      label: tech.label,
      group: tech.group,
      groupRank: tech.groupRank,
      aliases: tech.aliases,
      available: tech.available,
      why: tech.why,
    });
  }
  // Also include sections of currently mounted techniques so empty `@` or keyword search surfaces them
  for (const tech of techRecords) {
    if (!selectedSet.has(tech.key)) continue;
    const sections = sectionsForTechniqueKey(tech.key, ctx.previewLayers);
    for (const sec of sections) {
      all.push({
        kind: 'section',
        type: 'section',
        id: `${tech.key}/${sec}`,
        key: tech.key,
        section: sec,
        techniqueLabel: tech.label,
        name: `${tech.label}/${sec}`,
        label: `${tech.label} / ${sec}`,
        group: '技法段（当前已挂）',
        groupRank: 90,
        aliases: tech.aliases,
        available: tech.available,
        why: tech.why,
      });
    }
  }

  if (!q) {
    const quotas: Record<string, number> = { 命盘: 5, 事盘: 5, 资料: 4, 模版: 3, '技法段（当前已挂）': 8 };
    const counts: Record<string, number> = {};
    const kept: ComposerMentionCandidate[] = [];
    let hidden = 0;
    for (const item of all) {
      const cap = quotas[item.group];
      if (cap !== undefined) {
        counts[item.group] = (counts[item.group] || 0) + 1;
        if (counts[item.group] > cap) { hidden++; continue; }
      }
      kept.push(item);
    }
    return { items: kept, total: all.length, hiddenCount: hidden };
  }

  const matched = all
    .map(item => ({ item, score: matchesHead(q, item) }))
    .filter(entry => entry.score >= 0)
    .sort((a, b) => (a.score - b.score) || (a.item.groupRank - b.item.groupRank))
    .map(entry => entry.item);

  return { items: matched.slice(0, 60), total: matched.length, hiddenCount: Math.max(0, matched.length - 60) };
}

export interface ResolvedPromptMentions {
  cleanedPrompt: string;
  techniqueKeysToMount: string[];
  focusedSections: { key: string; techniqueLabel: string; section: string; excerpt?: string }[];
  warnings: string[];
}

export function resolvePromptMentions(
  prompt: string,
  ctx: {
    hasSource?: boolean;
    isCase?: boolean;
    previewLayers?: readonly { key: string; title: string; content?: string }[];
  } = {},
): ResolvedPromptMentions {
  const techniqueKeysToMount: string[] = [];
  const focusedSections: { key: string; techniqueLabel: string; section: string; excerpt?: string }[] = [];
  const warnings: string[] = [];
  const hasSource = Boolean(ctx.hasSource);
  const isCase = Boolean(ctx.isCase);

  const labelToKey = new Map<string, string>();
  for (const rawKey of [...ANALYSIS_CHART_TECHNIQUES, ...ANALYSIS_CASE_TECHNIQUES]) {
    const coreKey = ORIGINAL_COVERED_BY_CORE[rawKey] || rawKey;
    const label = originalTechniqueLabel(rawKey);
    if (label) labelToKey.set(label, coreKey);
    labelToKey.set(coreKey, coreKey);
  }
  for (const def of SUPPORTED_TECHNIQUES) {
    labelToKey.set(mountTechniqueDisplayName(def), def.key);
    labelToKey.set(def.name, def.key);
    labelToKey.set(def.key, def.key);
  }

  const cleanedPrompt = prompt.replace(MENTION_TOKEN_RE, (_full, kind: string, rawBody: string) => {
    const body = unescapeMentionName(rawBody).trim();
    if (kind === '技法') {
      const key = labelToKey.get(body);
      if (key) {
        const avail = techniqueAvailability(key, hasSource, isCase);
        if (!avail.available) warnings.push(`@${body} 未生效（${avail.why}）`);
        else if (!techniqueKeysToMount.includes(key)) techniqueKeysToMount.push(key);
      }
      return body;
    }
    if (kind === '技法段') {
      const slash = body.lastIndexOf('/');
      if (slash > 0) {
        const techName = body.slice(0, slash).trim();
        const section = body.slice(slash + 1).trim();
        const key = labelToKey.get(techName);
        if (key && section) {
          const avail = techniqueAvailability(key, hasSource, isCase);
          if (!avail.available) {
            warnings.push(`@${techName}/${section} 未生效（${avail.why}）`);
          } else {
            if (!techniqueKeysToMount.includes(key)) techniqueKeysToMount.push(key);
            const layer = (ctx.previewLayers || []).find(l => l.key === key || l.key === `technique:${key}`);
            const excerpt = layer?.content ? extractNamedSection(layer.content, section) || undefined : undefined;
            focusedSections.push({ key, techniqueLabel: techName, section, excerpt });
          }
        }
      }
      return body;
    }
    return body;
  });

  return { cleanedPrompt, techniqueKeysToMount, focusedSections, warnings };
}
