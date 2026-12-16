/**
 * 七政四余 Moira DSL 三值求值引擎（true / false / null=缺字段）。
 */

import { MOIRA_KNOWN_GODS } from './qizhengMoiraStyleData';
import {
  cleanOuter,
  type EvalState,
  HELPERS,
  indexTop,
  isDay,
  matchBrace,
  MOIRA_HOUSE_NAMES,
  nearSignBoundary,
  nearSuBoundary,
  type NormalizedPlanet,
  OVERCOMING,
  type PatternContext,
  type PillarInfo,
  PLANET_IDS_BY_CN,
  PLANET_ORDER,
  type Resolved,
  seasonOf,
  signRulerCn,
  signZi,
  splitTop,
  stripWrappedBraces,
  suRuler,
  type TermValue,
  type Tri,
  wrap,
  ziToSign,
} from './qizhengMoiraTypes';

const ok = <T>(value: T): Resolved<T> => ({ ok: true, value });
const unknown = <T = never>(reason: string): Resolved<T> => ({ ok: false, reason });

function markUnknown(state: EvalState, reason: string): null {
  state.missing.add(reason);
  return null;
}

export function resolveSign(ctx: PatternContext, _state: EvalState, rawName: string): Resolved<number | null> {
  const name = stripWrappedBraces(`${rawName ?? ''}`);
  if (!name) return ok(null);
  if (name === '命' || name === '命宫') {
    if (ctx.lifeSignIndex === null) return unknown('缺命宫/上升（无法定位命宫）');
    return ok(ctx.lifeSignIndex);
  }
  if (name === '身') {
    if (ctx.selfSignIndex === null) return unknown('缺身宫/太阴黄经（无法定位身宫）');
    return ok(ctx.selfSignIndex);
  }
  if (ctx.houseSigns.has(name)) return ok(ctx.houseSigns.get(name) ?? null);
  if (PLANET_IDS_BY_CN[name]) {
    const id = PLANET_IDS_BY_CN[name];
    const planet = ctx.planets.get(id);
    if (!planet) return unknown(`缺星曜${name}（本盘未返回）`);
    if (planet.signIndex === null) return unknown(`缺${name}黄经/宫位`);
    return ok(planet.signIndex);
  }
  if (
    (MOIRA_HOUSE_NAMES as readonly string[]).includes(name)
    || ['官', '福', '财', '田', '妻', '嗣', '奴', '疾', '迁', '相'].includes(name)
  ) {
    return unknown('缺命宫/上升（无法定位十二宫）');
  }
  if (ctx.godSigns.has(name)) return ok(ctx.godSigns.get(name) ?? null);
  if (MOIRA_KNOWN_GODS.has(name)) {
    if (!ctx.hasGodData) return unknown('缺神煞数据（本盘未提供 shensha.branchMap/guolaoGods）');
    return ok(null);
  }
  const zi = ziToSign(name);
  if (zi >= 0) return ok(zi);
  return ok(null);
}

function objectByCn(ctx: PatternContext, name: string): Resolved<NormalizedPlanet | null> {
  const id = PLANET_IDS_BY_CN[stripWrappedBraces(name)];
  if (!id) return ok(null);
  const planet = ctx.planets.get(id);
  if (!planet) return unknown(`缺星曜${stripWrappedBraces(name)}（本盘未返回）`);
  return ok(planet);
}

function suValue(ctx: PatternContext, _state: EvalState, name: string, suffix: string): Resolved<string> {
  const clean = stripWrappedBraces(name);
  if (clean === '命' || clean === '命宫') {
    if (!ctx.lifeMansion) return unknown('缺命度宿度（无法求命宿）');
    return ok(suffix.startsWith('[1]') ? suRuler(ctx.lifeMansion) : ctx.lifeMansion);
  }
  if (clean === '身') {
    if (!ctx.selfMansion) return unknown('缺身度宿度（无法求身宿）');
    return ok(suffix.startsWith('[1]') ? suRuler(ctx.selfMansion) : ctx.selfMansion);
  }
  const resolved = objectByCn(ctx, clean);
  if (!resolved.ok) return unknown(resolved.reason);
  const planet = resolved.value;
  if (!planet) return ok('');
  if (!planet.su28) return unknown(`缺${clean}宿度（本盘未返回 mansionName）`);
  return ok(suffix.startsWith('[1]') ? suRuler(planet.su28) : planet.su28);
}

