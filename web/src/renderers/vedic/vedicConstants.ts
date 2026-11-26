// Horosa · Indian Astrology (Jyotish / Vedic) Constants & Config

import { ZODIAC_SIGNS } from "../astro/astroConstants";
import { INDIA_GRAHA_CN_NAMES } from '../../platform/india/indiaPlanetNames';

export interface VedicSelectOption {
  value: string | number;
  label: string;
  shortLabel?: string;
  group?: string;
  desc?: string;
}

export const SIGN_NAMES: Record<number, string> = Object.fromEntries(
  ZODIAC_SIGNS.map((sign, index) => [index + 1, `${sign.zh}座`]),
);
export const SIGN_EN_NAMES: Record<number, string> = Object.fromEntries(
  ZODIAC_SIGNS.map((sign, index) => [index + 1, sign.id]),
);

export const INDIA_PLANET_LABELS: Record<string, string> = {
  Sun: 'Su',
  Moon: 'Mo',
  Mercury: 'Me',
  Venus: 'Ve',
  Mars: 'Ma',
  Jupiter: 'Ju',
  Saturn: 'Sa',
  'North Node': 'Ra',
  'South Node': 'Ke',
  Uranus: 'Ur',
  Neptune: 'Ne',
  Pluto: 'Pl',
  Chiron: 'Ch',
  Ascendant: 'As',
  Asc: 'As',
  Descendant: 'Ds',
  Desc: 'Ds',
  Midheaven: 'MC',
  MC: 'MC',
  IC: 'IC',
  Pars_Fortuna: '福点',
  'Pars Fortuna': '福点',
  ParsFortuna: '福点',
  LotOfFortune: '福点',
};

export const INDIA_PLANET_CN_NAMES: Record<string, string> = {
  ...INDIA_GRAHA_CN_NAMES,
  Uranus: '天王星',
  Neptune: '海王星',
  Pluto: '冥王星',
  Ascendant: '上升',
  Asc: '上升',
  Midheaven: '天顶',
  MC: '天顶',
  Pars_Fortuna: '福德点',
  'Pars Fortuna': '福德点',
  ParsFortuna: '福德点',
};

export const INDIA_PLANET_COLORS: Record<string, string> = {
  Sun: '#f59e0b',
  Moon: '#93c5fd',
  Mercury: 'var(--aurora-teal)',
  Venus: '#ec4899',
  Mars: '#ef4444',
  Jupiter: '#eab308',
  Saturn: '#8b5cf6',
  'North Node': '#64748b',
  'South Node': '#94a3b8',
  Ascendant: 'var(--starlight-cyan)',
  Asc: 'var(--starlight-cyan)',
  Midheaven: '#a78bfa',
  MC: '#a78bfa',
  Pars_Fortuna: 'var(--aurora-teal)',
  'Pars Fortuna': 'var(--aurora-teal)',
  ParsFortuna: 'var(--aurora-teal)',
};

export const NAKSHATRA_SIZE = 360 / 27; // 13°20' = 13.333333333333334°

export interface NakshatraDef {
  index: number;
  name: string;
  sanskrit: string;
  lord: string;
  lordCn: string;
}

