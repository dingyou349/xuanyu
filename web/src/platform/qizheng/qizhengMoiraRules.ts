/**
 * 七政四余 Moira「政余喜格 / 忌格」自动判定 —— 原版 Java 规则层移植。
 *
 * 真值来源（只读参考）：
 *   astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/
 *     QizhengMoiraRuleService.java
 *       - buildPatternHints(...)              原版近似提示格局
 *       - evaluateMoiraStylePatterns(...)     原版 moira_s.prop DSL 求值
 *       - loadMoiraStyleRules/expandStyleRule 规则展开
 *       - MoiraStyleContext                    DSL 求值上下文
 *   astrostudysrv/astrostudycn/src/main/resources/moira/moira_s.prop
 *       - 「# 政余喜格 / # 政余忌格」原文（逐字抽取到 qizhengMoiraStyleData.ts）
 *
 * 纪律（严禁造假）：
 *   - 命中只能由当前盘真实字段求值得到；
 *   - 规则依赖的字段缺失时，结果记为 skipped 并写明缺什么，**不得**当成命中或未命中；
 *   - 规则库只是规则库，绝不把清单当命中。
 *
 * 与原版 Java 的差异（均为「按 DSL 本意补齐」，不引入任何盘面假值）：
 *   1. RHS 的 `{星}` 作为名称引用（原版 term() 会把花括号原样返回，导致入垣类规则永不命中）；
 *   2. `${月柱}[1]` 等四柱项按 BaZi 真实月支求值（原版 term() 未实现）；
 *   3. 春/夏/秋 与 晦朔/弦望：前者按真实日期月份、后者因缺可靠月相字段显式跳过；
 *   4. `%命` / `%身` 用真实命度/身度宿度求值（原版 objectByCnName 无命/身）。
 */

import { MOIRA_KNOWN_GODS, MOIRA_STYLE_RULE_TEXT } from './qizhengMoiraStyleData';

// ── 十二宫 / 星曜基础表（原版 SIGN_IDS / SIGN_NAMES / SIGN_ZI / 宫名） ──
const SIGN_IDS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const;
const SIGN_NAMES = ['白羊', '金牛', '双子', '巨蟹', '狮子', '处女', '天秤', '天蝎', '射手', '摩羯', '水瓶', '双鱼'];
const SIGN_ZI = ['戌', '酉', '申', '未', '午', '巳', '辰', '卯', '寅', '丑', '子', '亥'];
const SIGN_AREAS = ['降娄', '大梁', '实沉', '鹑首', '鹑火', '鹑尾', '寿星', '大火', '析木', '星纪', '玄枵', '娵訾'];
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const MOIRA_HOUSE_NAMES = ['命宫', '财帛', '兄弟', '田宅', '男女', '奴仆', '夫妻', '疾厄', '迁移', '官禄', '福德', '相貌'];
const MOIRA_STAR_HOUSES = ['命宫', '相貌', '福德', '官禄', '迁移', '疾厄', '夫妻', '奴仆', '男女', '田宅', '兄弟', '财帛'];

const PLANET_ORDER = [
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
  'North Node', 'South Node', 'Purple Clouds', 'Dark Moon',
] as const;

const PLANET_NAMES: Record<string, string> = {
  Sun: '日', Moon: '月', Mercury: '水', Venus: '金', Mars: '火', Jupiter: '木', Saturn: '土',
  'North Node': '罗', 'South Node': '计', 'Purple Clouds': '炁', 'Dark Moon': '孛',
  'Pars Fortuna': '福', Asc: '升', MC: '顶', LifeMasterDeg74: '命度',
};

const PLANET_IDS_BY_CN: Record<string, string> = Object.fromEntries(
  Object.entries(PLANET_NAMES).map(([id, cn]) => [cn, id]),
);

const QIZHENG = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']);
const SIYU = new Set(['North Node', 'South Node', 'Purple Clouds', 'Dark Moon']);

const RULERS: Record<string, string> = {
  Aries: 'Mars', Taurus: 'Venus', Gemini: 'Mercury', Cancer: 'Moon', Leo: 'Sun', Virgo: 'Mercury',
  Libra: 'Venus', Scorpio: 'Mars', Sagittarius: 'Jupiter', Capricorn: 'Saturn', Aquarius: 'Saturn', Pisces: 'Jupiter',
};

const OVERCOMING: Record<string, string> = {
  日: '月', 月: '日', 金: '火', 木: '金', 水: '土', 火: '水', 土: '木',
  炁: '金', 孛: '土', 罗: '水', 计: '木',
};
const HELPERS: Record<string, string> = { 金: '土', 木: '水', 水: '金', 火: '木', 土: '火' };

// 原版 GOOD_GODS / BAD_GODS
const GOOD_GODS = new Set([
  '禄勋', '文昌', '天喜', '国印', '天德', '天贵', '岁驾', '斗杓', '驿马', '红鸾', '解神',
  '玉贵', '紫微', '华盖', '卦气', '唐符', '天厨',
]);
const BAD_GODS = new Set([
  '大耗', '剑锋', '飞廉', '病符', '死符', '天雄', '天哭', '天狗', '地耗', '天耗', '阳刃',
  '劫杀', '的杀', '空亡', '天空', '孤辰', '寡宿', '咸池', '亡神', '六害', '血刃',
]);

