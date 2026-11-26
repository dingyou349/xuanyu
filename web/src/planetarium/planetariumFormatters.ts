import { STAR_PROPER_NAMES } from './planetariumStarNames';
import {
  BODY_LABELS,
  BODY_ENGLISH_LABELS,
} from './planetariumConstants';
import {
  formatDeg,
  formatNumber,
  normalizeDegrees,
} from './planetariumMath';

export const ZODIAC_LABELS_CN = ['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];
export const ZODIAC_LABELS_EN = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];

export function formatMag(val: any): string {
  if (val === undefined || val === null || val === '' || Number.isNaN(Number(val))) {
    return '--';
  }
  return `${Math.round(Number(val) * 100) / 100}`;
}

export function formatRa(val: any): string {
  if (val === undefined || val === null || Number.isNaN(Number(val))) {
    return '--';
  }
  const total = Math.round(((((Number(val) / 15) % 24) + 24) % 24) * 3600) % (24 * 3600);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}h ${`${m}`.padStart(2, '0')}m ${`${s}`.padStart(2, '0')}s`;
}

export function formatHourAngle(deg: any): string {
  if (deg === undefined || deg === null || Number.isNaN(Number(deg))) {
    return '--';
  }
  let d = ((Number(deg) % 360) + 360) % 360;
  if (d > 180) { d -= 360; }
  const hours = d / 15;
  const sign = hours < 0 ? '-' : '+';
  const abs = Math.abs(hours);
  const h = Math.floor(abs);
  const m = Math.round((abs - h) * 60);
  const mm = m === 60 ? 0 : m;
  const hh = m === 60 ? h + 1 : h;
  return `${sign}${hh}h${`${mm}`.padStart(2, '0')}m`;
}

export function starProperName(star: any): string | null {
  if (!star) return null;
  const id = star.id;
  let hr = star.hr;
  if ((hr === undefined || hr === null) && typeof id === 'string') {
    const m = id.match(/(\d+)\s*$/);
    if (m) hr = m[1];
  }
  const names = STAR_PROPER_NAMES as Record<string, any>;
  const e = (id && names[id])
    || ((hr !== undefined && hr !== null) && names[`HR${hr}`])
    || ((hr !== undefined && hr !== null) && names[`${hr}`]);
  return e ? (e.zh || e.proper) : null;
}

export function valuePresent(value: any): boolean {
  return !(value === undefined || value === null || value === '' || value === '--');
}

export function joinParts(parts: any[], sep = ' · '): string {
  return (parts || []).filter(valuePresent).join(sep);
}

export function angularDistance(start: any, end: any): number {
  return normalizeDegrees(Number(end) - Number(start));
}

export function circularMidpoint(start: any, end: any): number {
  return normalizeDegrees(Number(start) + angularDistance(start, end) / 2);
}

export function su28DisplayName(item: any): string {
  const name = item && (item.name || item.id);
  if (!name) return '宿';
  return `${name}`.indexOf('宿') >= 0 ? `${name}` : `${name}宿`;
}

export function houseDisplayName(item: any, idx: number): string {
  const raw = item && (item.id || item.name || item.label);
  const match = raw !== undefined && raw !== null ? `${raw}`.match(/\d+/) : null;
  const num = match ? Number(match[0]) : idx + 1;
  return `${Number.isFinite(num) && num > 0 ? num : idx + 1}宫`;
}

export function preferredVisiblePoint(points: any[]): any {
  const visible = (points || []).filter((point: any) => Number(point && point.altitudeAppa) > 0);
  const pool = visible.length ? visible : (points || []);
  if (!pool.length) return null;
  return pool[Math.floor(pool.length / 2)];
}

export function allAboveHorizon(items: any[]): boolean {
  return (items || []).every((item: any) => Number(item && item.altitudeAppa) > 0);
}

export function shouldShowModeBoundItem(item: any, viewMode: string, showBelowHorizon: boolean): boolean {
  if (!item || !item.visibilityMode) return true;
  if (showBelowHorizon) return true;
  if (item.visibilityMode === 'allAbove') {
    return viewMode === 'orbit' || allAboveHorizon(item.lastProjectedSources || item.visibilitySources);
  }
  if (item.visibilityMode === 'sourceAbove') {
    const source = item.lastProjectedSource || item.lastProjected || item.source;
    return viewMode === 'orbit' || Number(source && source.altitudeAppa) > 0;
  }
  return true;
}

export function bodyName(item: any): string {
  if (!item) return '天体';
  const labels = BODY_LABELS as Record<string, string>;
  return labels[item.id] || item.displayName || item.name || item.properName || item.bayer || item.id || '天体';
}

export function bodyEnglishName(item: any): string {
  if (!item) return '--';
  const engLabels = BODY_ENGLISH_LABELS as Record<string, string>;
  if (engLabels[item.id]) return engLabels[item.id];
  return joinParts([item.name && item.name !== item.displayName ? item.name : null, item.id], ' / ') || '--';
}

export function objectType(item: any): string {
  if (!item) return '--';
  if (item.kind === 'catalogStar') return '裸眼恒星';
  if (item.layer === 'su28') return '二十八宿星点';
  if (item.layer === 'beidou') return '北斗星点';
  if (item.layer === 'body') {
    if (item.id === 'Earth') return '地球/观测点';
    if (item.id === 'Sun') return '太阳';
    if (item.id === 'Moon') return '月亮';
    if (['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].indexOf(item.id) >= 0) return '七政行星';
    if (['Uranus', 'Neptune', 'Pluto'].indexOf(item.id) >= 0) return '现代外行星';
    if (item.id === 'North Node' || item.id === 'South Node') return '月交点';
    return item.type || '天体';
  }
  return item.type || item.kind || item.layer || '--';
}

export function layerLabel(item: any): string {
  const layer = item && item.layer;
  return ({
    body: '太阳系天体',
    stars: '裸眼恒星',
    su28: '二十八宿',
    beidou: '北斗',
  } as Record<string, string>)[layer] || layer || '--';
}

export function catalogIdText(item: any): string {
  if (!item) return '--';
  const parts: string[] = [];
  if (item.id) parts.push(item.id);
  if (item.bayer) parts.push(`拜耳 ${item.bayer}`);
  if (item.flamsteed) parts.push(`弗兰斯蒂德 ${item.flamsteed}`);
  if (item.constellation) parts.push(`星座 ${item.constellation}`);
  return parts.join(' / ') || '--';
}

export function zodiacInfoForLon(lon: any): {
  zodiacSign: string;
  zodiacSignId: string;
  zodiacDegree: number;
  sign: string;
  signlon: number;
} {
  const norm = ((Number(lon) % 360) + 360) % 360;
  const idx = Math.floor(norm / 30) % 12;
  return {
    zodiacSign: ZODIAC_LABELS_CN[idx],
    zodiacSignId: ZODIAC_LABELS_EN[idx],
    zodiacDegree: norm - idx * 30,
    sign: ZODIAC_LABELS_EN[idx],
    signlon: norm - idx * 30,
  };
}

export function houseForLon(lon: any, houses: any[]): number | null {
  if (!houses || houses.length < 12) return null;
  const norm = ((Number(lon) % 360) + 360) % 360;
  for (let i = 0; i < 12; i++) {
    const start = ((Number(houses[i].lon) % 360) + 360) % 360;
    const end = ((Number(houses[(i + 1) % 12].lon) % 360) + 360) % 360;
    if (start <= end) {
      if (norm >= start && norm < end) return i + 1;
    } else {
      if (norm >= start || norm < end) return i + 1;
    }
  }
  return null;
}

export function zodiacPositionText(item: any): string {
  if (!item) return '--';
  if (valuePresent(item.zodiacSign) || valuePresent(item.zodiacDegree)) {
    return `${item.zodiacSign || ''} ${formatDeg(item.zodiacDegree)}`.trim();
  }
  if (valuePresent(item.sign) || valuePresent(item.signlon)) {
    return `${item.sign || ''} ${formatDeg(item.signlon)}`.trim();
  }
  return '--';
}

/** Translate the ephemeris' south-based azimuth for presentation. */
export function northBasedAzimuth(azimuth: number | string | null | undefined): number | null {
  if (azimuth == null || azimuth === "" || !Number.isFinite(Number(azimuth))) return null;
  return normalizeDegrees(Number(azimuth) + 180);
}

export function skyPositionText(item: any): string {
  return joinParts([
    `高度 ${formatDeg(item && item.altitudeAppa)}`,
    `方位 ${formatDeg(northBasedAzimuth(item?.azimuth))}`,
  ]);
}

export function equatorialText(item: any): string {
  return joinParts([
    `赤经 ${formatRa(item && item.ra)}`,
    `赤纬 ${formatDeg(item && item.decl)}`,
  ]);
}

export function eclipticText(item: any): string {
  return joinParts([
    `黄经 ${formatDeg(item && item.lon)}`,
    `黄纬 ${formatDeg(item && item.lat)}`,
  ]);
}

export function spectralText(item: any): string {
  return joinParts([
    item && item.spectralClass ? `光谱 ${item.spectralClass}` : null,
    item && valuePresent(item.colorTemperature) ? `色温 ${Math.round(Number(item.colorTemperature))}K` : null,
    item && valuePresent(item.colorIndex) ? `B-V ${formatNumber(item.colorIndex, 2)}` : null,
  ]);
}

export function moonPhaseText(phase: any): string {
  if (!phase) return '--';
  return joinParts([
    phase.phaseName || phase.name,
    valuePresent(phase.illumination) ? `照明 ${Math.round(Number(phase.illumination) * 100)}%` : null,
    valuePresent(phase.ageDays) ? `月龄 ${formatNumber(phase.ageDays, 1)}天` : null,
    valuePresent(phase.phaseAngle) ? `相位角 ${formatDeg(phase.phaseAngle)}` : null,
  ]);
}

export function objectDescription(item: any): string {
  if (!item) return '';
  if (item.kind === 'catalogStar') {
    return '裸眼恒星星表中的恒星，位置按当前时间与观测地投影到地平坐标。';
  }
  if (item.layer === 'su28') {
    return '二十八宿图层星点，随当前时间与观测地投影到真实可见天空。';
  }
  if (item.layer === 'beidou') {
    return '北斗图层星点，连线与星点共同随天球旋转更新。';
  }
  if (item.layer === 'body') {
    if (item.id === 'Sun' || item.id === 'Moon' || ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'].indexOf(item.id) >= 0) {
      const src = String(item.ephemerisSource || '');
      if (/chart3d|swiss/i.test(src)) {
        return `${bodyName(item)}的位置来自原生瑞士星历（chart3d），并按当前经纬度与时刻换算为地平坐标。`;
      }
      // 没有真实星历来源的点不应出现；出现时如实说明未取数，绝不冒充精确结果
      return `${bodyName(item)}的真实星历未取数（需原生端 chart3d）；本页不显示近似行星位置。`;
    }
    if (item.id === 'North Node' || item.id === 'South Node') {
      return `${bodyName(item)}为月球轨道与黄道的交点，按当前星盘时间显示其黄道位置。`;
    }
  }
  return '';
}

export function detailRowsForItem(item: any, moonPhase: any): [string, string][] {
  if (!item) return [];
  const isBody = item.layer === 'body';
  const isStar = item.kind === 'catalogStar' || item.layer === 'stars';
  const isTraditional = item.layer === 'su28' || item.layer === 'beidou';
  const houseRaw = item.house;
  const houseNum = (typeof houseRaw === 'number') ? houseRaw
    : (typeof houseRaw === 'string' ? (houseRaw.match(/\d+/) || [null])[0] : null);
  const chartPosition = joinParts([
    zodiacPositionText(item),
    valuePresent(houseNum) ? `第${houseNum}宫` : null,
    valuePresent(item.su28) ? `${item.su28}` : null,
  ]);
  const rows: [string, string][] = [
    ['具体名称', bodyName(item)],
    ['类型', objectType(item)],
    ['图层', layerLabel(item)],
    ['编号/别名', isStar ? catalogIdText(item) : bodyEnglishName(item)],
    ['可见性', visibilityText(item)],
    ['地平坐标', skyPositionText(item)],
    ['赤道坐标', equatorialText(item)],
    ['黄道坐标', eclipticText(item)],
    ['星盘位置', chartPosition],
    ['星等', formatMag(item.mag)],
    ['光谱/色温', spectralText(item)],
    ['黄经速度', valuePresent(item.lonspeed) ? `${formatNumber(item.lonspeed, 4)}°/日` : '--'],
  ];
  if (item.id === 'Moon') {
    rows.push(['月相', moonPhaseText(moonPhase)]);
  }
  if (isTraditional && valuePresent(item.su28)) {
    rows.push(['所属宿', item.su28]);
    if (item.distanceStar) rows.push(['距星', item.distanceStar]);
  }
  if (isBody && valuePresent(item.sign)) {
    rows.push(['占星星座', joinParts([item.sign, valuePresent(item.signlon) ? formatDeg(item.signlon) : null], ' ')]);
  }
  rows.push(['说明', objectDescription(item)]);
  return rows.filter((row) => {
    const value = row[1];
    return valuePresent(value) && value !== '高度 -- · 方位 --' && value !== '赤经 -- · 赤纬 --' && value !== '黄经 -- · 黄纬 --';
  });
}

export function visibilityText(item: any): string {
  if (!item) return '--';
  const state = item.horizonState || (Number(item.altitudeAppa || 0) > 0 ? '可见' : '不可见');
  return item.visible === false ? `${state} · 条件不佳` : state;
}

export function moonPhaseGlyph(phase: any): string {
  if (!phase) return '○';
  const angle = Number(phase.phaseAngle || 0);
  if (angle < 22.5 || angle >= 337.5) return '●';
  if (angle < 67.5) return '☽';
  if (angle < 112.5) return '◐';
  if (angle < 157.5) return '◑';
  if (angle < 202.5) return '○';
  if (angle < 247.5) return '◐';
  if (angle < 292.5) return '◑';
  return '☾';
}