function atLikeTerm(ctx: PatternContext, state: EvalState, raw: string): Resolved<TermValue> {
  const op = raw.charAt(0);
  const body = raw.slice(1).trim();
  let name = '';
  let suffix = '';
  if (body.startsWith('{')) {
    const end = matchBrace(body, 0);
    if (end < 0) return ok('');
    const innerText = body.slice(1, end).trim();
    if (innerText.startsWith('@') || innerText.startsWith('%') || innerText.startsWith('${')) {
      const inner = term(ctx, state, innerText);
      if (!inner.ok) return inner;
      name = `${inner.value}`;
    } else {
      name = innerText;
    }
    suffix = body.slice(end + 1).trim();
  } else {
    let cut = 0;
    while (cut < body.length) {
      const ch = body[cut];
      if (ch === '[' || ch === '+' || ch === '-' || /\s/.test(ch)) break;
      cut += 1;
    }
    name = body.slice(0, cut);
    suffix = body.slice(cut).trim();
  }

  let value: TermValue;
  if (op === '%') {
    const su = suValue(ctx, state, name, suffix);
    if (!su.ok) return unknown(su.reason);
    value = su.value;
    suffix = suffix.startsWith('[') ? suffix.slice(suffix.indexOf(']') + 1).trim() : suffix;
  } else {
    const sign = resolveSign(ctx, state, name);
    if (!sign.ok) return unknown(sign.reason);
    value = sign.value === null ? name : sign.value;
  }

  while (suffix.startsWith('[')) {
    const end = suffix.indexOf(']');
    if (end < 0) break;
    const idx = suffix.slice(1, end);
    if (idx === '0' && typeof value === 'number') value = signZi(value);
    else if (idx === '1' && typeof value === 'number') value = signRulerCn(value);
    suffix = suffix.slice(end + 1).trim();
  }
  if (typeof value === 'number' && (suffix.startsWith('+') || suffix.startsWith('-'))) {
    const offset = Number.parseInt(suffix, 10);
    value = wrap(value + (Number.isFinite(offset) ? offset : 0), 12);
  }
  return ok(value);
}

function pillarTerm(ctx: PatternContext, key: keyof PillarInfo, suffix: string): Resolved<string> {
  if (!ctx.pillars) return unknown(`缺四柱（${key}）`);
  const value = ctx.pillars[key] ?? '';
  if (!value) return unknown(`缺四柱（${key}）`);
  if (suffix.startsWith('[1]')) return ok(value.charAt(1) || value);
  if (suffix.startsWith('[0]')) return ok(value.charAt(0) || value);
  return ok(value);
}

function term(ctx: PatternContext, state: EvalState, raw: string): Resolved<TermValue> {
  const s = cleanOuter(`${raw ?? ''}`.trim());

  const pillar = /^\$\{(年柱|月柱|日柱|时柱)\}([\s\S]*)$/.exec(s);
  if (pillar) {
    const keyMap: Record<string, keyof PillarInfo> = { 年柱: 'year', 月柱: 'month', 日柱: 'day', 时柱: 'hour' };
    return pillarTerm(ctx, keyMap[pillar[1]], pillar[2].trim());
  }

  if (s.startsWith('${克') && s.endsWith('}')) {
    const inner = stripWrappedBraces(s.slice(3, -1));
    const resolved = term(ctx, state, inner);
    if (!resolved.ok) return resolved;
    return ok(OVERCOMING[`${resolved.value}`] ?? '');
  }
  if (s.startsWith('${生') && s.endsWith('}')) {
    const inner = stripWrappedBraces(s.slice(3, -1));
    const resolved = term(ctx, state, inner);
    if (!resolved.ok) return resolved;
    return ok(HELPERS[`${resolved.value}`] ?? '');
  }
  if (s.startsWith('@') || s.startsWith('%')) return atLikeTerm(ctx, state, s);

  if (s.startsWith('{') && s.endsWith('}') && matchBrace(s, 0) === s.length - 1) {
    const inner = s.slice(1, -1).trim();
    if (inner.startsWith('@') || inner.startsWith('%') || inner.startsWith('${')) return term(ctx, state, inner);
    return ok(inner);
  }
  return ok(s);
}

function sameValues(a: TermValue | null | undefined, b: TermValue | null | undefined): boolean {
  if (a === null || a === undefined || b === null || b === undefined) return false;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  return `${a}` === `${b}`;
}