export const NAKSHATRAS: NakshatraDef[] = [
  { index: 1, name: 'Ashwini', sanskrit: 'अश्विनी', lord: 'Ketu', lordCn: '计都' },
  { index: 2, name: 'Bharani', sanskrit: 'भरणी', lord: 'Venus', lordCn: '金星' },
  { index: 3, name: 'Krittika', sanskrit: 'कृत्तिका', lord: 'Sun', lordCn: '太阳' },
  { index: 4, name: 'Rohini', sanskrit: 'रोहिणी', lord: 'Moon', lordCn: '月亮' },
  { index: 5, name: 'Mrigashira', sanskrit: 'मृगशीर्षा', lord: 'Mars', lordCn: '火星' },
  { index: 6, name: 'Ardra', sanskrit: 'आर्द्रा', lord: 'Rahu', lordCn: '罗睺' },
  { index: 7, name: 'Punarvasu', sanskrit: 'पुनर्वसु', lord: 'Jupiter', lordCn: '木星' },
  { index: 8, name: 'Pushya', sanskrit: 'पुष्य', lord: 'Saturn', lordCn: '土星' },
  { index: 9, name: 'Ashlesha', sanskrit: 'आश्लेषा', lord: 'Mercury', lordCn: '水星' },
  { index: 10, name: 'Magha', sanskrit: 'मघा', lord: 'Ketu', lordCn: '计都' },
  { index: 11, name: 'Purva Phalguni', sanskrit: 'पूर्वाफाल्गुनी', lord: 'Venus', lordCn: '金星' },
  { index: 12, name: 'Uttara Phalguni', sanskrit: 'उत्तराफाल्गुनी', lord: 'Sun', lordCn: '太阳' },
  { index: 13, name: 'Hasta', sanskrit: 'हस्त', lord: 'Moon', lordCn: '月亮' },
  { index: 14, name: 'Chitra', sanskrit: 'चित्रा', lord: 'Mars', lordCn: '火星' },
  { index: 15, name: 'Swati', sanskrit: 'स्वाति', lord: 'Rahu', lordCn: '罗睺' },
  { index: 16, name: 'Vishakha', sanskrit: 'विशाखा', lord: 'Jupiter', lordCn: '木星' },
  { index: 17, name: 'Anuradha', sanskrit: 'अनुराधा', lord: 'Saturn', lordCn: '土星' },
  { index: 18, name: 'Jyeshtha', sanskrit: 'ज्येष्ठा', lord: 'Mercury', lordCn: '水星' },
  { index: 19, name: 'Mula', sanskrit: 'मूल', lord: 'Ketu', lordCn: '计都' },
  { index: 20, name: 'Purva Ashadha', sanskrit: 'पूर्वाषाढा', lord: 'Venus', lordCn: '金星' },
  { index: 21, name: 'Uttara Ashadha', sanskrit: 'उत्तराषाढा', lord: 'Sun', lordCn: '太阳' },
  { index: 22, name: 'Shravana', sanskrit: 'श्रवण', lord: 'Moon', lordCn: '月亮' },
  { index: 23, name: 'Dhanishta', sanskrit: 'धनिष्ठा', lord: 'Mars', lordCn: '火星' },
  { index: 24, name: 'Shatabhisha', sanskrit: 'शतभिषा', lord: 'Rahu', lordCn: '罗睺' },
  { index: 25, name: 'Purva Bhadrapada', sanskrit: 'पूर्वभाद्रपदा', lord: 'Jupiter', lordCn: '木星' },
  { index: 26, name: 'Uttara Bhadrapada', sanskrit: 'उत्तरभाद्रपदा', lord: 'Saturn', lordCn: '土星' },
  { index: 27, name: 'Revati', sanskrit: 'रेवती', lord: 'Mercury', lordCn: '水星' },
];

export interface DashaSequenceDef {
  key: string;
  label: string;
  en: string;
  years: number;
}

export const DASHA_SEQUENCE: DashaSequenceDef[] = [
  { key: 'Ketu', label: '计都', en: 'Ketu', years: 7 },
  { key: 'Venus', label: '金星', en: 'Venus', years: 20 },
  { key: 'Sun', label: '太阳', en: 'Sun', years: 6 },
  { key: 'Moon', label: '月亮', en: 'Moon', years: 10 },
  { key: 'Mars', label: '火星', en: 'Mars', years: 7 },
  { key: 'Rahu', label: '罗睺', en: 'Rahu', years: 18 },
  { key: 'Jupiter', label: '木星', en: 'Jupiter', years: 16 },
  { key: 'Saturn', label: '土星', en: 'Saturn', years: 19 },
  { key: 'Mercury', label: '水星', en: 'Mercury', years: 17 },
];

export const DASHA_BY_KEY: Record<string, DashaSequenceDef & { idx: number }> = DASHA_SEQUENCE.reduce((map, item, idx) => {
  map[item.key] = { ...item, idx };
  return map;
}, {} as Record<string, DashaSequenceDef & { idx: number }>);

// Varga Divisions (D1 - D60)
export interface VargaDef {
  fractal: number;
  key: string;
  name: string;
  sanskrit: string;
  significance: string;
}

