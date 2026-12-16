/**
 * 七政四余 Moira「政余喜格 / 忌格」自动判定 —— 原版 Java 规则层移植。
 *
 * 真值来源（只读参考）：
 *   astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/
 *     QizhengMoiraRuleService.java
 *   astrostudysrv/astrostudycn/src/main/resources/moira/moira_s.prop
 *       - 「# 政余喜格 / # 政余忌格」原文（逐字抽取到 qizhengMoiraStyleData.ts）
 *
 * 纪律（严禁造假）：
 *   - 命中只能由当前盘真实字段求值得到；
 *   - 规则依赖的字段缺失时，结果记为 skipped 并写明缺什么，**不得**当成命中或未命中；
 *   - 规则库只是规则库，绝不把清单当命中。
 */

import { buildContext } from './qizhengMoiraContext';
import { evalExpr, resolveSign } from './qizhengMoiraDsl';
import { DISPLAY_RULE_COUNT, STYLE_RULES } from './qizhengMoiraRuleLoader';
import {
  type EvalState,
  type GodRow,
  MOIRA_HOUSE_NAMES,
  type PatternContext,
  PLANET_IDS_BY_CN,
  PLANET_NAMES,
  PLANET_ORDER,
  planetName,
  type QizhengMoiraPatternInput,
  type QizhengPatternHit,
  type QizhengPatternLevel,
  type QizhengPatternResult,
  type QizhengPatternSkip,
  type QizhengPatternStarFact,
  signArea,
  signLabel,
  signRulerCn,
  signZi,
  wrap,
} from './qizhengMoiraTypes';

export {
  filterQizhengPatternDisplay,
  type QizhengMoiraPatternInput,
  type QizhengPatternAvailability,
  type QizhengPatternHit,
  type QizhengPatternLevel,
  type QizhengPatternResult,
  type QizhengPatternSkip,
  type QizhengPatternSource,
  type QizhengPatternStarFact,
} from './qizhengMoiraTypes';

function collectStarsFromExpr(expr: string): string[] {
  const out: string[] = [];
  for (const ch of expr) {
    if (PLANET_ORDER.some((id) => PLANET_NAMES[id] === ch) && !out.includes(ch)) out.push(ch);
  }
  return out;
}

/**
 * 补充「宫主星」类规则的命中星曜：
 * `@{@{官禄}[1]}` / `%{@{夫妻}[1]}` 表达的是「某宫宫主」，把它求成真实星曜，
 * 使 福星居垣 / 官星守命 / 身命升殿 等规则也能给出命中星曜。
 */
function collectRuleStars(ctx: PatternContext, expr: string, base: string[]): string[] {
  const out = [...base];
  const push = (cn: string) => {
    if (cn && !out.includes(cn)) out.push(cn);
  };
  const re = /[@%]\{@\{([^}]+)\}\[1\]\}/g;
  let match: RegExpExecArray | null;
  const scratch: EvalState = { validRules: new Set(), missing: new Set() };
  while ((match = re.exec(expr))) {
    const subject = match[1].trim();
    const sign = resolveSign(ctx, scratch, subject);
    if (sign.ok && sign.value !== null) push(signRulerCn(sign.value));
  }
  return out;
}

function starFacts(ctx: PatternContext, stars: string[]): QizhengPatternStarFact[] {
  const facts: QizhengPatternStarFact[] = [];
  for (const cn of stars) {
    const id = PLANET_IDS_BY_CN[cn];
    const planet = id ? ctx.planets.get(id) : null;
    if (!planet || planet.signIndex === null) continue;
    const houseIndex = ctx.lifeSignIndex === null
      ? 0
      : wrap(planet.signIndex - ctx.lifeSignIndex, 12) + 1;
    facts.push({
      name: cn,
      signIndex: planet.signIndex,
      signName: signLabel(planet.signIndex),
      zi: signZi(planet.signIndex),
      area: signArea(planet.signIndex),
      mansion: planet.su28 || '',
      house: houseIndex > 0 ? MOIRA_HOUSE_NAMES[houseIndex - 1] : '',
      houseIndex,
    });
  }
  return facts;
}

