import { ZH_NAMES } from './astroDeckConstants';
import { AstroMsg } from '../astro/astroClassicalBridge';
import { asNullableRecord, type AstroRecord } from '../astro/astroTypes';
import { tieSort } from '../../platform/relative/stableOrder.js';
import type { Variant, LunarMethod, MidpointCoord, MundoSystem } from './astroChartDetailSettings';

export type ChainRow = { planet: string; chain: string[]; end: 'self' | 'loop' };
export type EminenceRow = { id: number; test: string; lord: string; hit: boolean };
export type AnatomyRow = { point: string; sign: number; region: string; organs: string; house: number };
export type BindhuRow = { point: string; lon: number; sign: number; degree: number; a60: number[]; a90: number[]; a120: number[]; a180: number[] };
export type CuspRow = { planet: string; house: number; aspect: 0 | 60 | 90 | 120 | 180; orb: number; applying: boolean | null };
export type StarRow = { planet: string; star: string; aspect: 0 | 60 | 90 | 120 | 180; orb: number; starLon: number };
export type SectRow = { planet: string; east: boolean; horizon: boolean; sign: boolean; quadrant: boolean; hayz: boolean; ex: boolean; almugea: boolean; dustoria: boolean; triplicity: string[] };
export type Hellenistic = { predominator: string; triplicity: string[]; oversight: string; domicile: string; nextMoon: string; sectTerm: string };
export type SlaveryRow = { id: number; test: string; planets: string[] };
export type ConsiderationRow = { id: number; test: string; hit: boolean };
export type PersianRow = { planet: string; ruler: number; exalt: number; term: number; triplicity: number; face: number; place: number; sum: number };
export type AccidentalRow = { planet: string; house: number; speed: number; retro: number; orient: number; sun: number; besieged: number; partile: number; stars: number; moonlight: number; essential: number; sum: number; peregrine: boolean };
export type Temperament = { type: 1 | 2 | 3 | 4; name: string; votes: [number, number][]; warm: number; moist: number };
export type SunPhaseRow = { planet: string; phase: number; phaseName: string; elongation: number; hours: number; ratio: number; grade: 'heart' | 'combust' | 'beams' | 'free'; east: boolean; motion: 'direct' | 'retrograde' | 'station'; sacred: 'sacred' | 'profane' | null; beams: 'emerges' | 'enters' | null; cardan: number | null; currens: 'currens' | 'recurrens' | null; nextStation: string | null; nextTurn: 'direct' | 'retrograde' | null };
export type PlanetDetail = { planet: string; lon: number; lat: number; speed: number; accelerating: boolean; speedPct: number; speedMeanPct: number; ra: number; decl: number; phaseAngle: number; phase: number; elongation: number; diameter: number; magnitude: number; azimuth: number; altitude: number; apparentAltitude: number };
export type CrisisRow = { step: number; arc: number; jd: number; moonLon: number; critical: boolean; days: number; datetime: string };
export type Crisis = { moon: number; rows: CrisisRow[] };
export type FertilityRow = { jd: number; moonLon: number; moonSign: number; male: boolean; datetime: string };
export type Fertility = { elongation: number; rows: FertilityRow[] };
export type LunarDay = { day: number; start: string; end: string; hours: number; current: boolean; phase?: '朔' | '盈' | '望' | '亏' };
export type LunarDays = { method: LunarMethod; rows: LunarDay[]; newMoon?: string | null; note?: 'polar' };
export type HylegRow = { school: string; label: string; hyleg: 'Sun' | 'Moon' | 'Asc' | 'Syzygy' | 'Pars Fortuna' | null; at: number | null; alcocoden: string | null };
export type PerfectionRow = { a: string; b: string; aspect: 0 | 60 | 90 | 120 | 180; gap: number; applying: boolean; jd: number; datetime: string };
export type DyneAspect = 0 | 30 | 45 | 60 | 90 | 120 | 135 | 150 | 180 | 'parallel' | 'contraparallel';
export type AstroDynes = {
  rows: { planet: string; house: number; aspectPower: number; housePower: number; power: number; aspectHarmony: number; dignity: number; harmony: number }[];
  aspects: { a: string; b: string; aspect: DyneAspect; orb: number; power: number; harmony: number }[];
  houses: { house: number; power: number; harmony: number }[];
  signs: { sign: number; power: number; harmony: number }[];
};
export type ReceptionRow = { type: number; name: string; a: string; b: string };
export type RelationRow = { id: number; name: string; items: (string | [string, string])[] };
export type TopicRow = { id: number; topic: string; scores: Record<string, number>; winners: string[] };
export type PatternRow = { name: string; corners: string[][] };
export type DegreeQuality = {
  sex: 'masculine' | 'feminine'; lightA: 'smoky' | 'dark' | 'bright' | 'void'; lightB: 'smoky' | 'dark' | 'bright' | 'void' | null;
  wells: number; fortune: number; lame: boolean; deep: boolean; school?: 'lilly'; lon: number;
};
export type DegreePoint = DegreeQuality & { point: string };
export type DegreeCusp = DegreeQuality & { house: number; term: string; face: string; duodecimal: number; novenaria: number; mansion: number };
export type MidpointRow = { a: string; b: string; midpoint: number; sum: number; house?: number };
export type HourBody = { id: string; hourAngle: number; dec: number; hour: number };
export type HourPair = { a: string; b: string; gap: number; aspect: 0 | 60 | 90 | 120 | 180 | null; orb: number | null };
export type HourAspects = { variant: Variant; bodies: HourBody[]; pairs: HourPair[] };
export type MundoPosition = { point: string; position: number; house: number; inHouse: number };
export type MundoAspect = { a: string; b: string; distance: number; aspect: 0 | 60 | 90 | 120 | 180; orb: number };
export type Mundo = { system: MundoSystem; positions: MundoPosition[]; aspects: MundoAspect[]; missing: string[] };
export type Stats = Record<string, Record<string, string[]>>;
export type Details = {
  dispositors: { rows: ChainRow[]; final: string | null }; eminence: EminenceRow[];
  anatomy: { rows: AnatomyRow[]; sixthCusp: { sign: number; region: string }; signs: { sign: number; region: string }[] };
  bindhu: BindhuRow[]; stats: Stats; cuspAspects: CuspRow[]; starAspects: StarRow[];
  degrees: { points: DegreePoint[]; cusps: DegreeCusp[] }; midpoints: { coord: MidpointCoord; rows: MidpointRow[] };
  hourAspects: HourAspects; inMundo: Mundo; accidental: { rows: AccidentalRow[]; geniture: string };
  temperament: Temperament; sunPhases: SunPhaseRow[]; planetDetails: PlanetDetail[]; astrodynes: AstroDynes;
  crisis: Crisis; fertility: Fertility; lunarDays: LunarDays; hyleg: HylegRow[]; sect: SectRow[];
  hellenistic: Hellenistic; slavery: SlaveryRow[]; considerations: ConsiderationRow[]; persian: PersianRow[];
  receptions: ReceptionRow[]; relations: RelationRow[]; topics: TopicRow[]; patterns: PatternRow[];
};