export const VARGA_LIST: VargaDef[] = [
  { fractal: 1, key: 'Natal', name: '命盘', sanskrit: 'Rasi', significance: '身体、全面本命根基' },
  { fractal: 2, key: 'D2', name: '财产', sanskrit: 'Hora', significance: '财富与资产积累' },
  { fractal: 3, key: 'D3', name: '兄妹', sanskrit: 'Drekkana', significance: '兄弟手足、精力与勇气' },
  { fractal: 4, key: 'D4', name: '家宅', sanskrit: 'Chaturthamsha', significance: '不动产、家宅与安宁' },
  { fractal: 5, key: 'D5', name: '世俗', sanskrit: 'Panchamsha', significance: '世俗名望与才艺福德' },
  { fractal: 6, key: 'D6', name: '疾厄', sanskrit: 'Shashtamsha', significance: '健康体质与抗病之能' },
  { fractal: 7, key: 'D7', name: '子嗣', sanskrit: 'Saptamsha', significance: '子女繁衍与福泽' },
  { fractal: 8, key: 'D8', name: '苦难', sanskrit: 'Ashtamsha', significance: '突发困厄与变局韧性' },
  { fractal: 9, key: 'D9', name: '合作', sanskrit: 'Navamsha', significance: '婚姻配偶、福德命核' },
  { fractal: 10, key: 'D10', name: '事业', sanskrit: 'Dashamsha', significance: '事业功名、社会名望' },
  { fractal: 11, key: 'D11', name: '得益', sanskrit: 'Rudramsha', significance: '意外收益与丰沛财富' },
  { fractal: 12, key: 'D12', name: '父母', sanskrit: 'Dvadashamsha', significance: '父母、祖德源流' },
  { fractal: 16, key: 'D16', name: '车辆', sanskrit: 'Shodashamsha', significance: '车辆器物、生活惬意' },
  { fractal: 20, key: 'D20', name: '沉潜', sanskrit: 'Vimshamsha', significance: '灵性造诣、信仰依托' },
  { fractal: 24, key: 'D24', name: '智力', sanskrit: 'Chaturvimshamsha', significance: '学术智慧、高等教育' },
  { fractal: 27, key: 'D27', name: '生命', sanskrit: 'Saptavimshamsha', significance: '力量、体能与潜能' },
  { fractal: 30, key: 'D30', name: '厄运', sanskrit: 'Trimshamsha', significance: '凶煞磨难、疾患危局' },
  { fractal: 40, key: 'D40', name: '极乐', sanskrit: 'Khavedamsha', significance: '吉凶善恶累积' },
  { fractal: 45, key: 'D45', name: '妥善', sanskrit: 'Akshavedamsha', significance: '全面纯净与运势' },
  { fractal: 60, key: 'D60', name: '业力', sanskrit: 'Shashtiamsha', significance: '业力因果真相 (最高权重)' },
];

export interface D60DeityDef {
  index: number;
  name: string;
  nature: '大吉' | '吉' | '极凶' | '凶' | '中性' | string;
  isKrura: boolean;
}

export const D60_DEITIES: Record<number, { name: string; nature: string; isKrura: boolean }> = {
  1: { name: 'Ghora', nature: '极凶', isKrura: true },
  2: { name: 'Rākṣasa', nature: '极凶', isKrura: true },
  3: { name: 'Deva', nature: '大吉', isKrura: false },
  4: { name: 'Kubera', nature: '大吉', isKrura: false },
  5: { name: 'Yaksha', nature: '吉', isKrura: false },
  6: { name: 'Kinnara', nature: '吉', isKrura: false },
  7: { name: 'Bhrashta', nature: '凶', isKrura: true },
  8: { name: 'Kulaghna', nature: '极凶', isKrura: true },
  9: { name: 'Garala', nature: '极凶', isKrura: true },
  10: { name: 'Vahni', nature: '凶', isKrura: true },
  11: { name: 'Maya', nature: '凶', isKrura: true },
  12: { name: 'Purishaka', nature: '凶', isKrura: true },
  13: { name: 'Apampati', nature: '吉', isKrura: false },
  14: { name: 'Marutvan', nature: '大吉', isKrura: false },
  15: { name: 'Kālināśa', nature: '极凶', isKrura: true },
  16: { name: 'Kāla', nature: '极凶', isKrura: true },
  17: { name: 'Davagni', nature: '凶', isKrura: true },
  18: { name: 'Ghora', nature: '极凶', isKrura: true },
  19: { name: 'Kantaka', nature: '凶', isKrura: true },
  20: { name: 'Sudhā', nature: '大吉', isKrura: false },
  21: { name: 'Amrita', nature: '大吉', isKrura: false },
  22: { name: 'Purnachandra', nature: '大吉', isKrura: false },
  23: { name: 'Vishadagdha', nature: '极凶', isKrura: true },
  24: { name: 'Sudhā', nature: '大吉', isKrura: false },
  25: { name: 'Karāla', nature: '极凶', isKrura: true },
  26: { name: 'Damshtra', nature: '凶', isKrura: true },
  27: { name: 'Kālarūpa', nature: '极凶', isKrura: true },
  28: { name: 'Utpāta', nature: '极凶', isKrura: true },
  29: { name: 'Kāla', nature: '凶', isKrura: true },
  30: { name: 'Saumya', nature: '大吉', isKrura: false },
  31: { name: 'Dhūmra', nature: '凶', isKrura: true },
  32: { name: 'Dāvāgni', nature: '凶', isKrura: true },
  33: { name: 'Ghora', nature: '极凶', isKrura: true },
  34: { name: 'Yama', nature: '凶', isKrura: true },
  35: { name: 'Kantaka', nature: '凶', isKrura: true },
  36: { name: 'Śubha', nature: '大吉', isKrura: false },
  37: { name: 'Amrita', nature: '大吉', isKrura: false },
  38: { name: 'Mridu', nature: '大吉', isKrura: false },
  39: { name: 'Sushītala', nature: '大吉', isKrura: false },
  40: { name: 'Kalanala', nature: '极凶', isKrura: true },
  41: { name: 'Garala', nature: '极凶', isKrura: true },
  42: { name: 'Bhrashta', nature: '凶', isKrura: true },
  43: { name: 'Mohana', nature: '凶', isKrura: true },
  44: { name: 'Kānta', nature: '大吉', isKrura: false },
  45: { name: 'Śītalā', nature: '大吉', isKrura: false },
  46: { name: 'Sudhā', nature: '大吉', isKrura: false },
  47: { name: 'Prakrita', nature: '中性', isKrura: false },
  48: { name: 'Chandra', nature: '大吉', isKrura: false },
  49: { name: 'Komal', nature: '大吉', isKrura: false },
  50: { name: 'Mridu', nature: '大吉', isKrura: false },
  51: { name: 'Indurekhā', nature: '大吉', isKrura: false },
  52: { name: 'Daṇḍāyudha', nature: '金牛', isKrura: true },
  53: { name: 'Nirmala', nature: '大吉', isKrura: false },
  54: { name: 'Saumya', nature: '大吉', isKrura: false },
  55: { name: 'Krūra', nature: '凶', isKrura: true },
  56: { name: 'Atiśītala', nature: '大吉', isKrura: false },
  57: { name: 'Amrita', nature: '大吉', isKrura: false },
  58: { name: 'Payodhi', nature: '大吉', isKrura: false },
  59: { name: 'Utpāta', nature: '极凶', isKrura: true },
  60: { name: 'Indumauli', nature: '大吉', isKrura: false },
};

