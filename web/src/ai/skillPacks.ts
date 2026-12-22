import { AI_SKILL_PACKS_EVENT } from '../settings/settingsEvents';
import {SKILL_MAX_TRIGGERS,SKILL_MAX_TEMPLATE,SKILL_MAX_SYSTEM_PROMPT} from './skillLimits';
import { findCommand } from './commands';
import { createAiWorkspaceId } from './aiWorkspaceStore';

const SKILL_PACK_KEY = 'xuanyu.ai.skills.v1';
export type SkillRequirement = 'any' | 'chart' | 'two-charts' | 'timepoint';
export interface SkillArg { name: string; label: string; default: string; type?: 'year' }
export interface SkillDefinition {
  version: number; triggers: string[]; requires: SkillRequirement; techniqueKeys: string[];
  promptTemplate: string; argsSpec: SkillArg[]; outputFormat: string; schoolNote: string; description: string;
}
export interface SkillPack { id: string; name: string; skill: SkillDefinition; history: SkillDefinition[]; systemPrompt?: string }
export interface SkillPackRead { packs: SkillPack[]; valid: boolean }

const text = (value: unknown, limit: number) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const list = (value: unknown, limit: number) => Array.isArray(value)
  ? [...new Set(value.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean))].slice(0, limit) : [];
