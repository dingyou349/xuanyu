import { AstroTxtMsg } from '../renderers/astroClassical/astroText.js';
import { starDisplayLabel } from '../planetarium/planetariumStarSearch';
import { throwIfAborted } from '../platform/abort';
import { convertLatToStr, convertLonToStr } from '../platform/horary/astroHelper.js';
import {
  INDIA_SCHOOL_DEFAULTS,
  normalizeIndiaAyanamsa,
  normalizeIndiaHouseSystem,
  normalizeIndiaSchool,
} from '../renderers/vedic/vedicConstants';
import { normalizeHeadlessSource, objectRecord as row, zoneOffsetSeconds } from './source';
import { resolvePlace } from './place';
import type { HeadlessWebContext } from './types';

type Row = Record<string, unknown>;
type Failure = { ok: false; code: string; message: string; retryable?: boolean; data?: unknown };
type Source = Extract<Awaited<ReturnType<typeof normalizeHeadlessSource>>, { ok: true }>['source'];

const skyBodies = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
  'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node'];
const skyMode: Record<string, string> = {
  day: '白昼', civil: '民用晨昏', nautical: '航海晨昏', astronomical: '天文晨昏', night: '夜',
};
const lords: Record<string, string> = {
  Sun: '太阳', Moon: '月亮', Mars: '火星', Mercury: '水星', Jupiter: '木星',
  Venus: '金星', Saturn: '土星', Rahu: '罗睺', Ketu: '计都',
};

function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.filter(item => item && typeof item === 'object' && !Array.isArray(item)) : [];
}
function numberText(value: unknown, decimals = 2): string {
  return value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value))
    ? Number(value).toFixed(decimals) : '—';
}
function northAzimuth(value: unknown): string {
  return value === undefined || value === null ? '—' : numberText((Number(value) + 180) % 360);
}
function uniqueStars(items: unknown, visible: boolean): Row[] {
  const seen = new Set<unknown>();
  return rows(items).filter(star => {
    const id = star.id || star.name;
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return !visible || Number(star.altitudeAppa) > 0;
  });
}
function riseSetText(value: unknown): string {
  if (!value) return '—';
  const rs = row(value);
  return `升 ${row(rs.rise).time || '不升'} / 中天 ${row(rs.transit).time || '—'} / 落 ${row(rs.set).time || '不落'}`;
}
function pointName(id: string) {
  if (id === 'North Node') return '北交';
  if (id === 'South Node') return '南交';
  return (AstroTxtMsg as Record<string, string>)[id] || id;
}

