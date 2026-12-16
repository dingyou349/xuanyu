// ============================================================================
// 七政四余 / 果老星宗 核心常量与参数定义 (对齐 PC 星阙端 GuoLao 规范)
// ============================================================================

export const SU28 = '角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸'.split('');
export const SU28_DISTANCE = [11, 10, 18, 5, 8, 15, 9, 24, 8, 12, 10, 20, 15, 14, 11, 13, 13, 9, 15, 1, 10, 31, 4, 17, 9, 18, 17, 13];
const DUZHU_CYCLE = ['木', '金', '土', '日', '月', '火', '水'];
export const SU28_DEGREE_LORD = SU28.map((_, i) => DUZHU_CYCLE[i % 7]);
export const SU28_JIAO_START_MODERN = 203.84;   // 今宿 J2000(+50.29″/年)
export const SU28_JIAO_START_ANCIENT = 199.43;  // 古宿(冻结)
export const EQUATORIAL_TOTAL_DEGREE = 365.25;  // 赤道古度

export const DIZHI = '子丑寅卯辰巳午未申酉戌亥'.split('');
export const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];

// 地支 → [黄道宫(西名·十二次), 宫主曜, 旺曜或'—', 旺度或'']
export const PALACE_LORD: Record<string, [string, string, string, string]> = {
  子: ['宝瓶·玄枵', '土', '—', ''],
  丑: ['摩羯·星纪', '土', '火', '28°'],
  寅: ['射手·析木', '木', '—', ''],
  卯: ['天蝎·大火', '火', '—', ''],
  辰: ['天秤·寿星', '金', '土', '21°'],
  巳: ['处女·鹑尾', '水', '水', '15°'],
  午: ['狮子·鹑火', '日', '—', ''],
  未: ['巨蟹·鹑首', '月', '木', '15°'],
  申: ['双子·实沈', '水', '—', ''],
  酉: ['金牛·大梁', '金', '月', '3°'],
  戌: ['白羊·降娄', '火', '日', '19°'],
  亥: ['双鱼·娵訾', '木', '金', '27°'],
};

// 擢升度数(旺度峰值)派生: 旺曜→{signIndex, deg}
export const EXALT_DEGREE: Record<string, { signIndex: number; deg: number }> = (() => {
  const out: Record<string, { signIndex: number; deg: number }> = {};
  DIZHI.forEach((zhi, zi) => {
    const row = PALACE_LORD[zhi];
    if (!row) return;
    const star = row[2];
    const deg = parseInt(row[3], 10);
    if (!star || star === '—' || !Number.isFinite(deg)) return;
    out[star] = { signIndex: (10 - zi + 12) % 12, deg };
  });
  return out;
})();

// 庙旺七政 7×12(行=曜,列=子..亥)
export const DIGNITY_TABLE: Record<string, string[]> = {
  日: ['陷', '平', '平', '平', '落', '平', '庙', '平', '平', '平', '旺', '平'],
  月: ['平', '陷', '平', '落', '平', '平', '平', '庙', '平', '旺', '平', '平'],
  水: ['平', '平', '陷', '平', '平', '庙', '平', '平', '庙', '平', '平', '陷'],
  金: ['平', '平', '平', '陷', '庙', '落', '平', '平', '平', '庙', '陷', '旺'],
  火: ['平', '旺', '平', '庙', '陷', '平', '平', '落', '平', '陷', '庙', '平'],
  木: ['平', '落', '庙', '平', '平', '陷', '平', '旺', '陷', '平', '平', '庙'],
  土: ['庙', '庙', '平', '平', '旺', '平', '陷', '陷', '平', '平', '落', '平'],
};

// Moira 星辰庙旺（殿垣庙旺乐喜怒）
const SIGN_STATUS_SEQ = ['殿', '垣', '庙', '旺', '乐', '喜', '怒'];
const SIGN_STATUS_RAW: Record<string, string> = {
  日: '午:垣,午:庙,巳:旺,戌:旺,午:乐,辰:乐,寅:喜',
  月: '未:垣,戌:庙,酉:旺,未:乐,卯:喜,亥:喜',
  金: '酉:垣,辰:垣,酉:庙,辰:庙,午:旺,亥:旺,酉:乐,辰:乐,巳:喜,寅:怒',
  木: '寅:垣,亥:垣,亥:庙,未:旺,寅:乐,亥:乐,未:喜,子:怒',
  水: '申:垣,巳:垣,午:庙,申:旺,巳:旺,子:旺,申:乐,巳:乐,辰:喜,戌:怒',
  火: '卯:垣,戌:垣,卯:庙,丑:旺,卯:乐,申:喜,丑:喜,酉:怒',
  土: '丑:垣,子:垣,丑:庙,子:庙,辰:旺,卯:旺,丑:乐,子:乐,午:喜,巳:怒',
  计: '巳:庙,亥:庙,卯:旺,寅:旺,戌:旺,卯:乐,子:喜',
  罗: '午:庙,寅:庙,卯:旺,戌:喜',
  炁: '申:庙,丑:旺,亥:旺,戌:喜',
  孛: '未:庙,巳:旺,寅:旺,子:乐,酉:乐,亥:喜',
};