function normalizeSkill(raw: unknown): SkillDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const triggers = list(input.triggers, SKILL_MAX_TRIGGERS).map(item => item.replace(/^\//, ''));
  const promptTemplate = text(input.promptTemplate, SKILL_MAX_TEMPLATE);
  if (!triggers.length || triggers.some(item => !/^[\p{L}\p{N}_-]{1,32}$/u.test(item)) || !promptTemplate) return null;
  const argsSpec = Array.isArray(input.argsSpec) ? input.argsSpec.slice(0, 6).map((value): SkillArg | null => {
    if (!value || typeof value !== 'object') return null;
    const item = value as Record<string, unknown>, name = text(item.name, 30);
    if (!/^[A-Za-z0-9_\u4e00-\u9fff]+$/.test(name) || ['source', 'other', 'args', '__proto__', 'constructor'].includes(name)) return null;
    return { name, label: text(item.label, 40) || name, default: text(item.default, 200), ...(item.type === 'year' ? { type: 'year' as const } : {}) };
  }) : [];
  if (argsSpec.some(item => !item) || new Set(argsSpec.map(item => item!.name)).size !== argsSpec.length) return null;
  const requires = ['chart', 'two-charts', 'timepoint'].includes(String(input.requires)) ? input.requires as SkillRequirement : 'any';
  return { version: Number.isSafeInteger(input.version) && Number(input.version) > 0 ? Number(input.version) : 1,
    triggers, requires, techniqueKeys: list(input.techniqueKeys, 12), promptTemplate, argsSpec: argsSpec as SkillArg[],
    outputFormat: text(input.outputFormat, 1000), schoolNote: text(input.schoolNote, 1000), description: text(input.description, 200) };
}
function normalizePack(raw: unknown): SkillPack | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>, id = text(item.id, 128), name = text(item.name, 120), skill = normalizeSkill(item.skill);
  if (!/^[A-Za-z0-9_-]+$/.test(id) || !name || !skill) return null;
  const history = Array.isArray(item.history) ? item.history.map(normalizeSkill).filter((entry): entry is SkillDefinition => Boolean(entry)).slice(-5) : [];
  return { id, name, skill, history, systemPrompt: text(item.systemPrompt, SKILL_MAX_SYSTEM_PROMPT) };
}
export function loadSkillPacks(): SkillPackRead {
  try {
    const raw = localStorage.getItem(SKILL_PACK_KEY);
    if (!raw) return { packs: [], valid: true };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw Error('invalid');
    const packs = parsed.map(normalizePack);
    if (packs.some(item => !item) || packs.length > 50 || new Set(packs.map(item => item!.id)).size !== packs.length) throw Error('invalid');
    return { packs: packs as SkillPack[], valid: true };
  } catch { return { packs: [], valid: false }; }
}
export function parseArgSpec(input: string): SkillArg[] {
  if (!input.trim()) return [];
  const result = input.trim().split(/\s+/).map(part => {
    const match = /^([A-Za-z0-9_\u4e00-\u9fff]+)(?::([^=]+))?(?:=(.*))?$/.exec(part);
    if (!match) throw Error('参数格式应为 year:年份=今年 target:目标');
    return { name: match[1], label: match[2] || match[1], default: match[3] || '', ...(match[1] === 'year' ? { type: 'year' as const } : {}) };
  });
  if (result.length > 6) throw Error('最多支持 6 个参数');
  return result;
}
export function validateSkillPack(pack: SkillPack, packs: SkillPack[], validTechniqueKeys: Set<string>): string | null {
  const normalized = normalizePack(pack);
  if (!normalized) return '请填写名称、有效触发词和提示词模板；参数名称不可重复或使用保留名。';
  const raw = pack.skill;
  const args = Array.isArray(raw.argsSpec) ? raw.argsSpec : [];
  const tooLong = (value: unknown, limit: number) => typeof value === 'string' && value.length > limit;
  if (Array.isArray(raw.triggers) && raw.triggers.length > 4) return '最多支持 4 个触发词。';
  if (args.length > 6 || (Array.isArray(raw.techniqueKeys) && raw.techniqueKeys.length > 12)) return '参数最多 6 个，技法最多 12 个。';
  if (tooLong(pack.name, 120) || tooLong(raw.promptTemplate, 6000) || tooLong(pack.systemPrompt, 6000) ||
      tooLong(raw.outputFormat, 1000) || tooLong(raw.schoolNote, 1000) || tooLong(raw.description, 200) ||
      args.some(arg => tooLong(arg.name, 30) || tooLong(arg.label, 40) || tooLong(arg.default, 200))) return '技能内容超过长度限制，请缩短后重试。';
  if (normalized.skill.triggers.some(trigger => findCommand(trigger))) return '触发词与内置命令冲突，请更换。';
  const others = packs.filter(item => item.id !== pack.id);
  if (normalized.skill.triggers.some(trigger => findCommand(trigger, others))) return '触发词已被使用，请更换。';
  if (normalized.skill.techniqueKeys.some(key => !validTechniqueKeys.has(key))) return '技能含本项目不支持的技法，请编辑后再保存或使用。';
  const allowed = new Set(['source', 'other', 'args', ...normalized.skill.argsSpec.map(arg => arg.name)]);
  const template = raw.promptTemplate;
  let offset = 0;
  while (offset < template.length) {
    const open = template.indexOf('{{', offset), strayClose = template.indexOf('}}', offset);
    if (strayClose >= 0 && (open < 0 || strayClose < open)) return '模板变量格式错误，请检查成对的 {{ 和 }}。';
    if (open < 0) break;
    const close = template.indexOf('}}', open + 2);
    if (close < 0) return '模板变量格式错误，请检查成对的 {{ 和 }}。';
    const name = template.slice(open + 2, close).trim();
    if (!/^[A-Za-z0-9_\u4e00-\u9fff]+$/.test(name)) return '模板变量格式错误，请只填写参数名。';
    if (!allowed.has(name)) return `未知模板变量：{{${name}}}`;
    offset = close + 2;
  }
  return null;
}
export function saveSkillPack(pack: SkillPack, validTechniqueKeys: Set<string>): SkillPackRead {
  const current = loadSkillPacks();
  if (!current.valid) throw Error('技能库无法读取，未覆盖原数据。');
  const issue = validateSkillPack(pack, current.packs, validTechniqueKeys); if (issue) throw Error(issue);
  if (!current.packs.some(item => item.id === pack.id) && current.packs.length >= 50) throw Error('最多保存 50 个技能。');
  const next = [normalizePack(pack)!, ...current.packs.filter(item => item.id !== pack.id)];
  localStorage.setItem(SKILL_PACK_KEY, JSON.stringify(next));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AI_SKILL_PACKS_EVENT));
  return { packs: next, valid: true };
}
export function deleteSkillPack(id: string): SkillPackRead {
  const current = loadSkillPacks(); if (!current.valid) throw Error('技能库无法读取，未覆盖原数据。');
  const next = current.packs.filter(item => item.id !== id); localStorage.setItem(SKILL_PACK_KEY, JSON.stringify(next));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AI_SKILL_PACKS_EVENT));
  return { packs: next, valid: true };
}
export function newSkillPack(): SkillPack {
  return { id: createAiWorkspaceId('skill'), name: '', history: [], skill: { version: 1, triggers: [], requires: 'any', techniqueKeys: [], promptTemplate: '', argsSpec: [], outputFormat: '', schoolNote: '', description: '' } };
}
export function skillDirective(pack: SkillPack): string {
  return [pack.systemPrompt && `【技能指令】${pack.systemPrompt}`, pack.skill.schoolNote && `【口径】${pack.skill.schoolNote}`, pack.skill.outputFormat && `【输出格式】${pack.skill.outputFormat}`].filter(Boolean).join('\n');
}
export function renderSkill(pack: SkillPack, argsText: string, source: string, other: string, now = new Date()): string {
  const parts = argsText.trim().split(/\s+/).filter(Boolean);
  const vars: Record<string, string> = Object.create(null);
  vars.source = source; vars.other = other; vars.args = argsText.trim();
  pack.skill.argsSpec.forEach((arg, index) => {
    let value = (index === pack.skill.argsSpec.length - 1 ? parts.slice(index).join(' ') : parts[index]) || arg.default || '';
    if (value === '今年') value = String(now.getFullYear());
    else if (value === '明年') value = String(now.getFullYear() + 1);
    else if (value === '今天') value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (arg.type === 'year' || arg.name === 'year') value = normalizeYear(value, now);
    vars[arg.name] = value;
  });
  return pack.skill.promptTemplate.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, name: string) => Object.hasOwn(vars, name) ? vars[name] : '').trim();
}
function normalizeYear(value: string, now: Date): string {
  const compact = value.replace(/\s+/g, '');
  const relative: Record<string, number> = { 今年: 0, 明年: 1, 后年: 2, 大后年: 3, 去年: -1, 前年: -2, 大前年: -3 };
  if (Object.hasOwn(relative, compact)) return String(now.getFullYear() + relative[compact]);
  const body = compact.replace(/年$/, '');
  if (/^\d{1,4}$/.test(body)) return String(Number(body));
  const digits: Record<string, string> = { '〇':'0', '零':'0', '一':'1', '二':'2', '三':'3', '四':'4', '五':'5', '六':'6', '七':'7', '八':'8', '九':'9' };
  if (body.length === 4 && [...body].every(char => Object.hasOwn(digits, char))) return String(Number([...body].map(char => digits[char]).join('')));
  const bc = /^(?:公元)?前(\d{1,4})$/.exec(body);
  return bc ? `公元前${Number(bc[1])}` : value;
}
export function exportSkillPack(pack: SkillPack): string {
  return JSON.stringify({ format: 'horosa-skill', version: 1, pack: { name: pack.name, skill: pack.skill, defaultTechniqueKeys: pack.skill.techniqueKeys, defaultSystemPrompt: pack.systemPrompt || '', materials: [] } }, null, 2);
}
interface ImportedSkillPackPayload {
  format?: unknown;
  version?: unknown;
  pack?: {
    skill?: unknown;
    name?: string;
    defaultTechniqueKeys?: string[];
    defaultSystemPrompt?: unknown;
  };
}

