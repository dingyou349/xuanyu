// 星运（Direction / Predictive Astrology）核心常量与配置清单（共 33 项推运技法）
// 对齐主限、流派预设与古典推运参数体系

import { UNICODE_FALLBACK } from "../renderers/astro/astroConstants";

export interface TechniqueMeta {
  key: string;
  name: string;
  altName?: string;
  category: 'core' | 'cycle' | 'return' | 'classical';
  icon: string;
  badge?: string;
  desc: string;
}

export const DIRECTION_TECHNIQUES: TechniqueMeta[] = [
  { key: 'jaynesprog', name: '赤纬推运', category: 'classical', icon: '📐', desc: '赤纬平行与反平行进展' },
  { key: 'vedicprog', name: '恒星推运', category: 'classical', icon: '✨', desc: '恒星黄道与二十七宿向运' },
  { key: 'progressions', name: '推运', altName: '次限推运', category: 'cycle', icon: '⏱️', desc: '一日代一年的次限推进' },
  { key: 'primarydirect', name: '主限法', altName: '主限向运 / 主照法', category: 'core', icon: '🎯', badge: '核心', desc: '赤道与赤经半弧主限向运' },
  { key: 'distributions', name: '界推运', altName: '界运法', category: 'core', icon: '🏛️', desc: '界分主星与分配星流年' },
  { key: 'agepoint', name: '年龄推进点', altName: '胡伯生活点', category: 'cycle', icon: '📍', desc: '胡伯学派生活点年龄轮动' },
  { key: 'ephemeris', name: '星历', category: 'cycle', icon: '📜', desc: '长周期高精度天文星历' },
  { key: 'returntimeline', name: '回归轴', category: 'return', icon: '📈', desc: '各大行星回归周期时间轴' },
  { key: 'primarydirchart', name: '主限法盘', altName: '太阳法盘', category: 'core', icon: '☸️', desc: '主限弧投影双圈星盘' },
  { key: 'primarydirsphere', name: '主限天球', altName: '主限大球', category: 'core', icon: '🌐', desc: '天球与地平赤道3D空间解析' },
  { key: 'persiandirected', name: '波斯向运', category: 'classical', icon: '🏺', desc: '中世纪波斯阿拉伯向运法' },
  { key: 'planetaryarc', name: '行星弧', category: 'cycle', icon: '🪐', desc: '各大行星象征度数弧推进' },
  { key: 'profection', name: '小限法', category: 'core', icon: '🔄', badge: '古典', desc: '希腊化一年一宫十二命限' },
  { key: 'solararc', name: '太阳弧', category: 'cycle', icon: '☀️', desc: '太阳每日赤经弧统领群星' },
  { key: 'solarreturn', name: '太阳返照', altName: '太阳弧图', category: 'return', icon: '🌞', desc: '太阳重返本命黄经返照盘' },
  { key: 'lunarreturn', name: '月亮返照', category: 'return', icon: '🌙', desc: '月亮重返本命月运返照盘' },
  { key: 'givenyear', name: '流年法', altName: '行运法', category: 'cycle', icon: '🌌', desc: '指定年份实时行运盘与本命' },
  { key: 'firdaria', name: '法达星限', altName: '达法人星限', category: 'core', icon: '⏳', badge: '古典', desc: '波斯法达大限与子限轮值' },
  { key: 'decennials', name: '十年大运', category: 'classical', icon: '🔟', desc: '瓦伦斯古典十年大运主辅星' },
  { key: 'zodialrelease', name: '黄道星释', category: 'core', icon: '⚡', badge: '希腊', desc: '福点精神点释放大运高峰年' },
  { key: 'planetaryages', name: '行星年龄', category: 'classical', icon: '👶', desc: '人生七阶段主宰行星时钟' },
  { key: 'yearsystem129', name: '129年系统', category: 'classical', icon: '♾️', desc: '古典七曜与129年年限体系' },
  { key: 'balbillus', name: '巴尔比卢斯法', altName: 'Balbillus', category: 'classical', icon: '👑', desc: '罗马占星家巴尔比卢斯技法' },
  { key: 'triplicityrulers', name: '三分主星', category: 'classical', icon: '🔺', desc: '风火水土三合局三元限运' },
  { key: 'keypoints', name: '数字相位', category: 'classical', icon: '🔢', desc: '谐波与泛音度数数字相位点' },
  { key: 'lunationphase', name: '月相推运', category: 'cycle', icon: '🌗', desc: '次限日月差按星历推算，八月相45°逐期推运' },
  { key: 'prenatalsyzygy', name: '产前朔望', category: 'classical', icon: '🌑', desc: '瑞士星历回溯出生前最后朔望交点与命主取度' },
  { key: 'extrareturns', name: '多重回归', category: 'return', icon: '🪐', desc: '土星木星真月交精确返照与逆行三过' },
  { key: 'neroman', name: '演进推运', category: 'classical', icon: '⏳', desc: 'Néroman 对数弧演进' },
  { key: 'bezzafigure', name: '推运图', category: 'classical', icon: '☸️', desc: 'Bezza 真太阳弧与世俗时位' },
  { key: 'jayprofection', name: '周日小限', category: 'classical', icon: '🔄', desc: 'Jay 周日运动一年一宫' },
  { key: 'michon', name: '双黄道', category: 'classical', icon: '☸️', desc: '回归与恒星黄道叠合及守护星谐波族' },
  { key: 'timelords', name: '时主轮转', category: 'classical', icon: '◷', desc: '轮主、轨主与时主事件表' },
];