const SIGN_STATUS_TABLE: Record<string, Record<string, string[]>> = (() => {
  const seqIdx = (s: string) => SIGN_STATUS_SEQ.indexOf(s);
  const out: Record<string, Record<string, string[]>> = {};
  Object.keys(SIGN_STATUS_RAW).forEach((star) => {
    const m: Record<string, string[]> = {};
    SIGN_STATUS_RAW[star].split(',').forEach((pair) => {
      const parts = pair.split(':');
      const zhi = parts[0];
      const st = parts[1];
      if (!zhi || !st) return;
      if (!m[zhi]) m[zhi] = [];
      if (m[zhi].indexOf(st) < 0) m[zhi].push(st);
    });
    Object.keys(m).forEach((zhi) => {
      m[zhi].sort((a, b) => seqIdx(a) - seqIdx(b));
    });
    out[star] = m;
  });
  return out;
})();

export function starDignityStatuses(star: string, zhi: string, atExaltPeak?: boolean): string[] {
  const base = (SIGN_STATUS_TABLE[star] && SIGN_STATUS_TABLE[star][zhi])
    ? SIGN_STATUS_TABLE[star][zhi].slice()
    : [];
  if (atExaltPeak) base.unshift('殿');
  return base;
}

const DIGNITY_BADGE_CHAR: Record<string, string> = {
  '入庙': '庙', '庙': '庙', '入垣': '垣', '垣': '垣',
  '旺': '旺', '得地': '得', '得': '得', '升殿': '殿',
  '陷': '陷', '失': '失', '落': '落', '失垣': '失', '落陷': '陷', '平': '平', '不': '不',
  '乐': '乐', '喜': '喜', '怒': '怒',
};

export function dignityBadgeChar(dignity: string): string {
  const key = `${dignity || ''}`.trim();
  return DIGNITY_BADGE_CHAR[key] || key.slice(0, 1);
}

// Moira 星曜速度状态阈值 (度/日)
const STAR_SPEED_SPEC: Record<string, { stat: number; invisible: number; slow: number; fast: number }> = {
  金: { stat: 0.15, invisible: 3.0, slow: 0.71, fast: 1.245 },
  木: { stat: 0.07, invisible: 3.0, slow: 0.05, fast: 0.23 },
  水: { stat: 0.10, invisible: 3.0, slow: 0.88, fast: 1.50 },
  火: { stat: 0.20, invisible: 3.0, slow: 0.40, fast: 0.70 },
  土: { stat: 0.05, invisible: 3.0, slow: 0.02, fast: 0.13 },
};

const OUTER_SPEED_SPEC: Record<string, { stat: number; slow: number; fast: number }> = {
  天: { stat: 0.004, slow: 0.020, fast: 0.050 },
  海: { stat: 0.003, slow: 0.012, fast: 0.032 },
  冥: { stat: 0.003, slow: 0.012, fast: 0.030 },
};

export function starMotionState(name: string, speed?: number, combust?: boolean): string {
  const sp = Number(speed);
  const spec = STAR_SPEED_SPEC[name] || OUTER_SPEED_SPEC[name];
  if (!Number.isFinite(sp)) {
    return (name === '计' || name === '罗') ? '逆' : '';
  }
  const a = Math.abs(sp);
  const parts: string[] = [];
  if (combust && STAR_SPEED_SPEC[name]) parts.push('伏');
  if (spec && a < spec.stat) {
    parts.push('留');
    return parts.join('·');
  }
  parts.push(sp < -1e-7 ? '逆' : '顺');
  if (spec) {
    if (a < spec.slow) parts.push('迟');
    else if (a > spec.fast) parts.push('速');
  }
  return parts.join('·');
}