export const INDIA_SCHOOL_OPTIONS: VedicSelectOption[] = [
  {
    value: 'parashari',
    label: 'Parāśarī 帕拉萨拉(默认) · 全局本命·性格·事业·财富·整体人生',
    shortLabel: 'Parāśarī 帕拉萨拉',
  },
  {
    value: 'jaimini',
    label: 'Jaimini 贾米尼 · 寿命·出身·灵性·事件本质(星座逻辑)',
    shortLabel: 'Jaimini 贾米尼',
  },
  {
    value: 'tajika',
    label: 'Tājika 塔吉卡(年盘) · 流年·一年内事件·应期(太阳回归年盘)',
    shortLabel: 'Tājika 塔吉卡',
  },
  {
    value: 'kp',
    label: 'KP 系统 · 精准择时·是否判定·卜卦(sub-lord 细分)',
    shortLabel: 'KP 系统',
  },
  {
    value: 'nadi',
    label: 'Nāḍī 纳迪 · 事件细节·世代·配偶父母信息(D150 极细分·木星 karaka)',
    shortLabel: 'Nāḍī 纳迪',
  },
  {
    value: 'western_sidereal',
    label: 'Western Sidereal 西方恒星(对照) · 西方恒星占星(对照档,共享恒星黄道)',
    shortLabel: 'Western Sidereal 西方恒星',
  },
];

// Reference presets are soft defaults: individual settings may still be
// changed after switching schools. The overflow menu follows the selected set.
export const INDIA_SCHOOL_DEFAULTS = {
  parashari: { ayanamsa: 'lahiri', hsys: 0, aspect: 'graha', dasha: 'vimshottari', primary: 'dashas', tabs: ['vargas', 'panchanga', 'dashas', 'planets', 'ashtaka', 'kp', 'yoga', 'upagraha', 'arudha', 'transit', 'annual', 'remedies', 'friendship', 'prashna', 'rectify', 'nadi'] },
  jaimini: { ayanamsa: 'lahiri', hsys: 0, aspect: 'rasi', dasha: 'chara', primary: 'arudha', tabs: ['vargas', 'panchanga', 'dashas', 'planets', 'yoga', 'arudha', 'friendship', 'rectify'] },
  tajika: { ayanamsa: 'lahiri', hsys: 0, aspect: 'tajika', dasha: null, primary: 'annual', tabs: ['vargas', 'panchanga', 'dashas', 'annual', 'prashna', 'rectify'] },
  kp: { ayanamsa: 'krishnamurti', hsys: 3, aspect: 'kp', dasha: 'vimshottari', primary: 'kp', tabs: ['vargas', 'dashas', 'ashtaka', 'kp', 'transit', 'prashna', 'rectify'] },
  nadi: { ayanamsa: 'lahiri', hsys: 0, aspect: 'nadi', dasha: null, primary: 'nadi', tabs: ['vargas', 'dashas', 'planets', 'upagraha', 'rectify', 'nadi'] },
  western_sidereal: { ayanamsa: 'fagan_bradley', hsys: 3, aspect: 'graha', dasha: 'vimshottari', primary: 'vargas', tabs: ['vargas', 'panchanga', 'dashas', 'planets', 'friendship', 'rectify'] },
} as const;