export const TECHNIQUE_CATEGORIES = [
  { key: 'core', label: '核心主限与法达' },
  { key: 'cycle', label: '周期推运与流年' },
  { key: 'return', label: '回归与返照' },
  { key: 'classical', label: '古典专题推运' },
] as const;

export const TECHNIQUE_CATEGORY_LABELS: Record<TechniqueMeta['category'], string> = {
  core: '核心主限与法达',
  cycle: '周期推运与流年',
  return: '回归与返照',
  classical: '古典专题推运',
};

const PRIORITY_DIRECTION_ORDER = [
  'primarydirect',
  'givenyear',
  'solarreturn',
  'lunarreturn',
  'profection',
  'firdaria',
  'progressions',
] as const;

const PRIORITY_DIRECTION_SET = new Set<string>(PRIORITY_DIRECTION_ORDER);

/** 平铺展示用的全量 33 项有序清单：主限法居首，紧接 6 项高频常用技法，其余按经典逻辑顺排（时主轮转压尾）。 */
export const ORDERED_DIRECTION_TECHNIQUES: TechniqueMeta[] = [
  ...PRIORITY_DIRECTION_ORDER.map((key) =>
    DIRECTION_TECHNIQUES.find((t) => t.key === key),
  ).filter((item): item is TechniqueMeta => Boolean(item)),
  ...TECHNIQUE_CATEGORIES.flatMap((cat) =>
    DIRECTION_TECHNIQUES.filter(
      (t) => t.category === cat.key && !PRIORITY_DIRECTION_SET.has(t.key),
    ),
  ),
];

// ── 主限法流派预设 (与 PC pdSchoolPresets.js 严格对齐) ──
export const PD_SCHOOL_PRESET_CUSTOM = 'custom';
const PD_SCHOOL_PRESET_DEFAULT = 'horosa';

export interface PdPresetConfig {
  label: string;
  pdProjection: string;
  pdFrame: string;
  pdtype: number;
  pdDirect: number;
  pdConverse: number;
  pdTimeKey: string;
  pdFramework: string;
  pdParallel: number;
  pdPromAspectLat?: number;
}

export const PD_SCHOOL_PRESETS: Record<string, PdPresetConfig> = {
  horosa: {
    // 参数取参考实现的原版预设，标签只写「经典(默认)」，不出现参考端品牌名。
    label: '经典(默认)',
    pdProjection: 'ptolemy',
    pdFrame: 'alcabitius',
    pdtype: 0,
    pdDirect: 1,
    pdConverse: 1,
    pdTimeKey: 'Ptolemy',
    pdFramework: 'aspect',
    pdParallel: 0,
  },
  hellenistic: {
    label: '希腊化',
    pdProjection: 'ptolemy',
    pdFrame: 'wholesign',
    pdtype: 0,
    pdDirect: 1,
    pdConverse: 0,
    pdTimeKey: 'Ptolemy',
    pdFramework: 'aspect',
    pdParallel: 0,
  },
  lilly_morin: {
    label: '中世纪',
    pdProjection: 'regiomontanus',
    pdFrame: 'regiomontanus',
    pdtype: 0,
    pdDirect: 1,
    pdConverse: 1,
    pdTimeKey: 'Naibod',
    pdFramework: 'aspect',
    pdParallel: 0,
  },
  placidian: {
    label: '半弧现代',
    pdProjection: 'placidus',
    pdFrame: 'placidus',
    pdtype: 0,
    pdDirect: 1,
    pdConverse: 1,
    pdTimeKey: 'Naibod',
    pdFramework: 'aspect',
    pdParallel: 1,
  },
  topocentric: {
    label: '地形派',
    pdProjection: 'topocentric',
    pdFrame: 'topocentric',
    pdtype: 0,
    pdDirect: 1,
    pdConverse: 1,
    pdTimeKey: 'Naibod',
    pdFramework: 'aspect',
    pdParallel: 1,
  },
  zodiacal: {
    label: '纯黄道古法',
    pdProjection: 'zodiacal',
    pdFrame: 'equal',
    pdtype: 0,
    pdDirect: 1,
    pdConverse: 0,
    pdTimeKey: 'Ptolemy',
    pdFramework: 'aspect',
    pdParallel: 0,
  },
  gouchon: {
    label: 'Gouchon',
    pdProjection: 'regiomontanus',
    pdFrame: 'regiomontanus',
    pdtype: 0,
    pdDirect: 1,
    pdConverse: 1,
    pdTimeKey: 'TrueSolarArc',
    pdFramework: 'aspect',
    pdParallel: 0,
    pdPromAspectLat: 1,
  },
};