// 常用繁体神煞 → 简体（契约 branchMap 已简体；旧数据可能繁体）
const GOD_TRAD_TO_SIMP: Record<string, string> = {
  天貴: '天贵', 玉貴: '玉贵', 祿勳: '禄勋', 歲駕: '岁驾', 歲殿: '岁殿', 劍鋒: '剑锋',
  飛廉: '飞廉', 紅鸞: '红鸾', 紅豔: '红艳', 華蓋: '华盖', 國印: '国印', 天廚: '天厨',
  陰刃: '阴刃', 陽刃: '阳刃', 飛刃: '飞刃', 驛馬: '驿马', 天喜: '天喜', 文昌: '文昌',
  斗杓: '斗杓', 卦氣: '卦气', 紫微: '紫微', 唐符: '唐符', 天德: '天德', 解神: '解神',
  地雌: '地雌', 天雄: '天雄', 天空: '天空', 空亡: '空亡', 孤辰: '孤辰', 寡宿: '寡宿',
  咸池: '咸池', 亡神: '亡神', 六害: '六害', 血刃: '血刃', 劫殺: '劫杀', 的殺: '的杀',
  大耗: '大耗', 地耗: '地耗', 天耗: '天耗', 病符: '病符', 死符: '死符', 天哭: '天哭',
  天狗: '天狗', 伏屍: '伏尸', 披頭: '披头', 黃幡: '黄幡', 豹尾: '豹尾', 歲合: '岁合',
  將星: '将星', 學堂: '学堂', 臨官: '临官', 帝旺: '帝旺', 冠帶: '冠带', 沐浴: '沐浴',
  長生: '长生', 板鞍: '板鞍', 三臺: '三台', 八座: '八座', 月德: '月德', 龍德: '龙德',
  福德: '福德', 福貴: '福贵', 官貴: '官贵', 月空: '月空', 天解: '天解', 地解: '地解',
  卒暴: '卒暴', 囚獄: '囚狱', 浮沉: '浮沉', 桃花: '桃花', 指背: '指背', 喪門: '丧门',
  年符: '年符', 災殺: '灾杀', 天殺: '天杀', 地殺: '地杀', 年殺: '年杀', 大殺: '大杀',
  陰殺: '阴杀', 月殺: '月杀', 月廉: '月廉', 月符: '月符', 卷舌: '卷舌', 披麻: '披麻',
  絞殺: '绞杀', 吊客: '吊客', 驀越: '蓦越', 破碎: '破碎', 吞陷: '吞陷', 玉堂: '玉堂',
  擎天: '擎天', 遊奕: '游奕', 孤虛: '孤虚', 驛馬注: '驿马',
};

// ── 对外类型 ──
export type QizhengPatternLevel = 'good' | 'bad' | 'neutral';
export type QizhengPatternSource = 'moira-dsl' | 'moira-hint';

export interface QizhengPatternStarFact {
  name: string;
  signIndex: number;
  signName: string;
  zi: string;
  area: string;
  mansion: string;
  house: string;
  houseIndex: number;
}

export interface QizhengPatternHit {
  id: string;
  name: string;
  level: QizhengPatternLevel;
  source: QizhengPatternSource;
  detail: string;
  /** 命中涉及的星曜（中文简称，按规则原文出现顺序）。不是“全盘星曜”。 */
  stars: string[];
  starFacts: QizhengPatternStarFact[];
  ruleName?: string;
  outputName?: string;
  moiraLevel?: number;
  moiraRank?: number;
  score?: string;
  dsl?: string;
}

export function filterQizhengPatternDisplay<T extends Pick<QizhengPatternHit, 'moiraLevel' | 'moiraRank'>>(hits: T[], level: number): T[] {
  const threshold = 5 - level;
  const visible: T[] = [];
  for (const hit of hits) {
    const grade = hit.moiraLevel ?? 0;
    if (grade < threshold) continue;
    if (grade === threshold && (hit.moiraRank ?? 65536) < 65536 && visible.length >= 6) continue;
    visible.push(hit);
  }
  return visible;
}

export interface QizhengPatternSkip {
  id: string;
  name: string;
  level: QizhengPatternLevel;
  source: QizhengPatternSource;
  reasons: string[];
}

export interface QizhengPatternAvailability {
  planets: number;
  hasLifeSign: boolean;
  hasAscendant: boolean;
  hasMansions: boolean;
  hasFixedStarSu28: boolean;
  hasGodData: boolean;
  hasBazi: boolean;
  hasDate: boolean;
  hasTime: boolean;
}

export interface QizhengPatternResult {
  available: boolean;
  /** 整体未取数原因（available=false 时） */
  unavailableReason: string;
  hits: QizhengPatternHit[];
  skipped: QizhengPatternSkip[];
  checkedRules: number;
  totalRules: number;
  lifeSignIndex: number | null;
  lifeSignName: string;
  lifeZi: string;
  lifeMode: string;
  lifeModeName: string;
  selfSignIndex: number | null;
  selfSignName: string;
  availability: QizhengPatternAvailability;
}

export interface QizhengMoiraPatternInput {
  chart?: any;
  planets?: any[];
  houses?: any[];
  params?: any;
  shensha?: any;
  bazi?: any;
  /** Java buildGodHits 同构行，可选；优先级高于 shensha.branchMap。 */
  godHits?: any[];
}

// ── 小工具 ──
const wrap = (val: number, size: number) => ((val % size) + size) % size;
const normalizeDegree = (val: number) => wrap(val, 360);
const signIndexOf = (lon: number) => wrap(Math.floor(normalizeDegree(lon) / 30), 12);
const signZi = (idx: number) => SIGN_ZI[wrap(idx, 12)];
const signLabel = (idx: number) => SIGN_NAMES[wrap(idx, 12)];
const signArea = (idx: number) => SIGN_AREAS[wrap(idx, 12)];
const planetName = (id: string | undefined) => (id ? PLANET_NAMES[id] ?? id : '');
const num = (v: any): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function ziToSign(zi: string): number {
  return SIGN_ZI.indexOf(`${zi ?? ''}`.trim());
}