export function normalizeIndiaSchool(value: unknown): keyof typeof INDIA_SCHOOL_DEFAULTS {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(INDIA_SCHOOL_DEFAULTS, value)
    ? value as keyof typeof INDIA_SCHOOL_DEFAULTS : 'parashari';
}

export const INDIA_AYANAMSA_OPTIONS: VedicSelectOption[] = [
  { value: 'fagan_bradley', label: 'Fagan / Bradley' },
  { value: 'lahiri', label: 'Lahiri / Chitrapaksha' },
  { value: 'deluce', label: 'De Luce' },
  { value: 'raman', label: 'B.V. Raman' },
  { value: 'ushashashi', label: 'Usha / Shashi' },
  { value: 'krishnamurti', label: 'Krishnamurti (KP)' },
  { value: 'djwhal_khul', label: 'Djwhal Khul' },
  { value: 'yukteshwar', label: 'Sri Yukteshwar' },
  { value: 'jn_bhasin', label: 'J.N. Bhasin' },
  { value: 'babyl_kugler1', label: 'Babylonian Kugler 1' },
  { value: 'babyl_kugler2', label: 'Babylonian Kugler 2' },
  { value: 'babyl_kugler3', label: 'Babylonian Kugler 3' },
  { value: 'babyl_huber', label: 'Babylonian Huber' },
  { value: 'babyl_etpsc', label: 'Babylonian Eta Piscium' },
  { value: 'aldebaran_15tau', label: 'Aldebaran 15° Tau' },
  { value: 'hipparchos', label: 'Hipparchos' },
  { value: 'sassanian', label: 'Sassanian' },
  { value: 'galcent_0sag', label: 'Galactic Center 0° Sagittarius' },
  { value: 'j2000', label: 'J2000' },
  { value: 'j1900', label: 'J1900' },
  { value: 'b1950', label: 'B1950' },
  { value: 'suryasiddhanta', label: 'Surya Siddhanta' },
  { value: 'suryasiddhanta_msun', label: 'Surya Siddhanta Mean Sun' },
  { value: 'aryabhata', label: 'Aryabhata' },
  { value: 'aryabhata_msun', label: 'Aryabhata Mean Sun' },
  { value: 'ss_revati', label: 'SS Revati' },
  { value: 'ss_citra', label: 'SS Citra' },
  { value: 'true_citra', label: 'True Citra (真实角宿)' },
  { value: 'true_revati', label: 'True Revati' },
  { value: 'true_pushya', label: 'True Pushya' },
  { value: 'galcent_rgilbrand', label: 'Galactic Center Gil Brand' },
  { value: 'galequ_iau1958', label: 'Galactic Equator IAU 1958' },
  { value: 'galequ_true', label: 'Galactic Equator True' },
  { value: 'galequ_mula', label: 'Galactic Equator Mid Mula' },
  { value: 'galalign_mardyks', label: 'Galactic Alignment Mardyks' },
  { value: 'true_mula', label: 'True Mula / Chandra Hari' },
  { value: 'galcent_mula_wilhelm', label: 'Galactic Center Mula Wilhelm' },
  { value: 'aryabhata_522', label: 'Aryabhata 522' },
  { value: 'babyl_britton', label: 'Babylonian Britton' },
  { value: 'true_sheoran', label: 'True Sheoran' },
  { value: 'galcent_cochrane', label: 'Galactic Center Cochrane' },
  { value: 'galequ_fiorenza', label: 'Galactic Equator Fiorenza' },
  { value: 'valens_moon', label: 'Vettius Valens' },
  { value: 'lahiri_1940', label: 'Lahiri 1940' },
  { value: 'lahiri_vp285', label: 'Lahiri VP285' },
  { value: 'krishnamurti_vp291', label: 'Krishnamurti VP291' },
  { value: 'lahiri_icrc', label: 'Lahiri ICRC' },
];