export function starCombust(name: string, lon?: number, sunLon?: number): boolean {
  const spec = STAR_SPEED_SPEC[name];
  const l = Number(lon);
  const s = Number(sunLon);
  if (!spec || !Number.isFinite(l) || !Number.isFinite(s)) return false;
  const sep = Math.abs((((l - s) % 360) + 540) % 360 - 180);
  return sep <= spec.invisible;
}

// 十干化曜
export const HUAYAO_A: Record<string, string> = {
  甲: '火', 乙: '月孛', 丙: '木', 丁: '金', 戊: '土',
  己: '太阴', 庚: '水', 辛: '紫炁', 壬: '计都', 癸: '罗睺',
};

export const KUIXING_B: Record<string, string> = {
  甲: '太阴', 乙: '太阳', 丙: '罗睺', 丁: '计都', 戊: '炎',
  己: '金', 庚: '水', 辛: '月孛', 壬: '紫炁', 癸: '木',
};

export const SHIHUA_ORDER: [string, string, string][] = [
  ['天禄', '官禄', '化禄'], ['天暗', '相貌', ''], ['天福', '财/福德/迁移', ''],
  ['天耗', '兄弟', ''], ['天荫', '妻妾', ''], ['天贵', '男女', '化科'],
  ['天刑', '奴仆', '化忌'], ['天印', '田宅', ''], ['天囚', '疾厄', ''], ['天权', '命宫', '化权'],
];

export const TEN_GOD_ORG = ['天禄', '天暗', '天福', '天耗', '天荫', '天贵', '天嗣', '天刑', '天印', '天囚', '天权'];
export const TEN_GOD_ALT = ['比肩', '劫财', '食神', '伤官', '偏财', '正财', '七杀', '正官', '偏印', '正印'];

export const YEAR_STAR_BY_STEM: Record<string, string> = {
  甲: '火', 乙: '孛', 丙: '木', 丁: '金', 戊: '土',
  己: '月', 庚: '水', 辛: '炁', 壬: '计', 癸: '罗',
};

// 四余每日平行度与周期
export const SIYU_DAILY_RATE: Record<string, number> = { 罗睺: -0.05296, 计都: -0.05296, 月孛: 0.11137, 紫炁: 0.03520 };
export const SIYU_PERIOD_YEAR: Record<string, number> = { 罗睺: 18.61, 计都: 18.61, 月孛: 8.85, 紫炁: 28.0 };
export const SIYU_WUXING: Record<string, string> = { 罗睺: '火', 计都: '土', 月孛: '水', 紫炁: '木' };

// 洞微大限各宫年数 (命宫顺行)
export const DONGWEI_PALACE_YEARS: [string, number][] = [
  ['命宫', 15], ['相貌', 10], ['福德', 11], ['官禄', 15], ['迁移', 8], ['妻妾', 11],
  ['奴仆', 4.5], ['男女', 4.5], ['田宅', 4.5], ['财帛', 5], ['兄弟', 5], ['疾厄', 7],
];

// 宿度制选项
export const SU28_MODE_GROUPS = [
  {
    header: '黄仪（黄道）',
    options: [
      { value: 2, label: '回归今宿' },
      { value: 3, label: '回归古制开禧' },
      { value: 4, label: '恒星制' },
      { value: 6, label: '授时历古法' },
    ],
  },
  {
    header: '赤仪（赤道）',
    options: [
      { value: 0, label: '荀爽距星(19年测)', shortLabel: '荀爽距星' },
      { value: 1, label: '斗柄定房法' },
      { value: 5, label: '恒星制·现代天赤' },
      { value: 7, label: '赤道回归(元明)' },
      { value: 8, label: '赤道回归(实时)' },
    ],
  },
];

export const SU28_MODE_LABEL: Record<number, string> = SU28_MODE_GROUPS.reduce((acc, g) => {
  g.options.forEach((o) => { acc[o.value] = o.label; });
  return acc;
}, {} as Record<number, string>);

/**
 * 契约 `qizheng.mansions` 只提供「今制/古制」两套真实宿界。
 * 只有宿度制「回归今宿(2)」「回归古制开禧(3)」能按 label 精确匹配；
 * 其余档位（恒星制/赤道制等）在契约中**没有**对应真值，必须显示未取数。
 */
const CONTRACT_MANSION_SYSTEM_BY_SU28_MODE: Record<number, '今制' | '古制'> = {
  2: '今制',
  3: '古制',
};