export const signs = ['白羊', '金牛', '双子', '巨蟹', '狮子', '处女', '天秤', '天蝎', '射手', '摩羯', '水瓶', '双鱼'];
export const aspectNames = { 0: '合', 60: '六合', 90: '刑', 120: '拱', 180: '冲' };
export const dyneAspectNames: Record<DyneAspect, string> = { ...aspectNames, 30: '半六合', 45: '半刑', 135: '补八分', 150: '梅花', parallel: '平行', contraparallel: '反平行' };
export const point = (name: string) => ZH_NAMES[name] || name;
const starNames: Record<string, string> = {
  Achernar: '水委一', Alcyone: '昴宿六', Aldebaran: '毕宿五', Algol: '大陵五', Algorab: '轸宿三', Alphecca: '贯索四',
  Altair: '河鼓二', Antares: '心宿二', Arcturus: '大角', Betelgeuse: '参宿四', Bungula: '南门二', Canopus: '老人',
  Capella: '五车二', Castor: '北河二', Deneb: '天津四', 'Deneb Algedi': '垒壁阵四', Denebola: '五帝座一', Fomalhaut: '北落师门',
  Pollux: '北河三', Procyon: '南河三', Regulus: '轩辕十四', Rigel: '参宿七', Sirius: '天狼', Spica: '角宿一', Vega: '织女一',
};
export const starName = (name: string) => AstroMsg[name] || starNames[name] || name;
const seven = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn']);
const hylegSchools = [['ptolemy', '托勒密'], ['paulus', '保罗'], ['dorotheus', '多罗修斯'], ['hermes', '赫尔墨斯'], ['zoroaster', '琐罗亚斯德'], ['valens', '瓦伦斯'], ['ezra', '以斯拉'], ['lilly', '利利'], ['hay', '哈里'], ['omar', '奥马尔'], ['bonatti', '博纳提']];
export const sevenOrder = [...seven];
const solarPlanets = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const detailPlanets = [...sevenOrder, 'Uranus', 'Neptune', 'Pluto'];
const planetDetailNumbers = ['lon', 'lat', 'speed', 'speedPct', 'speedMeanPct', 'ra', 'decl', 'phaseAngle', 'phase', 'elongation', 'diameter', 'magnitude', 'azimuth', 'altitude', 'apparentAltitude'];
export const motionNames = { direct: '顺行', retrograde: '逆行', station: '留' } as const;
export const sacredNames = { sacred: '神圣', profane: '亵渎' } as const;
export const beamsNames = { emerges: '将出光束', enters: '将入光束' } as const;
const receptionNames = ['守护互容', '擢升互容', '三分互容', '界互容', '面互容', '陷互容', '落互容', '同主', '同光', '同升'];
const relationNames = ['喜乐之位', '前进(甲说)', '后退(甲说)', '前进(乙说)', '后退(乙说)', '推进本性', '推进力量', '相位互容', '整座互容', '慷慨'];
const topicNames = ['灵魂', '全盘(加宫位与日时主)', '主导星', '子女', '旅行', '职业', '朋友', '仇敌', '手足', '母亲', '姻缘', '水星', '上升', '月亮', '全盘', '灵魂(全盘)', '财产', '事业', '各星自身'];
const patternNames = new Set(['三星聚', '四星聚', '五星聚', 'T 三角', '大三角', '上帝手指', '雷神之锤', '学习三角甲', '学习三角乙', '楔形', '扇形',
  '大十字', '风筝', '神秘矩形', '硬矩形', '聚焦手指', '玫瑰结', '海伦', '双手指', '方钥', '五分风筝', '摇篮', '楔形加 T 三角', '五芒星', '五六形', '梯形加轴', '六芒星', '领结', '多组成对']);