function compareResolved(left: Resolved<TermValue>, right: Resolved<TermValue>): Tri {
  if (!left.ok || !right.ok) return null;
  return sameValues(left.value, right.value);
}

function lostRulership(ctx: PatternContext, state: EvalState, subject: string): Tri {
  const clean = stripWrappedBraces(subject);
  let ruler: string | null = null;
  if (clean === '官') {
    const sign = ctx.houseSigns.get('官禄');
    if (sign === undefined) return markUnknown(state, '缺命宫/上升（无法求官禄宫主）');
    ruler = signRulerCn(sign);
  } else if (clean === '福') {
    const sign = ctx.houseSigns.get('福德');
    if (sign === undefined) return markUnknown(state, '缺命宫/上升（无法求福德宫主）');
    ruler = signRulerCn(sign);
  } else if (clean.length === 1) {
    ruler = clean;
  }
  if (!ruler) return false;
  const rulerSign = resolveSign(ctx, state, ruler);
  if (!rulerSign.ok) return null;
  if (rulerSign.value === null) return false;
  return sameValues(signRulerCn(rulerSign.value), OVERCOMING[ruler]);
}

function inRulership(ctx: PatternContext, state: EvalState, subject: string): Tri {
  const clean = stripWrappedBraces(subject);
  const sign = resolveSign(ctx, state, clean);
  if (!sign.ok) return null;
  if (sign.value === null) return false;
  return sameValues(signRulerCn(sign.value), clean);
}

function inDomicileBySu(ctx: PatternContext, state: EvalState, subject: string): Tri {
  const clean = stripWrappedBraces(subject);
  const obj = objectByCn(ctx, clean);
  if (!obj.ok) return null;
  if (!obj.value) return false;
  if (!obj.value.su28) return markUnknown(state, `缺${clean}宿度（本盘未返回 mansionName）`);
  return sameValues(suRuler(obj.value.su28), clean);
}

function lostDomicileBySu(ctx: PatternContext, state: EvalState, subject: string): Tri {
  const clean = stripWrappedBraces(subject);
  const obj = objectByCn(ctx, clean);
  if (!obj.ok) return null;
  if (!obj.value) return false;
  if (!obj.value.su28) return markUnknown(state, `缺${clean}宿度（本盘未返回 mansionName）`);
  return sameValues(suRuler(obj.value.su28), OVERCOMING[clean]);
}

function lonelyStar(ctx: PatternContext, state: EvalState, starCn: string): Tri {
  const sign = resolveSign(ctx, state, starCn);
  if (!sign.ok) return null;
  if (sign.value === null) return false;
  let count = 0;
  for (const id of PLANET_ORDER) {
    const planet = ctx.planets.get(id);
    if (!planet || planet.signIndex === null) continue;
    if (planet.signIndex === sign.value) count += 1;
  }
  return count === 1;
}

function directionPredicate(ctx: PatternContext, state: EvalState, name: string): Tri {
  const star = name.charAt(0);
  const dir = name.charAt(name.length - 1);
  const sign = resolveSign(ctx, state, star);
  if (!sign.ok) return null;
  if (sign.value === null) return false;
  const zi = signZi(sign.value);
  if (dir === '东') return '寅卯辰'.includes(zi);
  if (dir === '南') return '巳午未'.includes(zi);
  if (dir === '西') return '申酉戌'.includes(zi);
  if (dir === '北') return '亥子丑'.includes(zi);
  return false;
}