export function contractMansionSystemLabel(mode: unknown): '今制' | '古制' | null {
  if (mode === undefined || mode === null || mode === '') return null;
  return CONTRACT_MANSION_SYSTEM_BY_SU28_MODE[Number(mode)] ?? null;
}

export const LIFE_MODE_OPTIONS = [
  { value: 'asc', label: '占星上升(默认)', shortLabel: '占星上升' },
  { value: 'yumao', label: '日出安命' },
  { value: 'gumao', label: '遇卯安命(古法)', shortLabel: '遇卯安命' },
  { value: 'cotrans', label: '赤黄转换' },
];

export const BODY_MODE_OPTIONS = [
  { value: 'taiyin', label: '太阴落宫(果老)', shortLabel: '太阴落宫' },
  { value: 'youjin', label: '逢酉(琴堂)' },
];

const GUOLAO_DIZHI_LIST = '子丑寅卯辰巳午未申酉戌亥'.split('');
export const LIFE_CUSTOM_ZHI_OPTIONS = GUOLAO_DIZHI_LIST.map((z) => ({ value: z, label: `自定命宫·${z}` }));
export const BODY_CUSTOM_ZHI_OPTIONS = GUOLAO_DIZHI_LIST.map((z) => ({ value: z, label: `自定身宫·${z}` }));

export const LIFE_MASTER_MODE_OPTIONS = [
  { value: 'gong', label: '宫主(默认)' },
  { value: 'du', label: '度主' },
  { value: 'dudegrade', label: '贬宫主专度主' },
];

export const TRUE_SOLAR_TIME_OPTIONS = [
  { value: 'true', label: '真太阳时(经度+均时差)', shortLabel: '真太阳时' },
  { value: 'mean', label: '平太阳时(仅经度)', shortLabel: '平太阳时' },
  { value: 'off', label: '钟表时' },
];

export const NODE_TYPE_OPTIONS = [
  { value: 'mean', label: '平交点' },
  { value: 'true', label: '真交点' },
];

export const LILITH_TYPE_OPTIONS = [
  { value: 'mean', label: '平远地点' },
  { value: 'true', label: '真远地点' },
];

export const MINOR_LIMIT_TYPE_OPTIONS = [
  { value: 'minor', label: '小限' },
  { value: 'month', label: '月限' },
  { value: 'tong', label: '童限' },
  { value: 'dongwei', label: '洞微大限' },
];

export const TONGXIAN_BASE_OPTIONS = [
  { value: 'tong10', label: '通行十年(默认)' },
  { value: 'gu9', label: '古九岁' },
  { value: 'xu11', label: '虚十一·早不过11岁' },
];

export const SCHOOL_PRESET_OPTIONS = [
  { value: 'custom', label: '自定', disabled: true },
  { value: 'qintang', label: '琴堂五星' },
  { value: 'guolao', label: '果老星宗' },
  { value: 'tianguan', label: '天官/耶律' },
  { value: 'huujiao', label: '弧角天星' },
];

export const QIZHENG_CHART_STYLES = [
  { value: 'moira', label: 'Moira 圆盘' },
  { value: 'classic', label: '经典原盘' },
  { value: 'pick', label: '天星择日' },
  { value: 'qizhengkin', label: '坚七政' },
];

export const GUOLAO_SCHOOL_PRESETS: Record<string, Record<string, string | number>> = {
  qintang: { guolaoLifeMode: 'yumao', guolaoBodyMode: 'youjin', guolaoTrueSolarTime: 'mean', doubingSu28: 2, lifeMasterMode: 'gong', minorLimitType: '' },
  guolao: { guolaoLifeMode: 'yumao', guolaoBodyMode: 'taiyin', guolaoTrueSolarTime: 'true', doubingSu28: 2, lifeMasterMode: 'dudegrade', minorLimitType: 'dongwei' },
  tianguan: { guolaoLifeMode: 'cotrans', guolaoBodyMode: 'taiyin', guolaoNodeType: 'true', guolaoTrueSolarTime: 'true', doubingSu28: 2, lifeMasterMode: 'du', minorLimitType: '' },
  huujiao: { guolaoLifeMode: 'asc', guolaoBodyMode: 'taiyin', guolaoNodeType: 'true', guolaoTrueSolarTime: 'true', doubingSu28: 5, lifeMasterMode: 'gong', minorLimitType: '' },
};

export function matchingGuolaoSchoolPreset(fields: Record<string, unknown>): string {
  return Object.keys(GUOLAO_SCHOOL_PRESETS).find(key => Object.entries(GUOLAO_SCHOOL_PRESETS[key])
    .every(([name, value]) => String(fields[name]) === String(value))) ?? 'custom';
}