const patternPoints = new Set([...sevenOrder, 'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node', 'Asc', 'MC', 'Pars Fortuna']);
const midpointPoints = [...sevenOrder, 'Uranus', 'Neptune', 'Pluto', 'North Node', 'Asc', 'MC'];
const midpointPairs = midpointPoints.flatMap((a, i) => midpointPoints.slice(i + 1).map((b) => [a, b]));
const hourPoints = midpointPoints.slice(0, 11);
const hourPairs = hourPoints.flatMap((a, i) => hourPoints.slice(i + 1).map((b) => [a, b]));
const mundoPoints = [...sevenOrder, 'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node', 'Asc', 'MC', 'Pars Fortuna'];
const lightNames = { smoky: '烟', dark: '暗', bright: '明', void: '空' } as const;
export const lonLabel = (lon: number) => `${signs[Math.floor(lon / 30)]} ${(lon % 30).toFixed(2)}°`;
export const signed = (value: number) => (value > 0 ? `+${value}` : String(value));
export const signedFixed = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(2)}`;
export const degreeHeaders = (variant: Variant) => (variant === 'classic' ? ['阴阳', '明暗甲', '明暗乙', '井度', '增运', '残缺', '深陷'] : ['阴阳', '明暗', '深陷(井)', '残缺', '增运']);
export function degreeValues(row: DegreeQuality, variant: Variant): string[] {
  const sex = row.sex === 'masculine' ? '阳' : '阴';
  const yes = (flag: boolean) => (flag ? '是' : '');
  return variant === 'classic'
    ? [sex, lightNames[row.lightA], row.lightB ? lightNames[row.lightB] : '', row.wells ? `${row.wells} 派` : '', row.fortune ? `${row.fortune} 派` : '', yes(row.lame), yes(row.deep)]
    : [sex, lightNames[row.lightA], yes(row.deep), yes(row.lame), yes(row.fortune > 0)];
}
export const sectColumns: [keyof Pick<SectRow, 'east' | 'horizon' | 'sign' | 'quadrant' | 'hayz' | 'ex' | 'almugea' | 'dustoria'>, string][] = [
  ['east', '东出'], ['horizon', '地平'], ['sign', '座'], ['quadrant', '象限'], ['hayz', '喜乐'], ['ex', '失位'], ['almugea', '对望'], ['dustoria', '夜守'],
];
export const persianColumns: [keyof Pick<PersianRow, 'ruler' | 'exalt' | 'term' | 'triplicity' | 'face' | 'place' | 'sum'>, string][] = [
  ['ruler', '守'], ['exalt', '旺'], ['term', '界'], ['triplicity', '三分'], ['face', '面'], ['place', '宫'], ['sum', '合计'],
];
export const accidentalColumns: [keyof Pick<AccidentalRow, 'house' | 'speed' | 'retro' | 'orient' | 'sun' | 'besieged' | 'partile' | 'stars' | 'moonlight' | 'essential' | 'sum'>, string][] = [
  ['house', '宫'], ['speed', '速'], ['retro', '行'], ['orient', '东西'], ['sun', '日'], ['besieged', '围'], ['partile', '度'], ['stars', '恒星'], ['moonlight', '月光'], ['essential', '本质'], ['sum', '合计'],
];
const validSign = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 0 && Number(n) < 12;
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);
const isStr = (v: unknown): v is string => typeof v === 'string';
const rec = (v: unknown): AstroRecord | null => asNullableRecord(v);
const MAJOR_ASPECTS = new Set<unknown>([0, 60, 90, 120, 180]);

export const statGroups: [string, string, [string, string][]][] = [
  ['element', '元素', [['fire', '火'], ['earth', '土'], ['air', '风'], ['water', '水']]],
  ['mode', '模式', [['cardinal', '本位'], ['fixed', '固定'], ['mutable', '变动']]],
  ['polarity', '阴阳', [['masculine', '阳'], ['feminine', '阴']]],
  ['houseType', '宫类', [['angular', '角宫'], ['succedent', '续宫'], ['cadent', '果宫']]],
  ['quadrant', '象限', [['1', '第一象限'], ['2', '第二象限'], ['3', '第三象限'], ['4', '第四象限']]],
  ['hemisphereNS', '南北半球', [['above', '地平上'], ['below', '地平下']]],
  ['hemisphereEW', '东西半球', [['east', '东'], ['west', '西']]],
  ['dignity', '尊贵', [['ruler', '守'], ['exalt', '旺'], ['detriment', '陷'], ['fall', '落']]],
];

function validStats(stats: unknown, rows: BindhuRow[]): stats is Stats {
  const statsObj = rec(stats);
  const all = new Set(rows.map((row) => row.point));
  if (!statsObj || all.size !== 15) return false;
  return statGroups.every(([group, , items]) => {
    const values = rec(statsObj[group]);
    if (!values) return false;
    const lists = items.map(([key]) => values[key] ?? []);
    if (!lists.every((list) => Array.isArray(list) && list.every((name) => isStr(name) && all.has(name)))) return false;
    if (group === 'dignity') return items.every(([key]) => Array.isArray(values[key]));
    const actual = (lists as string[][]).flat();
    const expected = group === 'element' || group === 'mode' || group === 'polarity' ? all : new Set([...all].filter((name) => name !== 'Asc' && name !== 'MC'));
    return actual.length === expected.size && new Set(actual).size === expected.size && actual.every((name) => expected.has(name));
  });
}

function validDegreeQuality(row: unknown, variant: Variant): boolean {
  const r = rec(row);
  const lights = ['smoky', 'dark', 'bright', 'void'];
  return !!r && isStr(r.sex) && ['masculine', 'feminine'].includes(r.sex) && isStr(r.lightA) && lights.includes(r.lightA)
    && isNum(r.lon) && r.lon >= 0 && r.lon < 360 && isInt(r.wells) && r.wells >= 0 && r.wells <= (variant === 'classic' ? 2 : 1)
    && isInt(r.fortune) && r.fortune >= 0 && r.fortune <= (variant === 'classic' ? 2 : 1)
    && typeof r.lame === 'boolean' && typeof r.deep === 'boolean'
    && (variant === 'classic'
      ? isStr(r.lightB) && lights.includes(r.lightB) && r.school === undefined
      : r.lightB === null && r.school === 'lilly' && r.wells === Number(r.deep));
}

export function validMundo(data: unknown, system: MundoSystem): data is Mundo {
  const d = rec(data);
  if (!d || d.system !== system || !Array.isArray(d.positions) || !Array.isArray(d.missing) || !Array.isArray(d.aspects)) return false;
  const present = d.positions.map((item) => { const r = rec(item); return r && isStr(r.point) ? r.point : ''; });
  const missing = d.missing;
  if (!missing.every(isStr)) return false;
  if (present.length + missing.length !== mundoPoints.length || new Set([...present, ...missing]).size !== mundoPoints.length
    || [...present, ...missing].some((p) => !mundoPoints.includes(p))) return false;
  if (!d.positions.every((item, i) => {
    const r = rec(item);
    return !!r && isStr(r.point) && mundoPoints.indexOf(r.point) > (i ? mundoPoints.indexOf(present[i - 1]) : -1)
      && isNum(r.position) && r.position >= 0 && r.position <= 360 && r.house === Math.floor(r.position / 30) % 12 + 1
      && isNum(r.inHouse) && r.inHouse >= 0 && r.inHouse < 30 && Math.abs(r.inHouse - r.position % 30) < 1e-6;
  })) return false;
  if (!missing.every((name, i) => i === 0 || mundoPoints.indexOf(name) > mundoPoints.indexOf(missing[i - 1]))) return false;
  const aspects = d.aspects;
  if (!aspects.every((item) => {
    const r = rec(item);
    return !!r && isStr(r.a) && isStr(r.b) && present.includes(r.a) && present.includes(r.b)
      && mundoPoints.indexOf(r.a) < mundoPoints.indexOf(r.b) && MAJOR_ASPECTS.has(r.aspect)
      && isNum(r.distance) && r.distance >= 0 && r.distance <= 180 && isNum(r.orb) && r.orb >= 0
      && Math.abs(r.orb - Math.abs(r.distance - Number(r.aspect))) < 1e-6;
  })) return false;
  const typedAspects = aspects as MundoAspect[];
  return tieSort(typedAspects, (row: MundoAspect) => row.orb).every((row: MundoAspect, index: number) => row === typedAspects[index]);
}

function validTemperament(data: unknown, variant: Variant): data is Temperament {
  const d = rec(data);
  if (!d || !Array.isArray(d.votes) || d.votes.length !== 5 || !d.votes.every((vote: unknown) =>
    Array.isArray(vote) && vote.length === 2 && vote.every((value) => value === 1 || value === -1))
    || !isInt(d.warm) || !isInt(d.moist)) return false;
  const votes = d.votes as [number, number][];
  const warm = votes.filter((vote) => vote[0] > 0).length;
  const wet = votes.filter((vote) => vote[1] > 0).length;
  const cold = 5 - warm, dry = 5 - wet;
  const type = warm > cold ? (variant === 'classic' ? warm >= dry : wet > dry) ? 1 : 2 : (variant === 'classic' ? wet >= cold : wet > dry) ? 3 : 4;
  return d.type === type && d.name === ['多血', '胆汁', '粘液', '忧郁'][type - 1];
}

function validCrisis(data: unknown): data is Crisis {
  const d = rec(data);
  if (!d || !isNum(d.moon) || d.moon < 0 || d.moon >= 360 || !Array.isArray(d.rows) || d.rows.length !== 8) return false;
  const moon = d.moon;
  const rows = d.rows;
  return rows.every((item, i) => {
    const r = rec(item), prev = i > 0 ? rec(rows[i - 1]) : null;
    return !!r && r.step === i + 1 && r.arc === 45 * (i + 1) && r.critical === ((i + 1) % 2 === 0)
      && isNum(r.jd) && isNum(r.days) && r.days > 0 && isNum(r.moonLon) && r.moonLon >= 0 && r.moonLon < 360
      && Math.abs(r.moonLon - (moon + Number(r.arc)) % 360) < 1e-6 && isStr(r.datetime) && r.datetime.length > 0
      && (!prev || (r.jd > Number(prev.jd) && r.days > Number(prev.days)));
  });
}

function validFertility(data: unknown): data is Fertility {
  const d = rec(data);
  if (!d || !isNum(d.elongation) || d.elongation < 0 || d.elongation >= 360 || !Array.isArray(d.rows) || d.rows.length < 12 || d.rows.length > 13) return false;
  const rows = d.rows;
  return rows.every((item, i) => {
    const r = rec(item), prev = i > 0 ? rec(rows[i - 1]) : null;
    return !!r && isNum(r.jd) && isNum(r.moonLon) && r.moonLon >= 0 && r.moonLon < 360
      && r.moonSign === Math.floor(r.moonLon / 30) && r.male === (Number(r.moonSign) % 2 === 0)
      && isStr(r.datetime) && r.datetime.length > 0 && (!prev || r.jd > Number(prev.jd));
  });
}

function validLunarDays(data: unknown, method: LunarMethod): data is LunarDays {
  const d = rec(data);
  if (!d || d.method !== method || !Array.isArray(d.rows)) return false;
  const rows = d.rows;
  if (d.note === 'polar') return method === 'traditional' && rows.length === 0;
  if (d.note !== undefined || rows.length < 1 || rows.length > 32
    || (method !== 'traditional' && rows.length !== 30)
    || (method === 'centered' ? d.newMoon !== null : !isStr(d.newMoon) || !d.newMoon)) return false;
  return rows.filter((item) => rec(item)?.current === true).length === 1 && rows.every((item, i) => {
    const r = rec(item), prev = i > 0 ? rec(rows[i - 1]) : null;
    return !!r && r.day === i + 1 && isStr(r.start) && r.start.length > 0 && isStr(r.end) && r.end.length > 0
      && isNum(r.hours) && r.hours > 0 && typeof r.current === 'boolean' && (!prev || r.start === prev.end)
      && (method !== 'centered' || r.phase === (i === 0 ? '朔' : i < 15 ? '盈' : i === 15 ? '望' : '亏'));
  });
}

function validHyleg(rows: unknown): rows is HylegRow[] {
  return Array.isArray(rows) && rows.length === hylegSchools.length && rows.every((item, i) => {
    const r = rec(item);
    return !!r && r.school === hylegSchools[i][0] && r.label === hylegSchools[i][1] && (r.hyleg === null
      ? r.at === null && r.alcocoden === null
      : isStr(r.hyleg) && ['Sun', 'Moon', 'Asc', 'Syzygy', 'Pars Fortuna'].includes(r.hyleg)
        && isNum(r.at) && r.at >= 0 && r.at < 360 && isStr(r.alcocoden) && seven.has(r.alcocoden));
  });
}

export function validPerfections(value: unknown): value is { perfections: PerfectionRow[] } {
  const names = [...detailPlanets, 'North Node'];
  const v = rec(value);
  const rows = v?.perfections;
  if (!Array.isArray(rows)) return false;
  const ok = rows.every((item, i) => {
    const r = rec(item), prev = i > 0 ? rec(rows[i - 1]) : null;
    return !!r && isStr(r.a) && isStr(r.b) && names.includes(r.a) && [...names, 'Asc', 'MC'].includes(r.b)
      && r.a !== r.b && MAJOR_ASPECTS.has(r.aspect) && isNum(r.gap) && r.gap >= 0 && r.gap <= 13.5
      && typeof r.applying === 'boolean' && isNum(r.jd) && isStr(r.datetime)
      && /^-?\d{4,}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r.datetime) && (!prev || r.jd >= Number(prev.jd));
  });
  return ok && new Set((rows as PerfectionRow[]).map((r) => `${r.a}:${r.b}`)).size === rows.length;
}

function validAstroDynes(value: unknown): value is AstroDynes {
  const v = rec(value);
  const names = [...detailPlanets, 'Asc', 'MC'];
  const numeric = (r: AstroRecord | null, fields: string[]) => !!r && fields.every((key) => isNum(r[key]));
  return !!v && Array.isArray(v.rows) && v.rows.length === 10 && v.rows.every((item, i) => {
    const r = rec(item);
    return !!r && r.planet === detailPlanets[i] && isInt(r.house) && r.house >= 1 && r.house <= 12
      && numeric(r, ['aspectPower', 'housePower', 'power', 'aspectHarmony', 'dignity', 'harmony']);
  }) && Array.isArray(v.houses) && v.houses.length === 12 && v.houses.every((item, i) => {
    const r = rec(item);
    return !!r && r.house === i + 1 && numeric(r, ['power', 'harmony']);
  }) && Array.isArray(v.signs) && v.signs.length === 12 && v.signs.every((item, i) => {
    const r = rec(item);
    return !!r && r.sign === i && numeric(r, ['power', 'harmony']);
  }) && Array.isArray(v.aspects) && v.aspects.every((item) => {
    const r = rec(item);
    return !!r && isStr(r.a) && isStr(r.b) && names.includes(r.a) && names.includes(r.b)
      && names.indexOf(r.a) < names.indexOf(r.b) && Object.prototype.hasOwnProperty.call(dyneAspectNames, String(r.aspect))
      && numeric(r, ['orb', 'power', 'harmony']) && Number(r.orb) >= 0 && Number(r.power) >= 0;
  });
}

function validDetailsBasic(v: AstroRecord, variant: Variant, coord: MidpointCoord, mundoSystem: MundoSystem): boolean {
  const disp = rec(v.dispositors), anat = rec(v.anatomy), degs = rec(v.degrees), mids = rec(v.midpoints), hrs = rec(v.hourAspects);
  return !!disp && Array.isArray(disp.rows) && disp.rows.length === 7
    && disp.rows.every((item) => { const r = rec(item); return !!r && isStr(r.planet) && Array.isArray(r.chain) && r.chain.length > 0 && r.chain.every(isStr) && (r.end === 'self' || r.end === 'loop'); })
    && (disp.final === null || isStr(disp.final))
    && Array.isArray(v.eminence) && v.eminence.length === 20 && v.eminence.every((item) => { const r = rec(item); return !!r && isInt(r.id) && isStr(r.test) && isStr(r.lord) && typeof r.hit === 'boolean'; })
    && !!anat && Array.isArray(anat.rows) && anat.rows.length === 8 && anat.rows.every((item) => { const r = rec(item); return !!r && isStr(r.point) && validSign(r.sign) && isStr(r.region) && isStr(r.organs) && isInt(r.house) && r.house >= 1 && r.house <= 12; })
    && validSign(rec(anat.sixthCusp)?.sign) && isStr(rec(anat.sixthCusp)?.region)
    && Array.isArray(anat.signs) && anat.signs.length === 12 && anat.signs.every((item) => { const r = rec(item); return !!r && validSign(r.sign) && isStr(r.region); })
    && Array.isArray(v.bindhu) && v.bindhu.length === 15 && v.bindhu.every((item) => {
      const r = rec(item);
      return !!r && isStr(r.point) && isNum(r.lon) && r.lon >= 0 && r.lon < 360 && validSign(r.sign) && isInt(r.degree) && r.degree >= 1 && r.degree <= 30
        && [r.a60, r.a90, r.a120].every((a) => Array.isArray(a) && a.length === 2 && a.every(validSign))
        && Array.isArray(r.a180) && r.a180.length === 1 && r.a180.every(validSign);
    }) && validStats(v.stats, v.bindhu as BindhuRow[])
    && Array.isArray(v.cuspAspects) && v.cuspAspects.every((item) => {
      const r = rec(item);
      return !!r && isStr(r.planet) && isInt(r.house) && r.house >= 1 && r.house <= 12 && MAJOR_ASPECTS.has(r.aspect) && isNum(r.orb) && r.orb >= 0 && r.orb <= 10 && (r.applying === null || typeof r.applying === 'boolean');
    }) && Array.isArray(v.starAspects) && v.starAspects.every((item) => {
      const r = rec(item);
      return !!r && isStr(r.planet) && patternPoints.has(r.planet) && isStr(r.star) && Object.prototype.hasOwnProperty.call(starNames, r.star)
        && MAJOR_ASPECTS.has(r.aspect) && isNum(r.orb) && r.orb >= 0 && r.orb <= 1 && isNum(r.starLon) && r.starLon >= 0 && r.starLon < 360;
    }) && !!degs && Array.isArray(degs.points) && degs.points.length === 15
    && new Set(degs.points.map((item) => rec(item)?.point)).size === 15
    && degs.points.every((item) => { const r = rec(item); return !!r && isStr(r.point) && patternPoints.has(r.point) && validDegreeQuality(r, variant); })
    && Array.isArray(degs.cusps) && degs.cusps.length === 12
    && degs.cusps.every((item, i) => {
      const r = rec(item);
      return !!r && r.house === i + 1 && validDegreeQuality(r, variant) && isStr(r.term) && seven.has(r.term) && isStr(r.face) && seven.has(r.face)
        && validSign(r.duodecimal) && validSign(r.novenaria) && isInt(r.mansion) && r.mansion >= 1 && r.mansion <= 28;
    }) && !!mids && mids.coord === coord && Array.isArray(mids.rows) && mids.rows.length === midpointPairs.length
    && mids.rows.every((item, i) => {
      const r = rec(item);
      return !!r && r.a === midpointPairs[i][0] && r.b === midpointPairs[i][1] && isNum(r.midpoint) && isNum(r.sum)
        && (coord === 'mundane' ? isInt(r.house) && r.house === Math.floor(r.midpoint / 30) + 1 : r.house === undefined);
    }) && !!hrs && hrs.variant === variant && Array.isArray(hrs.bodies) && hrs.bodies.length === hourPoints.length
    && hrs.bodies.every((item, i) => {
      const r = rec(item);
      return !!r && r.id === hourPoints[i] && isNum(r.hourAngle) && r.hourAngle >= -180 && r.hourAngle < 180
        && isNum(r.dec) && r.dec >= -90 && r.dec <= 90 && isNum(r.hour) && r.hour >= 0 && r.hour < 24;
    }) && Array.isArray(hrs.pairs) && hrs.pairs.length === hourPairs.length
    && hrs.pairs.every((item, i) => {
      const r = rec(item);
      return !!r && r.a === hourPairs[i][0] && r.b === hourPairs[i][1] && isNum(r.gap) && r.gap >= 0 && r.gap <= 12
        && (r.aspect === null ? r.orb === null : MAJOR_ASPECTS.has(r.aspect) && isNum(r.orb) && r.orb >= 0 && r.orb < 1);
    }) && validMundo(v.inMundo, mundoSystem);
}

export function validDetails(value: unknown, variant: Variant, coord: MidpointCoord, mundoSystem: MundoSystem, lunarMethod: LunarMethod): value is Details {
  const v = rec(value);
  if (!v || !validDetailsBasic(v, variant, coord, mundoSystem)) return false;
  const acc = rec(v.accidental), hell = rec(v.hellenistic);
  if (!acc || !Array.isArray(acc.rows) || acc.rows.length !== sevenOrder.length) return false;
  if (!acc.rows.every((item, i) => {
    const r = rec(item);
    return !!r && r.planet === sevenOrder[i] && typeof r.peregrine === 'boolean'
      && accidentalColumns.every(([key]) => isInt(r[key]))
      && r.sum === accidentalColumns.slice(0, -1).reduce((sum, [key]) => sum + Number(r[key]), 0);
  })) return false;
  const accRows = acc.rows as AccidentalRow[];
  return acc.geniture === accRows.reduce((best, row) => (row.sum > best.sum ? row : best)).planet
    && validTemperament(v.temperament, variant)
    && Array.isArray(v.sunPhases) && v.sunPhases.length === solarPlanets.length
    && v.sunPhases.every((item, i) => {
      const r = rec(item);
      return !!r && r.planet === solarPlanets[i] && isInt(r.phase) && r.phase >= 1 && r.phase <= 16
        && isStr(r.phaseName) && r.phaseName.length > 0 && isNum(r.elongation) && r.elongation >= -180 && r.elongation < 180
        && isNum(r.hours) && r.hours >= 0 && r.hours <= 12 && isNum(r.ratio) && typeof r.east === 'boolean'
        && isStr(r.grade) && ['heart', 'combust', 'beams', 'free'].includes(r.grade)
        && isStr(r.motion) && ['direct', 'retrograde', 'station'].includes(r.motion)
        && (r.sacred === null || (isStr(r.sacred) && ['sacred', 'profane'].includes(r.sacred)))
        && (r.beams === null || (isStr(r.beams) && ['emerges', 'enters'].includes(r.beams)))
        && (i < 2 ? r.cardan === null && r.currens === null : isInt(r.cardan) && r.cardan >= 1 && r.cardan <= 6 && isStr(r.currens) && ['currens', 'recurrens'].includes(r.currens))
        && (r.nextStation === null ? r.nextTurn === null : isStr(r.nextStation) && r.nextStation.length > 0 && isStr(r.nextTurn) && ['direct', 'retrograde'].includes(r.nextTurn));
    })
    && Array.isArray(v.planetDetails) && v.planetDetails.length === detailPlanets.length
    && v.planetDetails.every((item, i) => {
      const r = rec(item);
      return !!r && r.planet === detailPlanets[i] && typeof r.accelerating === 'boolean' && planetDetailNumbers.every((key) => isNum(r[key]));
    })
    && validAstroDynes(v.astrodynes) && validCrisis(v.crisis) && validFertility(v.fertility) && validLunarDays(v.lunarDays, lunarMethod) && validHyleg(v.hyleg)
    && Array.isArray(v.sect) && v.sect.length === seven.size && new Set(v.sect.map((item) => rec(item)?.planet)).size === seven.size
    && v.sect.every((item) => {
      const r = rec(item);
      return !!r && isStr(r.planet) && seven.has(r.planet) && sectColumns.every(([key]) => typeof r[key] === 'boolean')
        && Array.isArray(r.triplicity) && r.triplicity.length >= 1 && r.triplicity.length <= 3 && r.triplicity.every((name) => isStr(name) && seven.has(name));
    })
    && !!hell && isStr(hell.predominator) && ['Sun', 'Moon', 'Asc'].includes(hell.predominator)
    && Array.isArray(hell.triplicity) && hell.triplicity.length >= 1 && hell.triplicity.length <= 3 && hell.triplicity.every((name) => isStr(name) && seven.has(name))
    && ['oversight', 'domicile', 'nextMoon', 'sectTerm'].every((key) => isStr(hell[key]) && seven.has(hell[key]))
    && Array.isArray(v.slavery) && v.slavery.length === 9 && new Set(v.slavery.map((item) => rec(item)?.id)).size === 9
    && v.slavery.every((item) => {
      const r = rec(item);
      return !!r && isInt(r.id) && r.id >= 1 && r.id <= 9 && isStr(r.test) && Array.isArray(r.planets) && r.planets.every((name) => isStr(name) && seven.has(name));
    })
    && Array.isArray(v.considerations) && v.considerations.length === 13 && new Set(v.considerations.map((item) => rec(item)?.id)).size === 13
    && v.considerations.every((item) => { const r = rec(item); return !!r && isInt(r.id) && r.id >= 1 && r.id <= 13 && isStr(r.test) && typeof r.hit === 'boolean'; })
    && Array.isArray(v.persian) && v.persian.length === seven.size && new Set(v.persian.map((item) => rec(item)?.planet)).size === seven.size
    && v.persian.every((item) => {
      const r = rec(item);
      return !!r && isStr(r.planet) && seven.has(r.planet) && [0, 5].includes(Number(r.ruler)) && [0, 4].includes(Number(r.exalt)) && [0, 3].includes(Number(r.term))
        && [0, 2].includes(Number(r.triplicity)) && [0, 1].includes(Number(r.face)) && isInt(r.place) && r.place >= 1 && r.place <= 12
        && r.sum === Number(r.ruler) + Number(r.exalt) + Number(r.term) + Number(r.triplicity) + Number(r.face) + Number(r.place);
    })
    && Array.isArray(v.receptions) && v.receptions.every((item) => {
      const r = rec(item);
      return !!r && isInt(r.type) && r.type >= 1 && r.type <= 10 && r.name === receptionNames[r.type - 1]
        && isStr(r.a) && isStr(r.b) && seven.has(r.a) && seven.has(r.b) && sevenOrder.indexOf(r.a) < sevenOrder.indexOf(r.b);
    }) && new Set(v.receptions.map((item) => { const r = rec(item); return `${r?.type}:${r?.a}:${r?.b}`; })).size === v.receptions.length
    && Array.isArray(v.relations) && v.relations.length === relationNames.length
    && new Set(v.relations.map((item) => rec(item)?.id)).size === relationNames.length
    && v.relations.every((item) => {
      const r = rec(item);
      return !!r && isInt(r.id) && r.id >= 1 && r.id <= 10 && r.name === relationNames[r.id - 1] && Array.isArray(r.items)
        && r.items.every((entry) => (r.id as number) <= 5
          ? isStr(entry) && seven.has(entry)
          : Array.isArray(entry) && entry.length === 2 && entry.every((name) => isStr(name) && seven.has(name)) && entry[0] !== entry[1]);
    })
    && Array.isArray(v.topics) && v.topics.length === topicNames.length
    && v.topics.every((item, i) => {
      const r = rec(item), scores = rec(r?.scores);
      return !!r && r.id === i + 1 && r.topic === topicNames[i] && !!scores
        && Object.keys(scores).length === seven.size && sevenOrder.every((name) => isInt(scores[name]))
        && Array.isArray(r.winners) && r.winners.join('|') === sevenOrder.filter((name) => scores[name] === Math.max(...sevenOrder.map((p) => Number(scores[p])))).join('|');
    })
    && Array.isArray(v.patterns) && v.patterns.every((item) => {
      const r = rec(item);
      if (!r || !isStr(r.name) || !patternNames.has(r.name) || !Array.isArray(r.corners) || r.corners.length === 0) return false;
      if (!r.corners.every((corner) => Array.isArray(corner) && corner.length > 0 && corner.every((name) => isStr(name) && patternPoints.has(name)))) return false;
      const flat = (r.corners as string[][]).flat();
      return new Set(flat).size === flat.length;
    });
}
