/**
 * 七政四余 Moira「政余喜格 / 忌格」共享类型、基础常量与纯函数工具。
 */

export type UnknownRecord = Record<string, unknown>;

export function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

export const SIGN_IDS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const;

export const SIGN_NAMES = ['白羊', '金牛', '双子', '巨蟹', '狮子', '处女', '天秤', '天蝎', '射手', '摩羯', '水瓶', '双鱼'] as const;
export const SIGN_ZI = ['戌', '酉', '申', '未', '午', '巳', '辰', '卯', '寅', '丑', '子', '亥'] as const;
export const SIGN_AREAS = ['降娄', '大梁', '实沉', '鹑首', '鹑火', '鹑尾', '寿星', '大火', '析木', '星纪', '玄枵', '娵訾'] as const;
export const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;
export const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const;
export const MOIRA_HOUSE_NAMES = ['命宫', '财帛', '兄弟', '田宅', '男女', '奴仆', '夫妻', '疾厄', '迁移', '官禄', '福德', '相貌'] as const;

export const PLANET_ORDER = [
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
  'North Node', 'South Node', 'Purple Clouds', 'Dark Moon',
] as const;

export const PLANET_NAMES: Record<string, string> = {
  Sun: '日', Moon: '月', Mercury: '水', Venus: '金', Mars: '火', Jupiter: '木', Saturn: '土',
  'North Node': '罗', 'South Node': '计', 'Purple Clouds': '炁', 'Dark Moon': '孛',
  'Pars Fortuna': '福', Asc: '升', MC: '顶', LifeMasterDeg74: '命度',
};

export const PLANET_IDS_BY_CN: Record<string, string> = Object.fromEntries(
  Object.entries(PLANET_NAMES).map(([id, cn]) => [cn, id]),
);

export const RULERS: Record<string, string> = {
  Aries: 'Mars', Taurus: 'Venus', Gemini: 'Mercury', Cancer: 'Moon', Leo: 'Sun', Virgo: 'Mercury',
  Libra: 'Venus', Scorpio: 'Mars', Sagittarius: 'Jupiter', Capricorn: 'Saturn', Aquarius: 'Saturn', Pisces: 'Jupiter',
};

export const OVERCOMING: Record<string, string> = {
  日: '月', 月: '日', 金: '火', 木: '金', 水: '土', 火: '水', 土: '木',
  炁: '金', 孛: '土', 罗: '水', 计: '木',
};

export const HELPERS: Record<string, string> = { 金: '土', 木: '水', 水: '金', 火: '木', 土: '火' };

export const GOOD_GODS = new Set([
  '禄勋', '文昌', '天喜', '国印', '天德', '天贵', '岁驾', '斗杓', '驿马', '红鸾', '解神',
  '玉贵', '紫微', '华盖', '卦气', '唐符', '天厨',
]);

export const BAD_GODS = new Set([
  '大耗', '剑锋', '飞廉', '病符', '死符', '天雄', '天哭', '天狗', '地耗', '天耗', '阳刃',
  '劫杀', '的杀', '空亡', '天空', '孤辰', '寡宿', '咸池', '亡神', '六害', '血刃',
]);