export const INDIA_HOUSE_SYSTEM_OPTIONS: VedicSelectOption[] = [
  { value: 0, label: '整宫制 Whole Sign (默认)' },
  { value: 5, label: 'Equal / Lagna Bhava 等宫制' },
  { value: 7, label: 'Sripati 斯里帕提' },
  { value: 3, label: 'KP / Placidus 普拉西德' },
  { value: 6, label: 'Vehlow 等宫制' },
  { value: 9, label: 'Porphyry 波菲利' },
  { value: 4, label: 'Koch 柯氏' },
  { value: 10, label: 'Campanus 坎帕努斯' },
  { value: 2, label: 'Regiomontanus 雷吉奥蒙塔努斯' },
  { value: 8, label: 'Alcabitus 阿尔卡比特' },
  { value: 11, label: 'Morinus 莫里纳斯' },
  { value: 12, label: 'Meridian 子午线' },
  { value: 13, label: 'Polich-Page 顶心' },
  { value: 14, label: 'Equal MC 中天等宫' },
  { value: 15, label: 'Azimuthal / Horizon 地平' },
  { value: 16, label: 'Carter Poli-Equatorial' },
  { value: 17, label: 'Sunshine' },
  { value: 18, label: 'Sunshine Alternate' },
  { value: 19, label: 'Krusinski' },
  { value: 20, label: 'Pullen SD' },
  { value: 21, label: 'Pullen SR' },
  { value: 22, label: 'APC Houses' },
  { value: 23, label: 'Savard-A' },
  { value: 24, label: 'Equal 2' },
];

// Legacy mobile snapshots used Swiss letter codes, but the original India
// service has a separate numeric house index. Migrate only at the mobile UI
// boundary; keep native Rust's source-compatible normalizer unchanged.
export function normalizeIndiaHouseSystem(value: unknown): number {
  const legacy: Record<string, number> = {
    W: 0, S: 7, E: 5, P: 3, K: 4, O: 9, R: 2,
    C: 10, B: 8, T: 13, M: 11, X: 12, V: 6,
    H: 15, U: 19, A: 14, D: 14,
  };
  const normalized = typeof value === 'string' ? value.trim() : value;
  if (typeof normalized === 'string' && normalized.toUpperCase() in legacy) {
    return legacy[normalized.toUpperCase()];
  }
  const parsed = typeof normalized === 'number' ? normalized :
    typeof normalized === 'string' && /^\d+$/.test(normalized) ? Number(normalized) : 0;
  return INDIA_HOUSE_SYSTEM_OPTIONS.some(option => option.value === parsed) ? parsed : 0;
}

// The old UI used "true_chitra"; both Swiss and source Python spell it "true_citra".
export function normalizeIndiaAyanamsa(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : 'lahiri';
  const normalized = raw === 'true_chitra' ? 'true_citra' : raw;
  return INDIA_AYANAMSA_OPTIONS.some(option => option.value === normalized) ? normalized : 'lahiri';
}


export const INDIA_NODE_TYPE_OPTIONS: VedicSelectOption[] = [
  { value: 'mean', label: '平交点' },
  { value: 'true', label: '真交点' },
];

export const INDIA_CHART_STYLE_OPTIONS: VedicSelectOption[] = [
  { value: 'north', label: '北印' },
  { value: 'south', label: '南印' },
  { value: 'east', label: '东印' },
];

export const INDIA_LAGNA_REF_OPTIONS: VedicSelectOption[] = [
  { value: 'asc', label: '上升 Lagna（默认）' },
  { value: 'Sun', label: '太阳 Sūrya Lagna' },
  { value: 'Moon', label: '月亮 Chandra Lagna' },
  { value: 'Mercury', label: '水星' },
  { value: 'Venus', label: '金星' },
  { value: 'Mars', label: '火星' },
  { value: 'Jupiter', label: '木星' },
  { value: 'Saturn', label: '土星' },
  { value: 'North Node', label: '罗睺 Rahu' },
  { value: 'South Node', label: '计都 Ketu' },
  ...Array.from({ length: 12 }, (_, index) => ({ value: `house${index + 1}`, label: `第${index + 1}宫` })),
];

export const INDIA_PLANET_DISPLAY_OPTIONS: VedicSelectOption[] = [
  { value: 'text', label: '文字' },
  { value: 'glyph', label: '符号' },
];

export const INDIA_DEGREE_DISPLAY_OPTIONS: VedicSelectOption[] = [
  { value: 'degree', label: '只度数' },
  { value: 'full', label: '度数+分数' },
];