export const PD_SCHOOL_PRESET_OPTIONS = [
  ...Object.keys(PD_SCHOOL_PRESETS).map((k) => ({ value: k, label: PD_SCHOOL_PRESETS[k].label })),
  { value: PD_SCHOOL_PRESET_CUSTOM, label: '自定' },
];

export function pdPresetOf(cfg: {
  pdProjection?: string;
  pdFrame?: string;
  pdtype?: number;
  pdDirect?: number;
  pdConverse?: number;
  pdTimeKey?: string;
  pdFramework?: string;
  pdParallel?: number;
  pdPromAspectLat?: number;
}): string {
  const proj = cfg.pdProjection || 'ptolemy';
  const frame = cfg.pdFrame || 'alcabitius';
  const t = [0,1,2,3,4].includes(Number(cfg.pdtype)) ? Number(cfg.pdtype) : 0;
  const dir = cfg.pdDirect === 0 ? 0 : 1;
  const conv = cfg.pdConverse === 1 ? 1 : 0;
  const key = cfg.pdTimeKey || 'Ptolemy';
  const fw = cfg.pdFramework || 'aspect';
  const par = cfg.pdParallel === 1 ? 1 : 0;
  const hit = Object.keys(PD_SCHOOL_PRESETS).find((k) => {
    const p = PD_SCHOOL_PRESETS[k];
    return (
      p.pdProjection === proj &&
      p.pdFrame === frame &&
      Number(p.pdtype) === t &&
      Number(p.pdDirect) === dir &&
      Number(p.pdConverse) === conv &&
      p.pdTimeKey === key &&
      p.pdFramework === fw &&
      Number(p.pdParallel) === par &&
      Number(p.pdPromAspectLat ?? 0) === Number(cfg.pdPromAspectLat ?? 0)
    );
  });
  return hit || PD_SCHOOL_PRESET_CUSTOM;
}

// ── 弧算法白名单与显示名 (与 PC primaryDirectionSync.js 一致) ──
// 原版顺序逐项照抄:ptolemy → … → horosa_legacy → placidus_under_pole
// (端口曾把 placidus_under_pole 前插到 zodiacal 之后,已回退到与原版同序)。
export const SUPPORTED_PD_PROJECTIONS = [
  'ptolemy',
  'placidus',
  'regiomontanus',
  'campanus',
  'topocentric',
  'zodiacal',
  'ra_direct',
  'in_zodiaco_lon',
  'in_zodiaco_abs',
  'horosa_legacy',
  'placidus_under_pole',
  'morinus',
  'horizontal',
  'koch',
];

export const PD_PROJECTION_LABELS: Record<string, string> = {
  ptolemy: 'Ptolemy（半弧）',
  placidus: 'Placidus（半弧严密）',
  regiomontanus: 'Regiomontanus',
  campanus: 'Campanus',
  topocentric: 'Topocentric',
  zodiacal: '纯黄道（斜升差）',
  // 原版 label 逐字对齐 primaryDirectionSync.js。
  placidus_under_pole: 'Placidus under-pole（极下法）',
  morinus: 'Morinus（黄极圈）',
  horizontal: 'Horizontal（地平经圈）',
  koch: 'Koch（出生地）',
  ra_direct: '赤经直推',
  in_zodiaco_lon: '沿黄道推运（Along Ecliptic）',
  in_zodiaco_abs: '琼斯法（Edmund Jones）',
  horosa_legacy: '古典原法',
};

// ── 盘面宫制 (与 PC primaryDirectionSync.js 一致) ──
export const SUPPORTED_PD_FRAMES = [
  'alcabitius',
  'placidus',
  'regiomontanus',
  'campanus',
  'topocentric',
  'meridian',
  'porphyry',
  'equal',
  'wholesign',
  'morinus',
  'koch',
  'equal_hour_circle',
];