function describeFacts(facts: QizhengPatternStarFact[]): string {
  if (!facts.length) return '';
  return facts
    .map((f) => `${f.name}落${f.zi}宫${f.house ? `（${f.house}）` : ''}${f.mansion ? ` ${f.mansion}宿` : ''}`)
    .join('、');
}

// ── 原版 buildPatternHints（近似提示） ──
interface HintResult {
  hits: QizhengPatternHit[];
  skipped: QizhengPatternSkip[];
}

function buildPatternHints(ctx: PatternContext, godHits: GodRow[], hasGodData: boolean): HintResult {
  const hits: QizhengPatternHit[] = [];
  const skipped: QizhengPatternSkip[] = [];
  if (ctx.lifeSignIndex === null) {
    skipped.push({
      id: 'hint:house',
      name: '原版近似格局提示（日月夹命/拱命、四余独步、政余聚宫、星曜同宫、命临吉曜）',
      level: 'neutral',
      source: 'moira-hint',
      reasons: ['缺命宫/上升（无法计算莫氏宫位）'],
    });
    return { hits, skipped };
  }

  const pHouse = new Map<string, number>();
  const byHouse = new Map<number, string[]>();
  for (const [id, planet] of ctx.planets) {
    if (planet.signIndex === null) continue;
    const house = wrap(planet.signIndex - ctx.lifeSignIndex, 12) + 1;
    pHouse.set(id, house);
    const list = byHouse.get(house) ?? [];
    list.push(planet.cn);
    byHouse.set(house, list);
  }

  const add = (id: string, name: string, level: QizhengPatternLevel, detail: string, stars: string[]) => {
    const facts = starFacts(ctx, stars);
    hits.push({
      id,
      name,
      level,
      source: 'moira-hint',
      detail: facts.length ? `${detail}命中：${describeFacts(facts)}。` : detail,
      stars,
      starFacts: facts,
    });
  };

  // addSunMoonPattern
  const sun = pHouse.get('Sun');
  const moon = pHouse.get('Moon');
  if (sun !== undefined && moon !== undefined) {
    if ((sun === 2 && moon === 12) || (sun === 12 && moon === 2)) {
      add('hint:日月夹命', '日月夹命', 'good', '日月分居命宫前后，按经典近似规则作提示。', ['日', '月']);
    }
    if ((sun === 5 && moon === 9) || (sun === 9 && moon === 5)) {
      add('hint:日月拱命', '日月拱命', 'good', '日月在三方拱照命宫，按经典近似规则作提示。', ['日', '月']);
    }
  } else {
    skipped.push({
      id: 'hint:日月夹拱',
      name: '日月夹命 / 日月拱命',
      level: 'good',
      source: 'moira-hint',
      reasons: ['缺太阳或太阴黄经/宫位'],
    });
  }

  // addFourRemaindersPattern
  const siyuHouses: number[] = [];
  const siyuStars: string[] = [];
  for (const id of ['North Node', 'South Node', 'Purple Clouds', 'Dark Moon']) {
    const house = pHouse.get(id);
    if (house !== undefined) {
      siyuHouses.push(house);
      siyuStars.push(planetName(id));
    }
  }
  if (siyuHouses.length < 4) {
    skipped.push({
      id: 'hint:四余独步',
      name: '四余独步',
      level: 'good',
      source: 'moira-hint',
      reasons: ['缺四余星曜（罗/计/炁/孛）黄经或宫位'],
    });
  } else if (new Set(siyuHouses).size === 4) {
    add('hint:四余独步', '四余独步', 'good', '炁、孛、罗、计分居四宫，按经典近似规则作提示。', siyuStars);
  }

  // addClusterPatterns
  for (const [house, names] of byHouse) {
    if (names.length >= 3) {
      add(
        `hint:政余聚宫:${house}`,
        '政余聚宫',
        'neutral',
        `${MOIRA_HOUSE_NAMES[house - 1] ?? `第${house}宫`}见${names.join('、')}，宜细看同宫生克与神煞。`,
        names,
      );
    }
  }

  // addPairPattern
  const pairs: Array<[string, string, string, string]> = [
    ['Mercury', 'Venus', '金水相涵', '金水同宫，按经典近似规则作提示。'],
    ['Mars', 'Saturn', '火土高强', '火土同宫，按经典近似规则作提示。'],
    ['Jupiter', 'Purple Clouds', '木炁连枝', '木炁同宫，按经典近似规则作提示。'],
  ];
  for (const [a, b, name, detail] of pairs) {
    const ha = pHouse.get(a);
    const hb = pHouse.get(b);
    if (ha === undefined || hb === undefined) {
      skipped.push({
        id: `hint:${name}`,
        name,
        level: 'good',
        source: 'moira-hint',
        reasons: [`缺${planetName(a)}或${planetName(b)}黄经/宫位`],
      });
    } else if (ha === hb) {
      add(`hint:${name}`, name, 'good', detail, [planetName(a), planetName(b)]);
    }
  }

  // addGodPattern
  if (!hasGodData) {
    skipped.push({
      id: 'hint:命临吉曜',
      name: '命临吉曜 / 命临忌曜',
      level: 'neutral',
      source: 'moira-hint',
      reasons: ['缺神煞数据（本盘未提供 shensha.branchMap/guolaoGods）'],
    });
  } else {
    const lifeRow = godHits.find((row) => row.houseIndex === 1);
    if (lifeRow?.importantGood.length) {
      add('hint:命临吉曜', '命临吉曜', 'good', `命宫见${lifeRow.importantGood.join('、')}。`, []);
    }
    if (lifeRow?.importantBad.length) {
      add('hint:命临忌曜', '命临忌曜', 'bad', `命宫见${lifeRow.importantBad.join('、')}，按经典近似规则提示需谨慎解读。`, []);
    }
  }

  return { hits, skipped };
}