// Generated from the original StarQue (Horosa) dasha_variants.py VARIANT_SPECS.
// Defaults retain original behavior; non-default fields are sent via dashaVariants.
export interface IndiaDashaVariantSpec {
  key: string; default: string; values: string[]; affects: string; docDefault: string | null;
}
export const INDIA_DASHA_VARIANT_SPECS: IndiaDashaVariantSpec[] = [
  {
    key: 'deeptadiKhala', default: 'malefic_sign', values: ['malefic_sign', 'debilitation'],
    affects: 'Dīptādi 凶恶 / 困弱归属：落恶曜之座或落陷为凶恶', docDefault: null,
  },
  {
    "key": "ashtottariReckoning",
    "default": "ardradi",
    "values": [
      "ardradi",
      "krittikadi",
      "auto_by_rahu"
    ],
    "affects": "Ashtottari 宿主映射表(Ardra 起 vs Krittika 起)",
    "docDefault": "auto_by_rahu"
  },
  {
    "key": "vedhaBlockers",
    "default": "all",
    "values": [
      "all",
      "exclude_nodes"
    ],
    "affects": "Vedha 遮蔽者集合:罗睺/计都是否作遮蔽者(各家不一;默认计入=既有口径零回归)",
    "docDefault": null
  },
  {
    "key": "kalachakraCycle",
    "default": "carry",
    "values": [
      "carry",
      "repeat",
      "same_nak_carry",
      "reset"
    ],
    "affects": "paramayus 用尽后的周期换接法;进位绝不跨 savya/apasavya 组",
    "docDefault": null
  },
  {
    "key": "kalachakraApplicability",
    "default": "universal",
    "values": [
      "universal",
      "navamsa_stronger"
    ],
    "affects": "是否仅当月亮 navamsa 强于 rasi 才启用 Kalachakra(仅标注,不禁算)",
    "docDefault": null
  },
  {
    "key": "charaDirection",
    "default": "lagna_parity_sign",
    "values": [
      "lagna_parity_sign",
      "ninth_foot"
    ],
    "affects": "Chara 大运 12 座全序方向",
    "docDefault": "ninth_foot"
  },
  {
    "key": "charaDignity",
    "default": "plus_minus_one",
    "values": [
      "plus_minus_one",
      "none"
    ],
    "affects": "Chara 期长尊位修正",
    "docDefault": "none"
  },
  {
    "key": "jaiminiStrengthOrder",
    "default": "standard",
    "values": [
      "standard",
      "ak_first"
    ],
    "affects": "rasi_dasha 行星/星座强弱判据链的比较次序",
    "docDefault": null
  },
  {
    "key": "rasiAntarFirst",
    "default": "dasa_sign_first",
    "values": [
      "dasa_sign_first",
      "dasa_sign_last"
    ],
    "affects": "座运中运(AD)首座:大运座先 vs 大运座末(次座起)",
    "docDefault": null
  },
  {
    "key": "rasiAntarSplit",
    "default": "proportional",
    "values": [
      "proportional",
      "equal"
    ],
    "affects": "Chara 座运中运期长分割(前端显示层消费;引擎座序/主期不受影响):比例制 vs 12 等分",
    "docDefault": "equal"
  },
  {
    "key": "chakraDayStart",
    "default": "bphs",
    "values": [
      "bphs",
      "reversed"
    ],
    "affects": "Chakra(10 年/座)昼夜黄昏起座规则(夜=Lagna座/昼=Lagna主座/黄昏=第2宫座 vs 反转)",
    "docDefault": null
  },
  {
    "key": "naisargikaOrder",
    "default": "fixed_natural",
    "values": [
      "fixed_natural",
      "kendra_strength"
    ],
    "affects": "Naisargika 主运排序:固定自然序 vs kendra 强度序",
    "docDefault": null
  },
  {
    "key": "nisargayuHarana",
    "default": "pindayu_like",
    "values": [
      "pindayu_like",
      "none"
    ],
    "affects": "Nisargayu 是否施与 Pindayu 相同的 harana 减算",
    "docDefault": null
  },
  {
    "key": "amsayuMultiplier",
    "default": "majority_highest",
    "values": [
      "majority_highest",
      "bphs_literal",
      "saravali_multiply"
    ],
    "affects": "Amsayu bharana 倍数口径(重算总值)",
    "docDefault": null
  },
  {
    "key": "krurodayaDenominator",
    "default": "zodiac21600",
    "values": [
      "zodiac21600",
      "nav108"
    ],
    "affects": "Krurodaya(凶升 Lagna)减分分母",
    "docDefault": "nav108"
  },
  {
    "key": "ayuClassBoundaries",
    "default": "bphs_32_64_120",
    "values": [
      "bphs_32_64_120",
      "popular_32_70"
    ],
    "affects": "寿命档 Alpa/Madhya/Purna 边界(32/64/120 vs 32/70)",
    "docDefault": null
  },
  {
    "key": "satruksetraExemption",
    "default": "retrograde",
    "values": [
      "retrograde",
      "mars"
    ],
    "affects": "敌座 harana 豁免条件(逆行豁免 vs 火星豁免)",
    "docDefault": null
  },
  {
    "key": "ayurdayaMethod",
    "default": "auto",
    "values": [
      "auto",
      "pindayu",
      "nisargayu",
      "amsayu"
    ],
    "affects": "寿命法选定:auto=按 Lagna/日/月最强自动;或手动指定一法",
    "docDefault": null
  },
  {
    "key": "annualNakYearBasis",
    "default": "classical360",
    "values": [
      "classical360",
      "julian365_25"
    ],
    "affects": "Mudda/年 Yogini 的年基(360 古典 vs 365.25)",
    "docDefault": null
  },
  {
    "key": "patyayiniYearConstant",
    "default": "gregorian365_2425",
    "values": [
      "gregorian365_2425",
      "d365",
      "sidereal365_2563",
      "savana360"
    ],
    "affects": "Patyayini 年常量(总日数)",
    "docDefault": "d365"
  },
  {
    "key": "patyayiniLagnaPoint",
    "default": "degree",
    "values": [
      "degree",
      "cusp"
    ],
    "affects": "Patyayini 的 Lagna 取点(座内度数 vs 宫首 0°)",
    "docDefault": "cusp"
  },
  {
    "key": "haddaScheme",
    "default": "egyptian",
    "values": [
      "egyptian",
      "equal6"
    ],
    "affects": "Hadda(界主)分法:埃及界 vs 等 6° 五分",
    "docDefault": null
  },
  {
    "key": "varnadaPeriodRule",
    "default": "count_to_lord",
    "values": [
      "count_to_lord",
      "equal_nine"
    ],
    "affects": "Varnada 大运期长:数到座主(Chara 式) vs 恒 9 年(两本分歧)",
    "docDefault": null
  }
];