export const PD_FRAME_LABELS: Record<string, string> = {
  alcabitius: 'Alcabitius',
  placidus: 'Placidus',
  regiomontanus: 'Regiomontanus',
  campanus: 'Campanus',
  topocentric: 'Topocentric',
  meridian: 'Meridian',
  porphyry: 'Porphyry',
  equal: 'Equal（等宫）',
  wholesign: 'Whole Sign（整宫）',
  morinus: 'Morinus',
  koch: 'Koch',
  equal_hour_circle: 'Equal（时圈）',
};

// ── 弧度键值 (时间换算钥匙) ──
// 表格、日期盘与 AI 使用同一份钥匙和标签。
export {SUPPORTED_PD_TIME_KEYS, PD_TIME_KEY_LABELS} from '../ai/original/astro/primaryDirectionSync';

// ── 扩展选项 ──
export const PD_SIGNIFICATOR_OPTIONS = [
  { value: 'Desc', label: '下降 DSC' },
  { value: 'IC', label: '天底 IC' },
  { value: 'Syzygy', label: '产前朔望' },
  { value: 'Spirit', label: '精神点' },
  { value: 'Cusps', label: '中间宫始点' },
  { value: 'Stars', label: '恒星（王星+比尼）' },
  { value: 'Lots', label: '阿拉伯点（全目录）' },
];

export const PD_PROMISSOR_TYPE_OPTIONS = [
  { value: 'cusps', label: '宫始点' },
  { value: 'stars', label: '恒星' },
  { value: 'lots', label: '阿拉伯点' },
];

export const PD_OPTIONAL_COLUMNS = [
  { key: 'dc', title: '顺/逆', core: true },
  { key: 'age', title: '年龄', core: true },
  { key: 'orb', title: '影响期', core: false },
  { key: 'pole', title: '极点 Pole', core: false },
];

export const PD_ASPECT_GLYPHS: Record<number, string> = {
  0: '☌',
  60: '✶',
  90: '□',
  120: '△',
  180: '☍',
};

export const CELESTIAL_SYMBOLS: Record<string, string> = {
  Sun: '☉',
  Moon: '☽',
  Mercury: '☿',
  Venus: '♀',
  Mars: '♂',
  Jupiter: '♃',
  Saturn: '♄',
  Uranus: '♅',
  Neptune: '♆',
  Pluto: '♇',
  'North Node': '☊',
  'South Node': '☋',
  'Pars Fortuna': '⊗',
  Asc: 'ASC',
  Desc: 'DSC',
  MC: 'MC',
  IC: 'IC',
  Vertex: 'Vx',
  Antivertex: '反宿命点',
  Syzygy: '朔望',
  Spirit: '精神',
  ...UNICODE_FALLBACK.signs,
};

export const CELESTIAL_NAMES_CN: Record<string, string> = {
  Sun: '太阳',
  Moon: '月亮',
  Mercury: '水星',
  Venus: '金星',
  Mars: '火星',
  Jupiter: '木星',
  Saturn: '土星',
  Uranus: '天王星',
  Neptune: '海王星',
  Pluto: '冥王星',
  'North Node': '北交点',
  'South Node': '南交点',
  'Pars Fortuna': '福点',
  'Dark Moon': '暗月',
  'Purple Clouds': '紫气',
  Asc: '上升点',
  Desc: '下降点',
  MC: '天顶',
  IC: '天底',
  Vertex: '宿命点',
  Antivertex: '反宿命点',
  Syzygy: '产前朔望',
  Spirit: '精神点',
};

export function getCelestialGlyph(id: string): string {
  return CELESTIAL_SYMBOLS[id] || id;
}

export function getCelestialName(id: string): string {
  return CELESTIAL_NAMES_CN[id] || id;
}

export function formatDegree(degValue: number | string): string {
  const num = Number(degValue);
  if (Number.isNaN(num)) return `${degValue || ''}`.trim();
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  let d = Math.floor(abs);
  let m = Math.round((abs - d) * 60);
  if (m >= 60) {
    d += 1;
    m = 0;
  }
  return `${sign}${d}度${m}分`;
}

/** The reference's Horosa legacy column uses its older DMS splitter. */
export function formatLegacyDegree(degValue: number | string): string {
  const text=String(degValue).toLowerCase();
  let value=Number.parseFloat(text);
  let degrees=Number.parseInt(text,10);
  if(!Number.isFinite(value)||!Number.isFinite(degrees))return formatDegree(degValue);
  const negative=value<0;
  if(negative){value=Math.abs(value);degrees=Math.abs(degrees);}
  const parts=text.split('e');
  if(parts.length===2&&Number.parseInt(parts[1],10)<0){degrees=0;value=0;}
  const minute=(value-degrees)*60;
  let minutes=Math.floor(minute);
  if(Math.round((minute-minutes)*60)===60)minutes++;
  if(minutes===60){degrees++;minutes=0;}
  if(negative)degrees=0-degrees;
  return `${degrees}度${minutes}分`;
}