function predicate(ctx: PatternContext, state: EvalState, rawName: string): Tri {
  const name = `${rawName ?? ''}`.trim();
  if (state.validRules.has(name)) return true;

  if (name === '昼') return isDay(ctx);
  if (name === '夜') {
    const day = isDay(ctx);
    return day === null ? null : !day;
  }
  if (name === '冬' || name === '春' || name === '夏' || name === '秋') {
    const season = seasonOf(ctx);
    return season === null ? markUnknown(state, '缺出生日期（无法判断季节）') : season === name;
  }
  if (name === '晦朔' || name === '弦望') {
    return markUnknown(state, '缺月相数据（晦朔/弦望需要农历日或月相字段）');
  }
  if (name.startsWith('__sp')) {
    return markUnknown(state, `原版 special 规则 ${name} 未公开算法`);
  }

  if (name.endsWith('会') || name.endsWith('遇')) {
    const core = name.slice(0, -1);
    if (core.length >= 2) {
      const a = resolveSign(ctx, state, core.slice(0, 1));
      const b = resolveSign(ctx, state, core.slice(1, 2));
      if (!a.ok || !b.ok) return null;
      return sameValues(a.value, b.value);
    }
  }

  if (name.startsWith('孤') && name.length >= 2) return lonelyStar(ctx, state, name.slice(1, 2));
  if (name.endsWith('东') || name.endsWith('南') || name.endsWith('西') || name.endsWith('北')) {
    return directionPredicate(ctx, state, name);
  }
  if (name.endsWith('失垣')) return lostRulership(ctx, state, name.slice(0, -2));
  if (name.endsWith('失躔')) return lostDomicileBySu(ctx, state, name.slice(0, -2));
  if (name.endsWith('垣')) return inRulership(ctx, state, name.slice(0, -1));
  if (name.endsWith('殿')) return inDomicileBySu(ctx, state, name.slice(0, -1));
  if (name.endsWith('生')) {
    const star = stripWrappedBraces(name.slice(0, -1));
    const sign = resolveSign(ctx, state, star);
    if (!sign.ok) return null;
    if (sign.value === null) return false;
    return sameValues(signRulerCn(sign.value), HELPERS[star]);
  }

  if (name === '命宫歧') {
    const near = nearSignBoundary(ctx.lifeLon);
    return near === null ? markUnknown(state, '缺命度黄经（无法判断宫歧）') : near;
  }
  if (name === '命宿歧') {
    const near = nearSuBoundary(ctx.lifeLon, ctx.fixedStarSu28);
    return near === null ? markUnknown(state, '缺宿界表（fixedStarSu28）或命度黄经') : near;
  }
  if (name === '命坐两歧') {
    const a = predicate(ctx, state, '命宫歧');
    const b = predicate(ctx, state, '命宿歧');
    if (a === true || b === true) return true;
    return a === null || b === null ? null : false;
  }
  if (name === '身宫歧') {
    const near = nearSignBoundary(ctx.selfLon);
    return near === null ? markUnknown(state, '缺身度黄经（无法判断宫歧）') : near;
  }
  if (name === '身宿歧') {
    const near = nearSuBoundary(ctx.selfLon, ctx.fixedStarSu28);
    return near === null ? markUnknown(state, '缺宿界表（fixedStarSu28）或身度黄经') : near;
  }
  if (name === '身坐两歧') {
    const a = predicate(ctx, state, '身宫歧');
    const b = predicate(ctx, state, '身宿歧');
    if (a === true || b === true) return true;
    return a === null || b === null ? null : false;
  }

  if (MOIRA_KNOWN_GODS.has(name)) {
    if (!ctx.hasGodData) return markUnknown(state, '缺神煞数据（本盘未提供 shensha.branchMap/guolaoGods）');
    return false;
  }
  return false;
}

export function evalExpr(ctx: PatternContext, state: EvalState, rawExpr: string): Tri {
  const expr = cleanOuter(`${rawExpr ?? ''}`.trim());

  const ors = splitTop(expr, '|');
  if (ors.length > 1) {
    let sawUnknown = false;
    for (const item of ors) {
      const value = evalExpr(ctx, state, item);
      if (value === true) return true;
      if (value === null) sawUnknown = true;
    }
    return sawUnknown ? null : false;
  }

  const ands = splitTop(expr, '&');
  if (ands.length > 1) {
    let sawUnknown = false;
    for (const item of ands) {
      const value = evalExpr(ctx, state, item);
      if (value === false) return false;
      if (value === null) sawUnknown = true;
    }
    return sawUnknown ? null : true;
  }

  if (expr.startsWith('!')) {
    const value = evalExpr(ctx, state, expr.slice(1));
    return value === null ? null : !value;
  }

  if (expr.startsWith('?')) {
    let raw = expr.slice(1).trim();
    if (raw.startsWith('{') && raw.endsWith('}')) raw = raw.slice(1, -1).trim();
    return predicate(ctx, state, raw);
  }

  const eq = indexTop(expr, '=');
  if (eq >= 0) {
    const left = term(ctx, state, expr.slice(0, eq));
    const right = term(ctx, state, expr.slice(eq + 1));
    if (!left.ok) state.missing.add(left.reason);
    if (!right.ok) state.missing.add(right.reason);
    return compareResolved(left, right);
  }

  return predicate(ctx, state, expr);
}