export const INDIA_DASHA_SYSTEM_OPTIONS: VedicSelectOption[] = [
  { value: 'vimshottari', label: 'Vimshottari 120 年' },
  { value: 'yogini', label: 'Yogini' },
  { value: 'ashtottari', label: 'Ashtottari' },
  { value: 'chara', label: 'Jaimini Chara' },
  { value: 'naisargika', label: 'Naisargika 自然大运' },
  { value: 'tribhagi', label: 'Tribhagi 三分' },
  { value: 'mula', label: 'Mula 根本' },
  { value: 'sudarshanaChakra', label: 'Sudarshana Chakra 苏达沙纳轮' },
  { value: 'taraDasha', label: 'Tara Dasha 宿曜' },
  { value: 'akkg', label: 'Akkaland / AKKG' },
  { value: 'shodashottari', label: 'Shodashottari 十六上行' },
  { value: 'dvadashottari', label: 'Dvadashottari 十二上行' },
  { value: 'panchottari', label: 'Panchottari 百五' },
  { value: 'shatabdika', label: 'Shatabdika 百年' },
  { value: 'chaturashitiSama', label: 'Chaturashiti 八十四年' },
  { value: 'dwisaptatiSama', label: 'Dwisaptati 七十二年' },
  { value: 'shashtihayani', label: 'Shashtihayani 六十年' },
  { value: 'shattrimshaSama', label: 'Shattrimsha 三十六年' },
];

export const INDIA_DASHA_SEED_OPTIONS: VedicSelectOption[] = [
  { value: 'moon', label: '月亮 Moon · 标准' },
  { value: 'asc', label: '上升 Lagna' },
  { value: 'sun', label: '太阳 Surya' },
  { value: 'mars', label: '火星 Mars' },
  { value: 'mercury', label: '水星 Mercury' },
  { value: 'jupiter', label: '木星 Jupiter' },
  { value: 'venus', label: '金星 Venus' },
  { value: 'saturn', label: '土星 Saturn' },
  { value: 'rahu', label: '罗睺 Rahu' },
  { value: 'ketu', label: '计都 Ketu' },
  { value: 'bhavaLagna', label: 'Bhava Lagna 命运上升' },
  { value: 'horaLagna', label: 'Hora Lagna 时上升' },
  { value: 'ghatikaLagna', label: 'Ghati Lagna 漏刻上升' },
  { value: 'sreeLagna', label: 'Sree Lagna 吉祥上升' },
  { value: 'gulika', label: 'Gulika 土曜子' },
  { value: 'maandi', label: 'Maandi 摩底' },
  { value: 'dhuma', label: 'Dhuma 烟' },
  { value: 'vyatipata', label: 'Vyatipata' },
  { value: 'parivesha', label: 'Parivesha 晕' },
  { value: 'indrachapa', label: 'Indrachapa 虹' },
  { value: 'upaketu', label: 'Upaketu' },
];

export const INDIA_DASHA_YEAR_OPTIONS: VedicSelectOption[] = [
  { value: 365.25, label: '365.25 儒略年(默认)' },
  { value: 360, label: '360.00 Savana 日/年' },
  { value: 365.2422, label: '365.24 太阳回归年' },
];