export const GOD_TRAD_TO_SIMP: Record<string, string> = {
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

export const PLANET_ID_ALIASES: Record<string, string> = {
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

export function filterQizhengPatternDisplay<T extends Pick<QizhengPatternHit, 'moiraLevel' | 'moiraRank'>>(
  hits: T[],
  level: number,
): T[] {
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
  chart?: unknown;
  planets?: readonly unknown[];
  houses?: readonly unknown[];
  params?: unknown;
  shensha?: unknown;
  bazi?: unknown;
  /** Java buildGodHits 同构行，可选；优先级高于 shensha.branchMap。 */
  godHits?: readonly unknown[];
}

// ── 内部模型 ──
export interface MoiraStyleRule {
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

export interface NormalizedPlanet {
  id: string;
  cn: string;
  lon: number | null;
  signIndex: number | null;
  su28: string;
  speed: number | null;
  retrograde: boolean;
}

export interface GodRow {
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

export interface PillarInfo {
  year: string;
  month: string;
  day: string;
  hour: string;
}

export interface FixedStarSu28Entry {
  name?: unknown;
  nameTraditional?: unknown;
  lon?: unknown;
  ra?: unknown;
}

export interface PatternContext {
  planets: Map<string, NormalizedPlanet>;
  byCn: Map<string, NormalizedPlanet>;
  chart: UnknownRecord;
  params: UnknownRecord;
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
  fixedStarSu28: FixedStarSu28Entry[];
  dateText: string;
  timeText: string;
}

export type Tri = boolean | null;
export type Resolved<T> = { ok: true; value: T } | { ok: false; reason: string };
export type TermValue = string | number;

export interface EvalState {
  validRules: Set<string>;
  missing: Set<string>;
}

// ── 小工具 ──
export const wrap = (val: number, size: number) => ((val % size) + size) % size;
export const normalizeDegree = (val: number) => wrap(val, 360);
export const signIndexOf = (lon: number) => wrap(Math.floor(normalizeDegree(lon) / 30), 12);
export const signZi = (idx: number) => SIGN_ZI[wrap(idx, 12)];
export const signLabel = (idx: number) => SIGN_NAMES[wrap(idx, 12)];
export const signArea = (idx: number) => SIGN_AREAS[wrap(idx, 12)];
export const planetName = (id: string | undefined) => (id ? PLANET_NAMES[id] ?? id : '');

export const num = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function ziToSign(zi: string): number {
  return (SIGN_ZI as readonly string[]).indexOf(`${zi ?? ''}`.trim());
}

export function signRulerCn(signIdx: number): string {
  return planetName(RULERS[SIGN_IDS[wrap(signIdx, 12)]]);
}

export function suRuler(su: string): string {
  const s = `${su ?? ''}`.trim().charAt(0);
  if (!s) return '';
  if ('星房虚昴'.includes(s)) return '日';
  if ('张心危毕'.includes(s)) return '月';
  if ('亢牛娄鬼'.includes(s)) return '金';
  if ('角斗奎井'.includes(s)) return '木';
  if ('轸壁参箕'.includes(s)) return '水';
  if ('尾室觜翼'.includes(s)) return '火';
  if ('氐女胃柳'.includes(s)) return '土';
  const trad: Record<string, string> = {
    張: '张', 虛: '虚', 昴: '昴', 畢: '毕', 婁: '娄', 鬼: '鬼', 柳: '柳', 星: '星',
    房: '房', 心: '心', 危: '危', 室: '室', 壁: '壁', 奎: '奎', 井: '井', 角: '角',
    斗: '斗', 牛: '牛', 女: '女', 亢: '亢', 氐: '氐', 尾: '尾', 箕: '箕', 軫: '轸',
    參: '参', 觜: '觜', 翼: '翼', 胃: '胃',
  };
  const simp = trad[s];
  return simp && simp !== s ? suRuler(simp) : '';
}

export function formatGodName(raw: unknown): string {
  if (raw && typeof raw === 'object') return '';
  let val = `${raw ?? ''}`.replace(/\s+/g, '');
  if (!val) return '';
  const cut = Math.min(
    val.indexOf('/') >= 0 ? val.indexOf('/') : Number.POSITIVE_INFINITY,
    val.indexOf('／') >= 0 ? val.indexOf('／') : Number.POSITIVE_INFINITY,
  );
  if (Number.isFinite(cut)) val = val.slice(0, cut);
  if (val === '天乙贵人') return '天贵';
  if (val === '玉堂贵人') return '玉贵';
  return GOD_TRAD_TO_SIMP[val] ?? val;
}

export function splitTop(s: string, sep: string): string[] {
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

export function indexTop(s: string, needle: string): number {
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

export function matchBrace(s: string, start = 0, open = '{', close = '}'): number {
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

export function cleanOuter(expr: string): string {
  let s = `${expr ?? ''}`.trim();
  while (s.startsWith('(') && s.endsWith(')') && matchBrace(s, 0, '(', ')') === s.length - 1) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function stripWrappedBraces(raw: string): string {
  let s = `${raw ?? ''}`.trim();
  if (s.startsWith('{') && s.endsWith('}') && matchBrace(s, 0, '{', '}') === s.length - 1) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function monthOf(ctx: PatternContext): number | null {
  if (!ctx.dateText) return null;
  const parts = ctx.dateText.replace(/\//g, '-').split('-');
  const month = Number.parseInt(parts[1] ?? '', 10);
  return Number.isFinite(month) ? month : null;
}

export function isDay(ctx: PatternContext): boolean | null {
  if (!ctx.timeText) return null;
  const hour = Number.parseInt(ctx.timeText.split(':')[0] ?? '', 10);
  if (!Number.isFinite(hour)) return null;
  return hour >= 6 && hour < 18;
}

export function seasonOf(ctx: PatternContext): '春' | '夏' | '秋' | '冬' | null {
  const month = monthOf(ctx);
  if (month === null) return null;
  if (month === 11 || month === 12 || month === 1) return '冬';
  if (month >= 2 && month <= 4) return '春';
  if (month >= 5 && month <= 7) return '夏';
  if (month >= 8 && month <= 10) return '秋';
  return null;
}

export function nearSignBoundary(lon: number | null): boolean | null {
  if (lon === null) return null;
  const inSign = normalizeDegree(lon) % 30;
  return inSign <= 1 || inSign >= 29;
}

export function nearSuBoundary(lon: number | null, fixedStarSu28: FixedStarSu28Entry[]): boolean | null {
  if (lon === null || !fixedStarSu28.length) return null;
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