export function parseSkillImport(contents: string, existing: SkillPack[]): SkillPack {
  if (contents.length > 100000) throw Error('技能文件过大。');
  let data: ImportedSkillPackPayload; try { data = JSON.parse(contents) as ImportedSkillPackPayload; } catch { throw Error('技能文件不是有效 JSON。'); }
  if (data?.format !== 'horosa-skill' || !data.pack || typeof data.pack !== 'object') throw Error('不是可识别的技能包文件。');
  if (data.version !== undefined && data.version !== 1) throw Error('不支持此技能文件版本。');
  const skill = normalizeSkill(data.pack.skill); const name = text(data.pack.name, 120);
  if (!skill || !name) throw Error('技能包缺少名称、触发词或提示词。');
  const previous = existing.find(item => item.name === name);
  if (previous && previous.skill.version >= skill.version) throw Error('同名技能版本不低于导入版本，未覆盖。');
  if (Array.isArray(data.pack.defaultTechniqueKeys) && data.pack.defaultTechniqueKeys.length > 12) throw Error('技能技法超过 12 个。');
  const rawSkill = data.pack.skill as SkillDefinition;
  const rawPack: SkillPack = { id: previous?.id || createAiWorkspaceId('skill'), name: data.pack.name || name,
    skill: { ...rawSkill, techniqueKeys: Array.isArray(data.pack.defaultTechniqueKeys) && data.pack.defaultTechniqueKeys.length ? data.pack.defaultTechniqueKeys : rawSkill.techniqueKeys || [] },
    systemPrompt: typeof data.pack.defaultSystemPrompt === 'string' ? data.pack.defaultSystemPrompt : '',
    history: previous ? [...previous.history, previous.skill].slice(-5) : [] };
  const issue = validateSkillPack(rawPack, existing, new Set(list(rawPack.skill.techniqueKeys, 12)));
  if (issue) throw Error(issue);
  return normalizePack(rawPack)!;
}
