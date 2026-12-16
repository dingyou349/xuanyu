/**
 * 七政四余 Moira「政余喜格 / 忌格」规则文本解析与展开。
 */

import { MOIRA_STYLE_RULE_TEXT } from './qizhengMoiraStyleData';
import { type MoiraStyleRule, stripWrappedBraces } from './qizhengMoiraTypes';

interface NameReplacement {
  name: string;
  value: string;
}

function expandNames(expr: string): NameReplacement[] {
  const res: NameReplacement[] = [];
  const start = expr.indexOf('{');
  const end = start >= 0 ? expr.indexOf('}', start) : -1;
  if (start < 0 || end < 0) {
    res.push({ name: expr.trim(), value: expr.trim() });
    return res;
  }
  const prefix = expr.slice(0, start);
  const suffix = expr.slice(end + 1);
  const body = expr.slice(start + 1, end);
  for (const token of body.split(',')) {
    const one = token.trim();
    if (!one) continue;
    const eq = one.indexOf('=');
    const name = eq >= 0 ? one.slice(0, eq).trim() : one;
    const value = eq >= 0 ? one.slice(eq + 1).trim() : one;
    res.push({ name: `${prefix}${name}${suffix}`.trim(), value });
  }
  return res;
}

function rankString(cond: string): string {
  let raw = cond.trim();
  let prefix = '';
  if (raw.startsWith('^')) {
    prefix = '^';
    raw = raw.slice(1);
  }
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    if (end >= 0) return prefix + raw.slice(0, end + 1);
  }
  return prefix;
}

function parseStaticInt(val: string, defVal: number): number {
  const n = Number.parseInt(`${val ?? ''}`.trim(), 10);
  return Number.isFinite(n) ? n : defVal;
}

function moiraLevel(rank: string): number {
  const body = rank.replace('^', '');
  if (body.startsWith('[') && body.endsWith(']')) {
    const parts = body.slice(1, -1).split('.');
    return parseStaticInt(parts[0] ?? '', 0);
  }
  return 0;
}

function moiraRank(rank: string): number {
  const body = rank.replace('^', '');
  if (body.startsWith('[') && body.endsWith(']')) {
    const parts = body.slice(1, -1).split('.');
    const major = parseStaticInt(parts[1] ?? '', 0);
    const minor = parseStaticInt(parts[2] ?? '', 0);
    return major * 256 + minor;
  }
  // 原版默认 65536（无评级规则置顶）
  return 65536;
}

function scoreString(level: number, rank: number): string {
  return `${level}.${Math.trunc(rank / 256)}.${rank % 256}`;
}

function extractRejects(expr: string): string[] {
  const res: string[] = [];
  const parts = expr.split('~');
  for (let i = 1; i < parts.length; i += 1) {
    const val = stripWrappedBraces(parts[i].trim());
    if (val) res.push(val);
  }
  return res;
}

function expandStyleRule(nameExpr: string, cond: string, note: string): MoiraStyleRule[] {
  const rules: MoiraStyleRule[] = [];
  const plus = nameExpr.startsWith('+');
  const level: 'good' | 'bad' = plus ? 'good' : 'bad';
  const never = nameExpr.length > 1 && nameExpr.charAt(1) === '&';
  const keyExpr = nameExpr.slice(never ? 2 : 1).trim();
  const rank = rankString(cond);
  const levelNum = moiraLevel(rank);
  const rankNum = moiraRank(rank);
  let expr = cond.slice(rank.length).trim();
  const rejects = extractRejects(expr);
  const rejectIdx = expr.indexOf('~');
  if (rejectIdx >= 0) expr = expr.slice(0, rejectIdx).trim();
  for (const item of expandNames(keyExpr)) {
    const body = expr.replaceAll('{}', `{${item.value}}`).trim();
    rules.push({
      name: item.name,
      outputName: item.name,
      level,
      score: scoreString(levelNum, rankNum),
      expr: body,
      moiraLevel: levelNum,
      moiraRank: rankNum,
      never,
      display: !never,
      rejects,
      note: note || '',
    });
  }
  return rules;
}

function addStyleAliases(aliases: Map<string, string>, nameExpr: string, cond: string) {
  for (const item of expandNames(nameExpr)) {
    const source = cond
      .replaceAll('{}', item.value)
      .replaceAll('{', '')
      .replaceAll('}', '')
      .trim();
    if (source) aliases.set(source, item.name);
  }
}

function loadStyleRules(): MoiraStyleRule[] {
  const aliases = new Map<string, string>();
  const rawRules: MoiraStyleRule[] = [];
  let section: '' | 'good' | 'bad' = '';
  for (const line of MOIRA_STYLE_RULE_TEXT.split('\n')) {
    const hash = line.indexOf('#');
    const note = hash >= 0 ? line.slice(hash + 1).trim() : '';
    const trimmed = (hash >= 0 ? line.slice(0, hash) : line).trim();
    if (line.includes('# 政余喜格')) {
      section = 'good';
      continue;
    }
    if (line.includes('# 政余忌格')) {
      section = 'bad';
      continue;
    }
    if (line.includes('# 神煞注释')) {
      section = '';
      continue;
    }
    if (!section || !trimmed) continue;
    const colon = trimmed.indexOf(':');
    if (colon < 0) continue;
    const name = trimmed.slice(0, colon).trim();
    const cond = trimmed.slice(colon + 1).trim();
    if (name.startsWith('=')) {
      addStyleAliases(aliases, name.slice(1), cond);
    } else if (name.startsWith('+') || name.startsWith('-')) {
      rawRules.push(...expandStyleRule(name, cond, note));
    }
  }
  return rawRules.map((rule) => {
    const outputName = aliases.get(rule.name) ?? rule.name;
    return {
      ...rule,
      outputName,
      display: !rule.never || aliases.has(rule.name),
    };
  });
}

export const STYLE_RULES = loadStyleRules();
export const DISPLAY_RULE_COUNT = STYLE_RULES.filter((rule) => rule.display).length;