// ── 原版 evaluateMoiraStylePatterns（DSL） ──
function evaluateStylePatterns(ctx: PatternContext): { hits: QizhengPatternHit[]; skipped: QizhengPatternSkip[]; checked: number } {
  const validNames = new Set<string>();
  for (let pass = 0; pass < 4; pass += 1) {
    let changed = false;
    for (const rule of STYLE_RULES) {
      if (validNames.has(rule.name)) continue;
      const state: EvalState = { validRules: validNames, missing: new Set() };
      if (evalExpr(ctx, state, rule.expr) === true) {
        validNames.add(rule.name);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const rejected = new Set<string>();
  for (const rule of STYLE_RULES) {
    if (validNames.has(rule.name)) rule.rejects.forEach((name) => rejected.add(name));
  }

  const hits: QizhengPatternHit[] = [];
  const skipped: QizhengPatternSkip[] = [];
  let checked = 0;
  for (const rule of STYLE_RULES) {
    if (!rule.display) continue;
    checked += 1;
    if (rule.expr.includes('${{')) {
      skipped.push({
        id: `moira-dsl:${rule.name}`,
        name: rule.outputName,
        level: rule.level,
        source: 'moira-dsl',
        reasons: ['原版 DSL `${{...}前/后}`（前后一星）未提供可核对算法'],
      });
      continue;
    }
    if (validNames.has(rule.name)) {
      if (rejected.has(rule.name) || rejected.has(rule.outputName)) continue;
      const stars = collectRuleStars(ctx, rule.expr, collectStarsFromExpr(rule.expr));
      const facts = starFacts(ctx, stars);
      const note = rule.note ? `原注：${rule.note}` : '';
      const factsText = describeFacts(facts);
      hits.push({
        id: `moira-dsl:${rule.name}`,
        name: rule.outputName,
        level: rule.level,
        source: 'moira-dsl',
        detail: [
          rule.level === 'good' ? '政余喜格' : '政余忌格',
          note,
          factsText ? `命中：${factsText}` : '',
        ].filter(Boolean).join('；') + '。',
        stars,
        starFacts: facts,
        ruleName: rule.name,
        outputName: rule.outputName,
        moiraLevel: rule.moiraLevel,
        moiraRank: rule.moiraRank,
        score: rule.score,
        dsl: rule.expr,
      });
      continue;
    }

    const state: EvalState = { validRules: validNames, missing: new Set() };
    const value = evalExpr(ctx, state, rule.expr);
    if (value === null) {
      if (rejected.has(rule.name) || rejected.has(rule.outputName)) continue;
      skipped.push({
        id: `moira-dsl:${rule.name}`,
        name: rule.outputName,
        level: rule.level,
        source: 'moira-dsl',
        reasons: [...state.missing].length ? [...state.missing] : ['缺字段（无法求值）'],
      });
    }
  }

  hits.sort((a, b) => {
    const la = a.level === 'good' ? 0 : 1;
    const lb = b.level === 'good' ? 0 : 1;
    if (la !== lb) return la - lb;
    const ma = a.moiraLevel ?? 0;
    const mb = b.moiraLevel ?? 0;
    if (ma !== mb) return mb - ma;
    const ra = a.moiraRank ?? 0;
    const rb = b.moiraRank ?? 0;
    if (ra !== rb) return rb - ra;
    return a.name.localeCompare(b.name);
  });

  return { hits, skipped, checked };
}

function resolveLifeModeName(mode: string): string {
  if (mode === 'yumao') return '日出安命';
  if (mode === 'cotrans') return '赤黄转换';
  if (mode === 'gumao') return '遇卯安命(古法)';
  if (mode.length === 1 && '子丑寅卯辰巳午未申酉戌亥'.includes(mode)) return `自定命宫·${mode}`;
  return '占星上升';
}

// ── 对外入口 ──
export function evaluateQizhengMoiraPatterns(input: QizhengMoiraPatternInput = {}): QizhengPatternResult {
  const { ctx, availability, unavailableReason } = buildContext(input);
  const { godHits, hasGodData } = ctx;
  const lifeMode = `${ctx.params.guolaoLifeMode ?? 'asc'}`;

  const empty: QizhengPatternResult = {
    available: false,
    unavailableReason: unavailableReason || '暂无数据（缺完整盘面数据）',
    hits: [],
    skipped: [],
    checkedRules: 0,
    totalRules: DISPLAY_RULE_COUNT,
    lifeSignIndex: ctx.lifeSignIndex,
    lifeSignName: ctx.lifeSignIndex === null ? '' : signLabel(ctx.lifeSignIndex),
    lifeZi: ctx.lifeSignIndex === null ? '' : signZi(ctx.lifeSignIndex),
    lifeMode,
    lifeModeName: '',
    selfSignIndex: ctx.selfSignIndex,
    selfSignName: ctx.selfSignIndex === null ? '' : signLabel(ctx.selfSignIndex),
    availability,
  };
  if (!availability.planets) return empty;

  const hint = buildPatternHints(ctx, godHits, hasGodData);
  const dsl = evaluateStylePatterns(ctx);

  const hits = [...dsl.hits, ...hint.hits];
  const seen = new Set<string>();
  const uniqueHits = hits.filter((hit) => {
    const key = `${hit.source}:${hit.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    ...empty,
    available: true,
    unavailableReason: '',
    hits: uniqueHits,
    skipped: [...dsl.skipped, ...hint.skipped],
    checkedRules: dsl.checked,
    totalRules: DISPLAY_RULE_COUNT,
    lifeMode,
    lifeModeName: resolveLifeModeName(lifeMode),
  };
}

/** 规则库规模（供 UI/测试自报；不是命中数）。 */
export function qizhengMoiraRuleCount(): number {
  return STYLE_RULES.filter((rule) => rule.display).length;
}