export const TUIBIAN_METHOD_OPTIONS = [
  { value: 'jiyuan', label: '纪元闭式（默认）' },
  { value: 'jintui', label: '进退法（大衍）' },
  { value: 'huiyuan', label: '会圆术（授时）' },
];
export const GUFA_PRECESS_OPTIONS = [
  { value: 0, label: '钉死元时（默认）' },
  { value: 1, label: '随岁差东移' },
];
export const EQ_TROPICAL_ANCHOR_OPTIONS = [
  { value: 'dongzhi', label: '牛前 · 冬至 270°（默认）' },
  { value: 'chunfen', label: '春分 · 壁 2.3°' },
];

// 分宫制 (Placidus, Koch, 等)
export const HSYS_OPTIONS: [string, string][] = [
  ['P', '普拉西德 (Placidus)'],
  ['K', '柯氏 (Koch)'],
  ['O', '波菲利 (Porphyrius)'],
  ['R', '雷吉奥蒙塔努斯 (Regiomontanus)'],
  ['C', '坎帕努斯 (Campanus)'],
  ['A', '等宫制 (Equal)'],
  ['V', '韦罗 (Vehlow)'],
  ['X', '中天 (Meridian)'],
  ['H', '地平 (Horizontal)'],
  ['T', '顶心 (Topocentric)'],
  ['B', '阿尔卡比特 (Alcabitius)'],
];
const HSYS_NAME: Record<string, string> = HSYS_OPTIONS.reduce((acc, [v, l]) => {
  acc[v] = l;
  return acc;
}, {} as Record<string, string>);
export function hsysDisplayName(code: string): string {
  return HSYS_NAME[code] || HSYS_NAME.P || 'Placidus';
}

// 星曜定义表 (顺序：日 月 金 木 水 火 土 计 罗 炁 孛 天 海 冥 升 顶)
export interface PlanetDef {
  id: string;
  label: string;
  fullName: string;
  type: 'seven' | 'four' | 'outer' | 'angle';
  defaultElement: string;
}

export const MOIRA_PLANET_DEFS: PlanetDef[] = [
  { id: 'Sun', label: '日', fullName: '太阳', type: 'seven', defaultElement: '日' },
  { id: 'Moon', label: '月', fullName: '太阴', type: 'seven', defaultElement: '月' },
  { id: 'Venus', label: '金', fullName: '金星', type: 'seven', defaultElement: '金' },
  { id: 'Jupiter', label: '木', fullName: '木星', type: 'seven', defaultElement: '木' },
  { id: 'Mercury', label: '水', fullName: '水星', type: 'seven', defaultElement: '水' },
  { id: 'Mars', label: '火', fullName: '火星', type: 'seven', defaultElement: '火' },
  { id: 'Saturn', label: '土', fullName: '土星', type: 'seven', defaultElement: '土' },
  { id: 'Ketu', label: '计', fullName: '计都', type: 'four', defaultElement: '土' },
  { id: 'Rahu', label: '罗', fullName: '罗睺', type: 'four', defaultElement: '火' },
  { id: 'PurpleClouds', label: '炁', fullName: '紫炁', type: 'four', defaultElement: '木' },
  { id: 'DarkMoon', label: '孛', fullName: '月孛', type: 'four', defaultElement: '水' },
  { id: 'Uranus', label: '天', fullName: '天王星', type: 'outer', defaultElement: '天' },
  { id: 'Neptune', label: '海', fullName: '海王星', type: 'outer', defaultElement: '海' },
  { id: 'Pluto', label: '冥', fullName: '冥王星', type: 'outer', defaultElement: '冥' },
  { id: 'Asc', label: '升', fullName: '命度上升', type: 'angle', defaultElement: '升' },
  { id: 'MC', label: '顶', fullName: '天顶中天', type: 'angle', defaultElement: '顶' },
];

const PLANET_ORDER = MOIRA_PLANET_DEFS;

// 相位定义
export interface AspectDef {
  key: string;
  angle: number;
  orb: number;
  color: string;
  dash: string;
  alt?: number;
}