function suRuler(su: string): string {
  const s = `${su ?? ''}`.trim().charAt(0);
  if (!s) return '';
  if ('星房虚昴'.includes(s)) return '日';
  if ('张心危毕'.includes(s)) return '月';
  if ('亢牛娄鬼'.includes(s)) return '金';
  if ('角斗奎井'.includes(s)) return '木';
  if ('轸壁参箕'.includes(s)) return '水';
  if ('尾室觜翼'.includes(s)) return '火';
  if ('氐女胃柳'.includes(s)) return '土';
  // 繁体宿名
  const trad: Record<string, string> = {
    張: '张', 虛: '虚', 昴: '昴', 畢: '毕', 婁: '娄', 鬼: '鬼', 柳: '柳', 星: '星',
    房: '房', 心: '心', 危: '危', 室: '室', 壁: '壁', 奎: '奎', 井: '井', 角: '角',
    斗: '斗', 牛: '牛', 女: '女', 亢: '亢', 氐: '氐', 尾: '尾', 箕: '箕', 軫: '轸',
    參: '参', 觜: '觜', 翼: '翼', 胃: '胃',
  };
  const simp = trad[s];
  return simp && simp !== s ? suRuler(simp) : '';
}

function formatGodName(raw: any): string {
  let val = `${raw ?? ''}`.replace(/\s+/g, '');
  if (!val || typeof raw === 'object') return '';
  const cut = Math.min(
    val.indexOf('/') >= 0 ? val.indexOf('/') : Number.POSITIVE_INFINITY,
    val.indexOf('／') >= 0 ? val.indexOf('／') : Number.POSITIVE_INFINITY,
  );
  if (Number.isFinite(cut)) val = val.slice(0, cut);
  if (val === '天乙贵人') return '天贵';
  if (val === '玉堂贵人') return '玉贵';
  return GOD_TRAD_TO_SIMP[val] ?? val;
}