function skyStateText(data: Row, args: Row): string {
  const observer = row(data.observer);
  const location = observer.locationName && observer.locationName !== '未命名地点'
    ? ` ${observer.locationName}` : '';
  const sky = row(data.sky);
  const moon = row(sky.moonPhase);
  const lines = [
    '■ 观测',
    `时间:${observer.date || ''} ${observer.time || ''}(${observer.zone || ''})· 地点:${observer.lat || ''} ${observer.lon || ''}${location}`,
    `天光:${skyMode[String(sky.mode)] || sky.mode || '—'}(太阳高度 ${numberText(sky.sunAltitude)}°)· 月相:${moon.phaseName || '—'},照亮 ${numberText(Number(moon.illumination || 0) * 100, 1)}%,月龄 ${numberText(moon.ageDays, 1)} 日`,
    '', '■ 日月行星',
    '| 天体 | 方位(北起) | 视高度 | 真高度 | 赤经 | 赤纬 | 黄经 | 星等 | 地平 | 升 / 中天 / 落 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  const wanted = Array.isArray(args.bodies) && args.bodies.length ? args.bodies : skyBodies;
  const bodies = rows(data.bodies).filter(body => wanted.includes(body.id))
    .sort((a, b) => wanted.indexOf(a.id) - wanted.indexOf(b.id));
  for (const body of bodies) {
    lines.push(`| ${pointName(String(body.id))} | ${northAzimuth(body.azimuth)}° | ${numberText(body.altitudeAppa)}° | ${numberText(body.altitudeTrue)}° | ${numberText(body.ra)}° | ${numberText(body.decl)}° | ${body.zodiacSign || ''} ${numberText(body.zodiacDegree)}° | ${numberText(body.mag)} | ${body.aboveHorizon ? '地平上' : '地平下'} | ${riseSetText(body.riseSet)} |`);
  }
  const stars = row(data.stars);
  if (args.fixedStars === true) {
    lines.push('', '■ 恒星(星盘用的那组)', '| 星 | 方位(北起) | 视高度 | 赤经 | 赤纬 | 星等 |',
      '| --- | --- | --- | --- | --- | --- |');
    for (const star of uniqueStars(stars.fixed, args.visibleOnly === true)) {
      const magnitude = Array.isArray(star.mag) ? star.mag[0] : star.mag;
      lines.push(`| ${star.name || star.id}(${star.id}) | ${northAzimuth(star.azimuth)}° | ${numberText(star.altitudeAppa)}° | ${numberText(star.ra)}° | ${numberText(star.decl)}° | ${numberText(magnitude)} |`);
    }
  }
  const limit = Number(args.brightestStars) || 0;
  if (limit > 0) {
    const brightest = uniqueStars(stars.catalog, args.visibleOnly === true)
      .sort((a, b) => Number(a.mag) - Number(b.mag)).slice(0, limit);
    lines.push('', `■ 亮星前 ${brightest.length} 颗${args.visibleOnly === true ? '(地平上)' : ''}`,
      '| 星 | 方位(北起) | 视高度 | 赤经(J2000) | 赤纬(J2000) | 星等 | 光谱 |',
      '| --- | --- | --- | --- | --- | --- | --- |');
    for (const star of brightest) {
      const name = starDisplayLabel(star) || [star.name, star.bayer, star.constellation].filter(Boolean).join(' ') || star.id;
      lines.push(`| ${name} | ${northAzimuth(star.azimuth)}° | ${numberText(star.altitudeAppa)}° | ${numberText(star.ra)}° | ${numberText(star.decl)}° | ${numberText(star.mag)} | ${star.spectralClass || ''} |`);
    }
  }
  lines.push('', '方位自正北顺时针;视高度含大气折射;升中落为当地当日。');
  return lines.join('\n');
}

function backendFailed(message: string): Failure {
  return { ok: false, code: 'E_CAST_BACKEND_FAILED', message, retryable: true };
}

async function calculate(runtime: HeadlessWebContext, method: string, params: Row): Promise<Row> {
  throwIfAborted(runtime.signal);
  try {
    return row(await runtime.core(method, params));
  } catch {
    throwIfAborted(runtime.signal);
    return {};
  }
}

function birthParams(source: Source) {
  return {
    date: source.date.replace(/(\d)-(?=\d)/g, '$1/'),
    time: source.time, zone: source.zone, ad: source.ad,
    lat: convertLatToStr(source.latitude), lon: convertLonToStr(source.longitude),
    gpsLat: source.latitude, gpsLon: source.longitude,
  };
}

export async function skyAt(args: Row, runtime: HeadlessWebContext) {
  const { divTime, calendar, place, gpsLat, gpsLon, zone } = args;
  const coordinates = typeof gpsLat === 'number' && typeof gpsLon === 'number' ? { gpsLat, gpsLon } : {};
  const normalized = await normalizeHeadlessSource({
    kind: 'timepoint', gender: 'unknown', divTime, calendar, place, ...coordinates, zone,
  }, runtime);
  if (!normalized.ok) return normalized;
  const { source, assumptions } = normalized;
  const { ad: _ad, ...observer } = birthParams(source);
  const data = await calculate(runtime, 'planetarium/state', {
    ...observer, pos: source.pos || null, hsys: 1, zodiacal: 0, siderealAyanamsa: '',
    doubingSu28: 0, southchart: 0, starLimit: Number(args.brightestStars) > 0 ? 9000 : 0, includeRiseSet: true,
  });
  if (!Array.isArray(data.bodies)) return backendFailed('天文馆数据没取到(需本机计算服务在线)');
  const time = `${source.date.replace(/\//g, '-')} ${source.time}`;
  return { ok: true as const, data: { content: skyStateText(data, args), divTime: time, zone: source.zone },
    summary: `天象 ${time}`, assumptions };
}

export async function castAcg(args: Row, runtime: HeadlessWebContext) {
  const normalized = await normalizeHeadlessSource(args.source, runtime);
  if (!normalized.ok) return normalized;
  const { source } = normalized;
  if (source.record && source.recordType === 'case') {
    return { ok: false as const, code: 'E_ARGS_INVALID', message: '占星地图要一张命盘(record 命盘 cid 或 natal 出生资料),事盘 / 起课时间不适用' };
  }
  let point: { lat: number; lon: number; name?: string } | undefined;
  if (args.point !== undefined) {
    const input = row(args.point);
    if (typeof input.place === 'string' && input.place.trim()) {
      const resolved = await resolvePlace(input.place);
      if (!resolved.place) return { ok: false as const, code: 'E_PLACE_NOT_FOUND', message: `地名「${input.place}」没找到或有歧义` };
      point = { lat: resolved.place.gpsLat, lon: resolved.place.gpsLon, name: resolved.place.name };
    } else if (typeof input.lat === 'number' && Math.abs(input.lat) <= 90 &&
      typeof input.lon === 'number' && Math.abs(input.lon) <= 180) {
      point = { lat: input.lat, lon: input.lon };
    } else {
      return { ok: false as const, code: 'E_ARGS_INVALID', message: 'point 要给 place 或 lat + lon' };
    }
  }
  const { ACG_ROUTE, ACG_POINT_ROUTE, acgRequestContext } = await import('../platform/acg/acgPanelModel');
  const birth = birthParams(source);
  const map = acgRequestContext({
    dateStr: birth.date, timeStr: birth.time, zone: birth.zone, lat: birth.lat, lon: birth.lon,
    chart: { params: { ...birth, name: source.name, pos: source.pos } },
  });
  if (!map) return { ok: false as const, code: 'E_ARGS_INVALID', message: '占星地图出生资料不完整' };
  const data = await calculate(runtime, ACG_ROUTE.slice(1), map.params);
  if (!Object.keys(row(data.planets)).length) return backendFailed('占星地图没算出来(需本机计算服务在线)');

  let report = null;
  if (point) {
    const found = await calculate(runtime, ACG_POINT_ROUTE.slice(1), {
      ...map.params, clickLat: point.lat, clickLon: point.lon, orb: args.orb ?? map.orb,
    });
    if (!Array.isArray(found.hits) || typeof found.lat !== 'number' || typeof found.lon !== 'number') {
      return backendFailed('落点分析没算出来(需本机计算服务在线)');
    }
    report = { ...found, lat: found.lat, lon: found.lon };
  }
  const { buildAcgTextFor } = await import('../platform/acg/acgSnapshot.js');
  const body = buildAcgTextFor({ data, uiState: map.snapshotUiState(report) }).trim();
  const limit = Number(args.maxChars) || 12000;
  const content = body.length > limit ? `${body.slice(0, limit)}\n…(已截断,调大 maxChars 看全文)` : body;
  return { ok: true as const, data: { content, ...(point ? { point } : {}) },
    summary: `占星地图${point ? ` · 落点 ${point.name || `${point.lat},${point.lon}`}` : ''}` };
}

function rectificationReport(data: Row, windowMinutes: number, stepSeconds: number, rpSource: string) {
  const lines = [`■ 校时扫描(窗口 ±${windowMinutes} 分,步长 ${stepSeconds} 秒,RP 取法 ${rpSource})`];
  if (data.resolution) {
    const diag = row(data.resolution);
    const adequacy = diag.adequate ? ' · 充分' : ` · 会整段跳过子主,建议步长 ≤${diag.suggestedStepSeconds}s`;
    lines.push(`步长诊断:单步 Lagna 最大位移 ${diag.maxLagnaDeltaDeg}° / KP 最窄 Sub ${diag.narrowestSubDeg}°${adequacy}`);
  }
  const runs = rows(row(data.runs).lagnaSubLord);
  lines.push('', `■ Lagna 子主区段(${runs.length} 段)`);
  for (const run of runs) {
    const label = lords[String(run.value)] || run.value || '—';
    lines.push(`- ${label}:${run.fromTime} ~ ${run.toTime}(${run.count} 采样)`);
  }
  const candidates = rows(data.top).map(candidate => ({
    time: candidate.time, total: row(candidate.score).total, rp: row(candidate.rp).score,
    pranapada: row(candidate.pranapada).overall, offsetSeconds: candidate.offsetSeconds,
  }));
  lines.push('', `■ Top ${candidates.length} 候选(按判据总分排序)`,
    '| 名次 | 时刻 | 总分 | RP | Pranapada |', '| --- | --- | --- | --- | --- |');
  for (const [index, candidate] of candidates.entries()) {
    lines.push(`| ${index + 1} | ${candidate.time || ''} | ${candidate.total ?? ''} | ${candidate.rp ?? ''} | ${candidate.pranapada || '—'} |`);
  }
  const note = row(data.vara).note;
  if (typeof note === 'string' && note) lines.push('', note);
  if (typeof data.disclaimer === 'string' && data.disclaimer) lines.push('', data.disclaimer);
  lines.push('', '只读参考:要改出生时间请用户在印占页校时器里亲手「采用」。');
  return { candidates, content: lines.join('\n') };
}

export async function rectifyIndia(args: Row, runtime: HeadlessWebContext) {
  const normalized = await normalizeHeadlessSource(args.source, runtime);
  if (!normalized.ok) return normalized;
  const { source } = normalized;
  if (source.record && source.recordType === 'case') {
    return { ok: false as const, code: 'E_ARGS_INVALID', message: '校时要一张命盘(record 命盘 cid 或 natal 出生资料)' };
  }
  const settings = { ...source.record, ...source.params, ...source.settings };
  const school = INDIA_SCHOOL_DEFAULTS[normalizeIndiaSchool(settings.indiaSchool)];
  const hsys = normalizeIndiaHouseSystem(settings.indiaHsys ?? school.hsys);
  const ayanamsa = normalizeIndiaAyanamsa(settings.indiaAyanamsa || school.ayanamsa);
  const windowMinutes = Number(args.windowMinutes) || 30;
  const stepSeconds = Number(args.stepSeconds) || 60;
  const rpSource = args.rpSource === 'candidate' ? 'candidate' : 'anchor';
  const localNow = new Date(runtime.now().getTime() + (zoneOffsetSeconds(source.zone) ?? 0) * 1000);
  const transitDate = localNow.toISOString().slice(0, 10).replace(/-/g, '/');
  const data = await calculate(runtime, 'india/rectification/scan', {
    ...birthParams(source), hsys, indiaHsys: hsys, indiaAyanamsa: ayanamsa, ayanamsa, siderealMode: ayanamsa,
    ...(settings.indiaNodeType === 'true' ? { nodeType: 'true' } : {}),
    chartnum: 1, zodiacal: 1, tradition: settings.tradition ?? 0, predictive: 0, _jyotishRev: 'india_kernel_v10_tables',
    transitDate, tajakaYear: localNow.getUTCFullYear(),
    rectifyWindowMinutes: windowMinutes, rectifyStepSeconds: stepSeconds, rectifyRpSource: rpSource,
  });
  if (data.available !== true || !Array.isArray(data.top)) return backendFailed('校时扫描没算出来(需本机计算服务在线)');
  const output = rectificationReport(data, windowMinutes, stepSeconds, rpSource);
  return { ok: true as const, data: output, summary: `校时扫描 Top ${output.candidates.length}` };
}
