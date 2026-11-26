import { throwIfAborted } from '../platform/abort';
import { electionChartParams, type ElectionGeo } from '../platform/election/electionNative';
import { normalizeChartResult } from '../platform/election/adapters/nativeAstro';
import { horaryResultProblem } from '../platform/horary';
import { HOUSE_SYSTEM_OPTIONS, INDIA_AYANAMSA_OPTIONS } from '../renderers/astroClassical/astroConst.js';
import { classicalBackendOverridesFromPlain } from '../renderers/astroClassical/classicalChartGlobals.js';
import { zodiacalCode } from '../renderers/astroOriginalRadixParams';
import { ayanamsaParamOf, canonicalAyanamsa } from '../renderers/astroSettings/astroCustomAyanamsa';
import { fieldsOfHeadlessRecord, objectRecord, type HeadlessSource, type ToolRecord } from './source';
import type { HeadlessWebContext } from './types';

export const hasValue = (value: unknown) => value !== undefined && value !== null && value !== '';

export function divinationRecordOptions(source: HeadlessSource) {
  const payload = source.record ? fieldsOfHeadlessRecord(source.record).payload : {};
  const params = objectRecord(source.params.options);
  return {
    payload,
    extra: { ...objectRecord(payload.extra), ...objectRecord(source.settings.extra), ...params },
    settings: { ...source.params, ...params, ...source.settings },
  };
}

export function divinationGeo(source: HeadlessSource, settings: ToolRecord, overrides: ToolRecord, hsys: unknown): ElectionGeo {
  const zodiacal = hasValue(overrides.zodiacal) ? overrides.zodiacal : settings.zodiacal ?? 0;
  return { zone: source.zone, lat: source.lat, lon: source.lon, gpsLat: source.latitude, gpsLon: source.longitude,
    hsys: Number(hsys ?? 0), zodiacal: zodiacalCode(zodiacal) ?? undefined,
    siderealAyanamsa: typeof overrides.siderealAyanamsa === 'string' && overrides.siderealAyanamsa.trim()
      ? overrides.siderealAyanamsa.trim() : String(ayanamsaParamOf(settings) ?? ''),
    tradition: Number(settings.tradition ?? 1),
    ...(hasValue(settings.userAyanT0) ? { userAyanT0: Number(settings.userAyanT0) } : {}),
    ...(hasValue(settings.userAyanDeg) ? { userAyanDeg: Number(settings.userAyanDeg) } : {}),
    backendOverrides: classicalBackendOverridesFromPlain(settings),
  };
}

export function validDivinationGeo(geo: ElectionGeo) {
  return HOUSE_SYSTEM_OPTIONS.some((option: { value: number }) => option.value === geo.hsys) &&
    (geo.zodiacal === 0 || geo.zodiacal === 1);
}

export async function castDivinationChart(runtime: HeadlessWebContext, moment: string, location: ElectionGeo) {
  throwIfAborted(runtime.signal);
  const [date, time] = moment.split(' ');
  const params = electionChartParams(date, time, location);
  const envelope = objectRecord(await runtime.requestCore('/api/v1/pc/operations', { version: 1, operation: 'astro.chart', params }));
  throwIfAborted(runtime.signal);
  const response = objectRecord(envelope.response);
  if ((response.ResultCode !== 0 && response.ResultCode !== '0') || !response.Result) throw Error('完整星盘未返回结果');
  const result = objectRecord(response.Result);
  const returned = objectRecord(result.params);
  const actualZodiacal = zodiacalCode(returned.zodiacal ?? objectRecord(result.chart).zodiacal);
  if ((actualZodiacal ?? 0) !== location.zodiacal ||
    (location.zodiacal === 1 && location.siderealAyanamsa &&
      canonicalAyanamsa(ayanamsaParamOf(returned)) !== canonicalAyanamsa(location.siderealAyanamsa)))
    throw Error('星盘返回的黄道或岁差与请求不一致');
  const chart = normalizeChartResult(response.Result, { ...params, gpsLat: location.gpsLat, gpsLon: location.gpsLon });
  const problem = horaryResultProblem(chart);
  if (problem) throw Error(problem);
  return chart;
}

export function divinationChartParamNote(content: string, options: ToolRecord) {
  const label = (entries: ReadonlyArray<{ value: number | string; label: string }>, value: unknown) =>
    entries.find(item => String(item.value) === String(value))?.label ?? String(value);
  const parts: string[] = [];
  if (hasValue(options.hsys)) parts.push(`宫制=${label(HOUSE_SYSTEM_OPTIONS, options.hsys)}`);
  if (hasValue(options.zodiacal)) parts.push(`黄道=${zodiacalCode(options.zodiacal) === 1 ? '恒星黄道' : '回归黄道'}`);
  if (hasValue(options.siderealAyanamsa)) parts.push(`岁差制=${label(INDIA_AYANAMSA_OPTIONS, options.siderealAyanamsa)}`);
  if (!parts.length) return content;
  const lines = content.split('\n');
  const at = /^\[.+\]$/.test(lines[0]) ? 1 : 0;
  lines.splice(at, 0, `盘面参数(本次指定,以此为准;流派说明里的宫制 / 黄道不适用):${parts.join(' · ')}`);
  return lines.join('\n');
}