function splitTop(s: string, sep: string): string[] {
  const list: string[] = [];
  let paren = 0;
  let brace = 0;
  let bracket = 0;
  let start = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(') paren += 1;
    else if (ch === ')') paren -= 1;
    else if (ch === '{') brace += 1;
    else if (ch === '}') brace -= 1;
    else if (ch === '[') bracket += 1;
    else if (ch === ']') bracket -= 1;
    else if (ch === sep && paren === 0 && brace === 0 && bracket === 0) {
      list.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  list.push(s.slice(start).trim());
  return list;
}

function indexTop(s: string, needle: string): number {
  let paren = 0;
  let brace = 0;
  let bracket = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(') paren += 1;
    else if (ch === ')') paren -= 1;
    else if (ch === '{') brace += 1;
    else if (ch === '}') brace -= 1;
    else if (ch === '[') bracket += 1;
    else if (ch === ']') bracket -= 1;
    else if (ch === needle && paren === 0 && brace === 0 && bracket === 0) return i;
  }
  return -1;
}

function matchBrace(s: string, start = 0, open = '{', close = '}'): number {
  let depth = 0;
  for (let i = start; i < s.length; i += 1) {
    if (s[i] === open) depth += 1;
    else if (s[i] === close) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function cleanOuter(expr: string): string {
  let s = `${expr ?? ''}`.trim();
  while (s.startsWith('(') && s.endsWith(')') && matchBrace(s, 0, '(', ')') === s.length - 1) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function stripWrappedBraces(raw: string): string {
  let s = `${raw ?? ''}`.trim();
  if (s.startsWith('{') && s.endsWith('}') && matchBrace(s, 0, '{', '}') === s.length - 1) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

// ── 规则加载（原版 loadMoiraStyleRules / expandStyleRule） ──
interface MoiraStyleRule {
  name: string;
  outputName: string;
  level: 'good' | 'bad';
  score: string;
  expr: string;
  moiraLevel: number;
  moiraRank: number;
  never: boolean;
  display: boolean;
  rejects: string[];
  note: string;
}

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

const STYLE_RULES = loadStyleRules();
const DISPLAY_RULE_COUNT = STYLE_RULES.filter((rule) => rule.display).length;

// ── 盘面投影 ──
const PLANET_ID_ALIASES: Record<string, string> = {
  Sun: 'Sun', 日: 'Sun', 太阳: 'Sun', 太陽: 'Sun', 太阳星: 'Sun',
  Moon: 'Moon', 月: 'Moon', 太阴: 'Moon', 太陰: 'Moon', 太阴星: 'Moon',
  Mercury: 'Mercury', 水: 'Mercury', 水星: 'Mercury',
  Venus: 'Venus', 金: 'Venus', 金星: 'Venus',
  Mars: 'Mars', 火: 'Mars', 火星: 'Mars',
  Jupiter: 'Jupiter', 木: 'Jupiter', 木星: 'Jupiter',
  Saturn: 'Saturn', 土: 'Saturn', 土星: 'Saturn',
  Rahu: 'North Node', 'North Node': 'North Node', 罗: 'North Node', 罗睺: 'North Node', 羅睺: 'North Node',
  Ketu: 'South Node', 'South Node': 'South Node', 计: 'South Node', 计都: 'South Node', 計都: 'South Node',
  PurpleClouds: 'Purple Clouds', 'Purple Clouds': 'Purple Clouds', 炁: 'Purple Clouds', 紫炁: 'Purple Clouds',
  紫气: 'Purple Clouds', 紫氣: 'Purple Clouds',
  DarkMoon: 'Dark Moon', 'Dark Moon': 'Dark Moon', 孛: 'Dark Moon', 月孛: 'Dark Moon',
};

interface NormalizedPlanet {
  id: string;
  cn: string;
  lon: number | null;
  signIndex: number | null;
  su28: string;
  speed: number | null;
  retrograde: boolean;
}

function normalizePlanetId(raw: any): string | null {
  const candidates = [raw?.id, raw?.name, raw?.label, raw?.fullName];
  for (const c of candidates) {
    const key = `${c ?? ''}`.trim();
    if (key && PLANET_ID_ALIASES[key]) return PLANET_ID_ALIASES[key];
  }
  return null;
}

function planetSu28(obj: any): string {
  const raw = obj?.mansionName ?? obj?.su28 ?? obj?.mansion ?? obj?.mansionNameTraditional ?? '';
  const text = `${raw ?? ''}`.trim();
  if (!text) return '';
  // “翼火 12.34°” / “翼” / “翼火” → 取宿名首字
  return text.replace(/\s+/g, '').charAt(0);
}

// 完整盘按当前黄仪/赤仪坐标求宫；旧七政契约仍按其原有黄经字段。
function displayedPosition(obj: any, chart: any): number | null {
  const raw = chart?.displayCoord === 'ecliptic' ? (obj?.lon ?? obj?.longitude ?? obj?.ra)
    : chart?.displayCoord === 'equatorial' ? (obj?.ra ?? obj?.lon ?? obj?.longitude)
      : (obj?.longitude ?? obj?.lon ?? obj?.ra);
  if (raw === undefined || raw === null || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? normalizeDegree(value) : null;
}

function makePlanetMap(list: any[], chart: any): Map<string, NormalizedPlanet> {
  const map = new Map<string, NormalizedPlanet>();
  for (const obj of list) {
    if (!obj || typeof obj !== 'object') continue;
    const id = normalizePlanetId(obj);
    if (!id || map.has(id)) continue;
    const lon = displayedPosition(obj, chart);
    let signIndex: number | null = lon === null ? null : signIndexOf(lon);
    if (signIndex === null) {
      const sign = `${obj.sign ?? obj.signWestern ?? ''}`.trim();
      const idx = (SIGN_IDS as readonly string[]).indexOf(sign);
      if (idx >= 0) signIndex = idx;
      else if (obj.signChinese) {
        const zi = ziToSign(`${obj.signChinese}`.split('').pop() ?? '');
        if (zi >= 0) signIndex = zi;
      }
    }
    const speed = num(obj.speed ?? obj.lonspeed ?? obj.dailySpeed);
    map.set(id, {
      id,
      cn: planetName(id),
      lon,
      signIndex,
      su28: planetSu28(obj),
      speed,
      retrograde: speed !== null ? speed < 0 : Boolean(obj.retrograde),
    });
  }
  return map;
}

/** 从 fixedStarSu28 宿界表求黄经所在宿（仅用于 `%命`/`%身` 缺显式宿名时）。 */
function mansionAtLon(lon: number | null, fixedStarSu28: any): string {
  if (lon === null || !Array.isArray(fixedStarSu28) || !fixedStarSu28.length) return '';
  const entries: Array<{ name: string; start: number }> = [];
  for (const row of fixedStarSu28) {
    const start = num(row?.lon ?? row?.ra);
    const name = `${row?.name ?? row?.nameTraditional ?? ''}`.trim();
    if (start !== null && name) entries.push({ name, start: normalizeDegree(start) });
  }
  if (!entries.length) return '';
  entries.sort((a, b) => a.start - b.start);
  const pos = normalizeDegree(lon);
  for (let i = 0; i < entries.length; i += 1) {
    const cur = entries[i];
    const next = entries[(i + 1) % entries.length].start;
    const hit = next > cur.start
      ? pos >= cur.start && pos < next
      : pos >= cur.start || pos < next;
    if (hit) return cur.name.charAt(0);
  }
  return '';
}

interface GodRow {
  zi: string;
  house: string;
  houseIndex: number;
  signName: string;
  goodGods: string[];
  neutralGods: string[];
  badGods: string[];
  taisuiGods: string[];
  importantGood: string[];
  importantBad: string[];
}

function godNameList(raw: any): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (v: any) => {
    const name = formatGodName(typeof v === 'object' && v !== null ? (v.name ?? v.label ?? v.title) : v);
    if (name && !seen.has(name)) {
      seen.add(name);
      out.push(name);
    }
  };
  if (Array.isArray(raw)) raw.forEach(push);
  else if (raw && typeof raw === 'object') {
    // Java birthGodHits 行同构：goodGods/neutralGods/badGods/taisuiGods
    for (const key of ['goodGods', 'neutralGods', 'badGods', 'taisuiGods']) {
      if (Array.isArray(raw[key])) raw[key].forEach(push);
    }
  } else push(raw);
  return out;
}

function collectGods(input: QizhengMoiraPatternInput, chart: any, lifeSignIndex: number | null) {
  const godSigns = new Map<string, number>();
  const rowsByZi = new Map<string, GodRow>();
  let hasGodData = false;

  const addGod = (name: string, sign: number) => {
    if (!godSigns.has(name)) godSigns.set(name, sign);
  };

  // 1) 显式 godHits（Java buildGodHits 同构）
  if (Array.isArray(input.godHits) && input.godHits.length) {
    hasGodData = true;
    for (const item of input.godHits) {
      if (!item || typeof item !== 'object') continue;
      const zi = `${item.zi ?? signZi(Number(item.signIndex ?? -1))}`;
      const sign = ziToSign(zi);
      if (sign < 0) continue;
      const good = godNameList(item.goodGods);
      const neutral = godNameList(item.neutralGods);
      const bad = godNameList(item.badGods);
      const tai = godNameList(item.taisuiGods);
      [...good, ...neutral, ...bad, ...tai].forEach((name) => addGod(name, sign));
      rowsByZi.set(zi, {
        zi,
        house: MOIRA_HOUSE_NAMES[lifeSignIndex === null ? 0 : wrap(sign - lifeSignIndex, 12)],
        houseIndex: lifeSignIndex === null ? 0 : wrap(sign - lifeSignIndex, 12) + 1,
        signName: signLabel(sign),
        goodGods: good,
        neutralGods: neutral,
        badGods: bad,
        taisuiGods: tai,
        importantGood: good.filter((n) => GOOD_GODS.has(n)),
        importantBad: bad.filter((n) => BAD_GODS.has(n)),
      });
    }
  }

  // 2) 契约 shensha.branchMap（{子: [神煞...]}）或 Java ziGods
  const shensha = input.shensha ?? chart?.shensha;
  const branchMap = shensha?.branchMap ?? shensha?.byBranch;
  if (branchMap && typeof branchMap === 'object' && !Array.isArray(branchMap)) {
    const keys = Object.keys(branchMap);
    if (keys.length) hasGodData = true;
    for (const zi of keys) {
      const sign = ziToSign(zi);
      if (sign < 0) continue;
      const names = godNameList(branchMap[zi]);
      names.forEach((name) => addGod(name, sign));
      const raw = branchMap[zi];
      const categorized = raw && typeof raw === 'object' && !Array.isArray(raw);
      const good = categorized ? godNameList(raw.goodGods) : [];
      const neutral = categorized ? godNameList(raw.neutralGods) : names;
      const bad = categorized ? godNameList(raw.badGods) : [];
      const tai = categorized ? godNameList(raw.taisuiGods) : [];
      rowsByZi.set(zi, {
        zi,
        house: MOIRA_HOUSE_NAMES[lifeSignIndex === null ? 0 : wrap(sign - lifeSignIndex, 12)],
        houseIndex: lifeSignIndex === null ? 0 : wrap(sign - lifeSignIndex, 12) + 1,
        signName: signLabel(sign),
        goodGods: good,
        neutralGods: neutral,
        badGods: bad,
        taisuiGods: tai,
        importantGood: (good.length ? good : neutral).filter((n) => GOOD_GODS.has(n)),
        importantBad: (bad.length ? bad : neutral).filter((n) => BAD_GODS.has(n)),
      });
    }
  } else {
    // chart.nongli.bazi.guolaoGods.ziGods（原版回退口径）
    const ziGods = chart?.nongli?.bazi?.guolaoGods?.ziGods
      ?? chart?.bazi?.guolaoGods?.ziGods
      ?? input.bazi?.guolaoGods?.ziGods;
    if (ziGods && typeof ziGods === 'object') {
      const keys = Object.keys(ziGods);
      if (keys.length) hasGodData = true;
      for (const zi of keys) {
        const sign = ziToSign(zi);
        if (sign < 0) continue;
        const one = ziGods[zi] ?? {};
        const good = godNameList(one.goodGods);
        const neutral = godNameList(one.neutralGods);
        const bad = godNameList(one.badGods);
        const tai = godNameList(one.taisuiGods);
        [...good, ...neutral, ...bad, ...tai].forEach((name) => addGod(name, sign));
        rowsByZi.set(zi, {
          zi,
          house: MOIRA_HOUSE_NAMES[lifeSignIndex === null ? 0 : wrap(sign - lifeSignIndex, 12)],
          houseIndex: lifeSignIndex === null ? 0 : wrap(sign - lifeSignIndex, 12) + 1,
          signName: signLabel(sign),
          goodGods: good,
          neutralGods: neutral,
          badGods: bad,
          taisuiGods: tai,
          importantGood: good.filter((n) => GOOD_GODS.has(n)),
          importantBad: bad.filter((n) => BAD_GODS.has(n)),
        });
      }
    }
  }

  // 3) Java birthGodHits 分类缺失时，用 GOOD/BAD 表补重要神煞
  for (const row of rowsByZi.values()) {
    if (!row.importantGood.length) {
      row.importantGood = [...row.goodGods, ...row.neutralGods].filter((n) => GOOD_GODS.has(n));
    }
    if (!row.importantBad.length) {
      row.importantBad = [...row.badGods, ...row.neutralGods].filter((n) => BAD_GODS.has(n));
    }
  }

  const rows = lifeSignIndex === null
    ? [...rowsByZi.values()]
    : Array.from({ length: 12 }, (_, i) => {
        const zi = signZi(lifeSignIndex + i);
        return rowsByZi.get(zi) ?? null;
      }).filter((row): row is GodRow => Boolean(row));

  return { godSigns, godHits: rows, hasGodData };
}

interface PillarInfo {
  year: string;
  month: string;
  day: string;
  hour: string;
}

function collectPillars(input: QizhengMoiraPatternInput, chart: any): PillarInfo | null {
  const bazi = input.bazi ?? chart?.bazi ?? chart?.nongli?.bazi;
  if (!bazi || typeof bazi !== 'object') return null;
  const pick = (key: string, branchKey: string): string => {
    const direct = `${bazi[key] ?? ''}`.trim();
    if (direct) return direct;
    const branch = bazi[branchKey];
    if (typeof branch === 'number' && branch >= 0 && branch < 12) {
      const stem = bazi[key.replace('_pillar', '_stem')];
      return `${typeof stem === 'number' ? HEAVENLY_STEMS[stem] ?? '' : ''}${EARTHLY_BRANCHES[branch]}`;
    }
    return '';
  };
  const year = pick('year_pillar', 'year_branch');
  const month = pick('month_pillar', 'month_branch');
  const day = pick('day_pillar', 'day_branch');
  const hour = pick('hour_pillar', 'hour_branch');
  if (!year && !month && !day && !hour) return null;
  return { year, month, day, hour };
}

function collectFixedStarSu28(chart: any): any[] {
  if (Array.isArray(chart?.fixedStarSu28) && chart.fixedStarSu28.length) return chart.fixedStarSu28;
  if (Array.isArray(chart?.chart?.fixedStarSu28) && chart.chart.fixedStarSu28.length) return chart.chart.fixedStarSu28;
  // 契约 `qizheng.mansions[].boundaries` 带真实宿界 startLon，可等价投影成 fixedStarSu28。
  const systems = Array.isArray(chart?.mansions) ? chart.mansions : [];
  for (const system of systems) {
    const boundaries = Array.isArray(system?.boundaries) ? system.boundaries : [];
    if (!boundaries.length) continue;
    const rows = boundaries
      .map((row: any) => ({
        name: `${row?.name ?? row?.nameTraditional ?? ''}`,
        lon: num(row?.startLon ?? row?.lon ?? row?.ra),
      }))
      .filter((row: any) => row.name && row.lon !== null)
      .map((row: any) => ({ name: row.name, lon: normalizeDegree(row.lon), ra: normalizeDegree(row.lon) }));
    if (rows.length) return rows;
  }
  return [];
}

interface PatternContext {
  planets: Map<string, NormalizedPlanet>;
  byCn: Map<string, NormalizedPlanet>;
  chart: any;
  params: any;
  lifeSignIndex: number | null;
  selfSignIndex: number | null;
  lifeLon: number | null;
  selfLon: number | null;
  lifeMansion: string;
  selfMansion: string;
  houseSigns: Map<string, number>;
  godSigns: Map<string, number>;
  godHits: GodRow[];
  hasGodData: boolean;
  pillars: PillarInfo | null;
  fixedStarSu28: any[];
  dateText: string;
  timeText: string;
}

function addHouseSigns(map: Map<string, number>, life: number, self: number | null) {
  for (let i = 0; i < MOIRA_HOUSE_NAMES.length; i += 1) map.set(MOIRA_HOUSE_NAMES[i], wrap(life + i, 12));
  map.set('命', wrap(life, 12));
  map.set('官', wrap(life + 9, 12));
  map.set('福', wrap(life + 10, 12));
  map.set('财', wrap(life + 1, 12));
  map.set('田', wrap(life + 3, 12));
  map.set('妻', wrap(life + 6, 12));
  map.set('嗣', wrap(life + 4, 12));
  map.set('奴', wrap(life + 5, 12));
  map.set('疾', wrap(life + 7, 12));
  map.set('迁', wrap(life + 8, 12));
  map.set('相', wrap(life + 11, 12));
  if (self !== null) map.set('身', wrap(self, 12));
}

function buildContext(input: QizhengMoiraPatternInput): {
  ctx: PatternContext;
  availability: QizhengPatternAvailability;
  unavailableReason: string;
} {
  const chart = input.chart && typeof input.chart === 'object' ? input.chart : {};
  const rawPlanets = Array.isArray(input.planets) && input.planets.length
    ? input.planets
    : (Array.isArray(chart.planets) && chart.planets.length
      ? chart.planets
      : (Array.isArray(chart.objects) ? chart.objects : []));
  const planets = makePlanetMap(rawPlanets, chart);
  const byCn = new Map<string, NormalizedPlanet>();
  for (const p of planets.values()) byCn.set(p.cn, p);

  const params = input.params && typeof input.params === 'object' ? input.params : {};
  const lifeModeRaw = `${params.guolaoLifeMode ?? 'asc'}` || 'asc';
  const lifeMasterFirst = ['yumao', 'cotrans', 'gumao'].includes(lifeModeRaw)
    || (lifeModeRaw.length === 1 && '子丑寅卯辰巳午未申酉戌亥'.includes(lifeModeRaw));
  const lifeMode = lifeMasterFirst ? lifeModeRaw : 'asc';
  const lifeModeName = lifeMode === 'yumao'
    ? '日出安命'
    : lifeMode === 'cotrans'
      ? '赤黄转换'
      : lifeMode === 'gumao'
        ? '遇卯安命(古法)'
        : (lifeMode.length === 1 && '子丑寅卯辰巳午未申酉戌亥'.includes(lifeMode))
          ? `自定命宫·${lifeMode}`
          : '占星上升';

  const hasDisplayCoord = chart.displayCoord === 'ecliptic' || chart.displayCoord === 'equatorial';
  const objects = Array.isArray(chart.objects) ? chart.objects : [];
  const asc = hasDisplayCoord ? displayedPosition(objects.find((item: any) => item?.id === 'Asc' || item?.id === 'ASC'), chart) : num(chart.ascendant);
  const liming = hasDisplayCoord ? displayedPosition(objects.find((item: any) => item?.id === 'LifeMasterDeg74'), chart) : num(chart.liming);
  const mingBranch = `${chart.mingGongBranchName ?? ''}`.trim();
  let lifeSignIndex: number | null = null;
  if (lifeMasterFirst && liming !== null) lifeSignIndex = signIndexOf(liming);
  else if (asc !== null) lifeSignIndex = signIndexOf(asc);
  else if (mingBranch && ziToSign(mingBranch) >= 0) lifeSignIndex = ziToSign(mingBranch);
  else if (liming !== null) lifeSignIndex = signIndexOf(liming);

  const lifeLon = hasDisplayCoord ? (lifeMasterFirst ? (liming ?? asc) : (asc ?? liming)) : (liming ?? asc);
  const moon = planets.get('Moon');
  let selfSignIndex = moon?.signIndex ?? null;
  let selfLon = moon?.lon ?? null;
  const bodyMode = `${params.guolaoBodyMode ?? 'taiyin'}`;
  const hourBranchOf = (time: string): number | null => {
    const h = Number.parseInt(String(time).split(':')[0] ?? '', 10);
    if (!Number.isFinite(h)) return null;
    return wrap(Math.trunc((h + 1) / 2), 12);
  };
  if (bodyMode === 'youjin') {
    const hb = hourBranchOf(`${params.time ?? ''}`);
    if (hb !== null && selfSignIndex !== null) {
      selfSignIndex = wrap(selfSignIndex + 9 - hb, 12);
      selfLon = selfSignIndex * 30;
    }
  } else if (bodyMode.length === 1 && ziToSign(bodyMode) >= 0) {
    selfSignIndex = ziToSign(bodyMode);
    selfLon = selfSignIndex * 30;
  }

  // 完整盘的 fixedStarSu28.ra 已是当前仪制下的宿界。
  const fixedStarSu28 = collectFixedStarSu28(chart).map((star: any) => hasDisplayCoord ? { ...star, lon: star?.ra } : star);
  const lifeMasterObject = objects.find((obj: any) => obj?.id === (hasDisplayCoord && !lifeMasterFirst ? 'Asc' : 'LifeMasterDeg74'));
  const lifeMansion = `${chart.mingDuMansion ?? ''}`.trim().charAt(0)
    || `${lifeMasterObject?.su28 ?? ''}`.trim().charAt(0)
    || mansionAtLon(lifeLon, fixedStarSu28);
  // 身宫被改为逢酉/自定时，身度黄经随之改变；宿度应按新身度求，不能沿用太阴宿。
  const bodyMoved = bodyMode === 'youjin' || (bodyMode.length === 1 && ziToSign(bodyMode) >= 0);
  const selfMansion = bodyMoved
    ? (mansionAtLon(selfLon, fixedStarSu28) || moon?.su28 || '')
    : (moon?.su28 || mansionAtLon(selfLon, fixedStarSu28));

  const houseSigns = new Map<string, number>();
  if (lifeSignIndex !== null) addHouseSigns(houseSigns, lifeSignIndex, selfSignIndex);
  else if (selfSignIndex !== null) houseSigns.set('身', selfSignIndex);

  const { godSigns, godHits, hasGodData } = collectGods(input, chart, lifeSignIndex);
  const pillars = collectPillars(input, chart);

  const availability: QizhengPatternAvailability = {
    planets: planets.size,
    hasLifeSign: lifeSignIndex !== null,
    hasAscendant: asc !== null,
    hasMansions: [...planets.values()].some((p) => Boolean(p.su28)),
    hasFixedStarSu28: fixedStarSu28.length > 0,
    hasGodData,
    hasBazi: Boolean(pillars),
    hasDate: Boolean(`${params.date ?? ''}`.trim()),
    hasTime: Boolean(`${params.time ?? ''}`.trim()),
  };

  let unavailableReason = '';
  if (!planets.size) unavailableReason = '未取数（缺真实星曜黄经：本盘未返回七政四余星曜）';
  else if (![...planets.values()].some((p) => p.signIndex !== null)) {
    unavailableReason = '未取数（星曜缺黄经/宫位，无法判定格局）';
  }

  const ctx: PatternContext = {
    planets,
    byCn,
    chart,
    params,
    lifeSignIndex,
    selfSignIndex,
    lifeLon,
    selfLon,
    lifeMansion,
    selfMansion,
    houseSigns,
    godSigns,
    godHits,
    hasGodData,
    pillars,
    fixedStarSu28,
    dateText: `${params.date ?? ''}`.trim(),
    timeText: `${params.time ?? ''}`.trim(),
  };

  return { ctx, availability, unavailableReason };
}

// ── 三值求值（true / false / 未知=缺字段） ──
type Tri = boolean | null;
type Resolved<T> = { ok: true; value: T } | { ok: false; reason: string };

const ok = <T>(value: T): Resolved<T> => ({ ok: true, value });
const unknown = <T = never>(reason: string): Resolved<T> => ({ ok: false, reason });

interface EvalState {
  validRules: Set<string>;
  missing: Set<string>;
}

function markUnknown(state: EvalState, reason: string): null {
  state.missing.add(reason);
  return null;
}

function resolveSign(ctx: PatternContext, state: EvalState, rawName: string): Resolved<number | null> {
  let name = stripWrappedBraces(`${rawName ?? ''}`);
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
  if (MOIRA_HOUSE_NAMES.includes(name) || ['官', '福', '财', '田', '妻', '嗣', '奴', '疾', '迁', '相'].includes(name)) {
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

function suValue(ctx: PatternContext, state: EvalState, name: string, suffix: string): Resolved<string> {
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

function atLikeTerm(ctx: PatternContext, state: EvalState, raw: string): Resolved<any> {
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

  let value: any;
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
    else if (idx === '1' && typeof value === 'number') value = signRulerCn(ctx, value);
    suffix = suffix.slice(end + 1).trim();
  }
  if (typeof value === 'number' && (suffix.startsWith('+') || suffix.startsWith('-'))) {
    const offset = Number.parseInt(suffix, 10);
    value = wrap(value + (Number.isFinite(offset) ? offset : 0), 12);
  }
  return ok(value);
}

function pillarTerm(ctx: PatternContext, key: string, suffix: string): Resolved<string> {
  if (!ctx.pillars) return unknown(`缺四柱（${key}）`);
  const value = (ctx.pillars as any)[key] ?? '';
  if (!value) return unknown(`缺四柱（${key}）`);
  if (suffix.startsWith('[1]')) return ok(value.charAt(1) || value);
  if (suffix.startsWith('[0]')) return ok(value.charAt(0) || value);
  return ok(value);
}

function term(ctx: PatternContext, state: EvalState, raw: string): Resolved<any> {
  const s = cleanOuter(`${raw ?? ''}`.trim());

  const pillar = /^\$\{(年柱|月柱|日柱|时柱)\}([\s\S]*)$/.exec(s);
  if (pillar) {
    const keyMap: Record<string, string> = { 年柱: 'year', 月柱: 'month', 日柱: 'day', 时柱: 'hour' };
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

  // DSL 本意的名称引用：RHS / 单侧 `{星}`。
  if (s.startsWith('{') && s.endsWith('}') && matchBrace(s, 0) === s.length - 1) {
    const inner = s.slice(1, -1).trim();
    if (inner.startsWith('@') || inner.startsWith('%') || inner.startsWith('${')) return term(ctx, state, inner);
    return ok(inner);
  }
  return ok(s);
}

function signRulerCn(ctx: PatternContext, signIdx: number): string {
  return planetName(RULERS[SIGN_IDS[wrap(signIdx, 12)]]);
}

function sameValues(a: any, b: any): boolean {
  if (a === null || a === undefined || b === null || b === undefined) return false;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  return `${a}` === `${b}`;
}

function compareResolved(left: Resolved<any>, right: Resolved<any>): Tri {
  if (!left.ok || !right.ok) return null;
  return sameValues(left.value, right.value);
}

function monthOf(ctx: PatternContext): number | null {
  if (!ctx.dateText) return null;
  const normalized = ctx.dateText.replace(/\//g, '-');
  const parts = normalized.split('-');
  const month = Number.parseInt(parts[1] ?? '', 10);
  return Number.isFinite(month) ? month : null;
}

function isDay(ctx: PatternContext): boolean | null {
  if (!ctx.timeText) return null;
  const hour = Number.parseInt(ctx.timeText.split(':')[0] ?? '', 10);
  if (!Number.isFinite(hour)) return null;
  return hour >= 6 && hour < 18;
}

function seasonOf(ctx: PatternContext): '春' | '夏' | '秋' | '冬' | null {
  const month = monthOf(ctx);
  if (month === null) return null;
  if (month === 11 || month === 12 || month === 1) return '冬';
  if (month >= 2 && month <= 4) return '春';
  if (month >= 5 && month <= 7) return '夏';
  if (month >= 8 && month <= 10) return '秋';
  return null;
}

function nearSignBoundary(lon: number | null): boolean | null {
  if (lon === null) return null;
  const inSign = normalizeDegree(lon) % 30;
  return inSign <= 1 || inSign >= 29;
}

function nearSuBoundary(lon: number | null, fixedStarSu28: any[]): boolean | null {
  if (lon === null) return null;
  if (!fixedStarSu28.length) return null;
  const pos = normalizeDegree(lon);
  for (const row of fixedStarSu28) {
    const raw = num(row?.ra ?? row?.lon);
    if (raw === null) continue;
    const ra = normalizeDegree(raw);
    let diff = Math.abs(pos - ra);
    diff = Math.min(diff, 360 - diff);
    if (diff <= 1) return true;
  }
  return false;
}

function lostRulership(ctx: PatternContext, state: EvalState, subject: string): Tri {
  const clean = stripWrappedBraces(subject);
  let ruler: string | null = null;
  if (clean === '官') {
    const sign = ctx.houseSigns.get('官禄');
    if (sign === undefined) return markUnknown(state, '缺命宫/上升（无法求官禄宫主）');
    ruler = signRulerCn(ctx, sign);
  } else if (clean === '福') {
    const sign = ctx.houseSigns.get('福德');
    if (sign === undefined) return markUnknown(state, '缺命宫/上升（无法求福德宫主）');
    ruler = signRulerCn(ctx, sign);
  } else if (clean.length === 1) {
    ruler = clean;
  }
  if (!ruler) return false;
  const rulerSign = resolveSign(ctx, state, ruler);
  if (!rulerSign.ok) return null;
  if (rulerSign.value === null) return false;
  return sameValues(signRulerCn(ctx, rulerSign.value), OVERCOMING[ruler]);
}

function inRulership(ctx: PatternContext, state: EvalState, subject: string): Tri {
  const clean = stripWrappedBraces(subject);
  const sign = resolveSign(ctx, state, clean);
  if (!sign.ok) return null;
  if (sign.value === null) return false;
  return sameValues(signRulerCn(ctx, sign.value), clean);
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
    // 原版未实现，且本端无可靠月相/农历日字段：显式跳过，不臆测。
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
      if (!a.ok) return null;
      if (!b.ok) return null;
      return sameValues(a.value, b.value);
    }
  }

  if (name.startsWith('孤') && name.length >= 2) {
    return lonelyStar(ctx, state, name.slice(1, 2));
  }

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
    return sameValues(signRulerCn(ctx, sign.value), HELPERS[star]);
  }

  const lifeLon = ctx.lifeLon;
  if (name === '命宫歧') {
    const near = nearSignBoundary(lifeLon);
    return near === null ? markUnknown(state, '缺命度黄经（无法判断宫歧）') : near;
  }
  if (name === '命宿歧') {
    const near = nearSuBoundary(lifeLon, ctx.fixedStarSu28);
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

function evalExpr(ctx: PatternContext, state: EvalState, rawExpr: string): Tri {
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
    if (sign.ok && sign.value !== null) push(signRulerCn(ctx, sign.value));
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
    // 原版 DSL 的 `${{...}前/后}` 取「前/后一星」构造未提供可核对算法 → 显式跳过。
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

// ── 对外入口 ──
export function evaluateQizhengMoiraPatterns(input: QizhengMoiraPatternInput = {}): QizhengPatternResult {
  const { ctx, availability, unavailableReason } = buildContext(input);
  const { godHits, hasGodData } = ctx;

  const empty: QizhengPatternResult = {
    available: false,
    unavailableReason: unavailableReason || '未取数（缺真实盘面字段）',
    hits: [],
    skipped: [],
    checkedRules: 0,
    totalRules: DISPLAY_RULE_COUNT,
    lifeSignIndex: ctx.lifeSignIndex,
    lifeSignName: ctx.lifeSignIndex === null ? '' : signLabel(ctx.lifeSignIndex),
    lifeZi: ctx.lifeSignIndex === null ? '' : signZi(ctx.lifeSignIndex),
    lifeMode: `${ctx.params?.guolaoLifeMode ?? 'asc'}`,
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
    lifeMode: `${ctx.params?.guolaoLifeMode ?? 'asc'}`,
    lifeModeName: (() => {
      const mode = `${ctx.params?.guolaoLifeMode ?? 'asc'}`;
      if (mode === 'yumao') return '日出安命';
      if (mode === 'cotrans') return '赤黄转换';
      if (mode === 'gumao') return '遇卯安命(古法)';
      if (mode.length === 1 && '子丑寅卯辰巳午未申酉戌亥'.includes(mode)) return `自定命宫·${mode}`;
      return '占星上升';
    })(),
  };
}

/** 规则库规模（供 UI/测试自报；不是命中数）。 */
export function qizhengMoiraRuleCount(): number {
  return STYLE_RULES.filter((rule) => rule.display).length;
}

/** 规则库中可显示的规则名（条文参考可用；不得当命中）。 */
export function qizhengMoiraRuleNames(): Array<{ name: string; level: 'good' | 'bad'; note: string }> {
  return STYLE_RULES.filter((rule) => rule.display).map((rule) => ({
    name: rule.outputName,
    level: rule.level,
    note: rule.note,
  }));
}