export const MOIRA_ASPECT_DEFS: AspectDef[] = [
  { key: '會', angle: 0, orb: 12, color: 'var(--qizheng-aspect-conjunction, var(--xy-chart-aspect-0))', dash: '5 3' },
  { key: '衝', angle: 180, orb: 6, color: 'var(--qizheng-aspect-opposition, var(--xy-chart-aspect-180))', dash: '8 3 2 3' },
  { key: '刑', angle: 90, orb: 3, color: 'var(--qizheng-aspect-square, var(--xy-chart-aspect-90))', dash: '' },
  { key: '合', angle: 120, orb: 4, color: 'var(--qizheng-aspect-trine, var(--xy-chart-aspect-120))', dash: '10 4' },
  { key: '半合', angle: 60, orb: 2, color: 'var(--qizheng-aspect-sextile, var(--xy-chart-aspect-60))', dash: '2 3' },
  { key: '半刑', angle: 45, alt: 135, orb: 1.5, color: 'var(--qizheng-aspect-semisquare, var(--xy-chart-aspect-45))', dash: '2 3' },
  { key: '四合', angle: 30, alt: 150, orb: 1, color: 'var(--qizheng-aspect-semisextile, var(--xy-chart-aspect-30))', dash: '2 3' },
];
export const GUOLAO_ALL_ASPECTS = ['會', '衝', '刑', '合', '半合', '半刑', '四合'];
export const MOIRA_DEFAULT_ASPECTS = ['會', '衝', '刑', '合', '半合'];

// 神煞排布次序
export const MOIRA_BIRTH_GOD_ORDER = [
  '劫杀', '文昌', '禄勋', '大耗', '月杀', '咸池', '唐符', '天厨', '伏尸', '三刑',
  '勾神', '蓦越', '黄幡', '的杀', '孤辰', '天喜', '注受', '剑锋', '飞廉', '病符',
  '紫微', '华盖', '天贵', '六害', '孤虚', '游奕', '年符', '死符', '地雌', '卷舌',
  '绞杀', '天德', '贯索', '亡神', '国印', '岁殿', '卦气', '空亡', '豹尾', '擎天',
  '天空', '大杀', '天厄', '月廉', '天雄', '天哭', '天狗', '地耗', '月符', '披头',
  '红鸾', '岁驾', '小耗', '寡宿', '飞刃', '天耗', '斗杓', '驿马', '阳刃', '阑干',
  '玉贵', '血刃', '浮沉', '解神'
];

export const MOIRA_TRANSIT_GOD_ORDER = [
  '岁驾', '天空', '地雌', '贯索', '五鬼', '死符', '大耗', '天厄', '天雄', '大杀',
  '卷舌', '天德', '天狗', '蓦越', '亡神', '天喜', '披头', '血刃', '解神', '天哭',
  '地解', '劫杀', '的杀', '红鸾', '驿马', '游奕', '擎天', '黄幡', '豹尾', '天厨',
  '三刑', '六害', '咸池', '阳刃', '禄勋', '天贵'
];

// 十二宫与黄道星座对照
export const HOUSE_BRANCH = ['命宫', '财帛', '兄弟', '田宅', '男女', '奴仆', '夫妻', '疾厄', '迁移', '官禄', '福德', '相貌'];
export const SIGN_NAMES = ['白羊', '金牛', '双子', '巨蟹', '狮子', '处女', '天秤', '天蝎', '射手', '摩羯', '水瓶', '双鱼'];
export const TWELVE_SIGNS = ['酉', '申', '未', '午', '巳', '辰', '卯', '寅', '丑', '子', '亥', '戌'];
export const RING1 = ['金酉', '水申', '月未', '日午', '水巳', '金辰', '火卯', '木寅', '土丑', '土子', '木亥', '火戌'];
export const HALF_STELLAR = ['娄', '胃', '昴', '毕', '觜', '参', '井', '鬼', '柳', '星', '张', '翼', '轸', '角', '亢', '氐', '房', '心', '尾', '箕', '斗', '牛', '女', '虚', '危', '室', '壁', '奎'];
export const FULL_STELLAR = ['娄金', '胃土', '昴日', '毕月', '觜火', '参水', '井木', '鬼金', '柳土', '星日', '张月', '翼火', '轸水', '角木', '亢金', '氐土', '房日', '心月', '尾火', '箕水', '斗木', '牛金', '女土', '虚日', '危月', '室火', '壁水', '奎木'];

// 样式模式
const GUOLAO_CHART_STYLE_MOIRA = 'moira';
const GUOLAO_CHART_STYLE_CLASSIC = 'classic';
const GUOLAO_CHART_STYLE_PICK = 'pick';
const GUOLAO_CHART_STYLE_QIZHENG = 'qizhengkin';
