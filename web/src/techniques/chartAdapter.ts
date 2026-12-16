import type { Chart } from '../types';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { projectTechniqueText, runTechnique } from './client';
import { usesSkill, techniqueProviderFingerprint } from './settings';
import type { PilotTechnique, TechniqueInput, TechniqueResult } from './protocol';

const FEMALE_GENDERS: readonly unknown[] = [0, '0', false, 'female', 'Female', '女', '坤造'];
const MALE_GENDERS: readonly unknown[] = [1, '1', true, 'male', 'Male', '男', '乾造'];

function asTechniqueInput(value: unknown): TechniqueInput {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as TechniqueInput) : {};
}

/** Translate transport/display aliases only. The skill owns numeric algorithms. */
function skillBirthInput(params: TechniqueInput): TechniqueInput {
  const { options, ...top } = params || {};
  const input: TechniqueInput = { ...asTechniqueInput(options), ...top };
  const birth = String(input.birth || '').split(/[ T]/);
  input.date = String(input.date || birth[0] || '').replace(/\//g, '-').replace(/^(-?)(\d{1,5})-/, (_match, sign: string, year: string) => `${sign}${year.padStart(4, '0')}-`);
  input.time = input.time || birth[1];
  input.lat = String(input.lat ?? input.latitude ?? '');
  input.lon = String(input.lon ?? input.longitude ?? '');
  if (FEMALE_GENDERS.includes(input.gender)) input.gender = 0;
  else if (MALE_GENDERS.includes(input.gender)) input.gender = 1;
  input.after23NewDay ??= defaultAfter23NewDay();
  input.lateZiHourUseNextDay ??= defaultLateZiHourUseNextDay();
  for (const key of ['birth', 'latitude', 'longitude', 'cityName', 'place', 'kind', 'name', 'id', 'recordType', 'techniqueScope']) delete input[key];
  return input;
}
export function pilotForChart(kind: string): PilotTechnique | null {
  return ['astrology', 'natal', 'pc-astro-natal'].includes(kind) ? 'astrochart' : kind === 'bazi' ? 'bazi' : null;
}
function skillCoreVersion(result: TechniqueResult): string {
  return `horosa-skill@${result.engine.packageVersion}#${result.engine.sourceHash}/adapter-${result.engine.adapterVersion}`;
}
export function techniqueSnapshotMeta(result: TechniqueResult) {
  return { executionProvider: 'horosa-skill', providerFingerprint: techniqueProviderFingerprint(),
    technique: result.technique, engine: result.engine, complete: result.complete,
    input: result.input, missingSections: result.export.missingSections };
}
export async function calculateSkillChart(payload: { kind: string; name: string; params: TechniqueInput }, signal?: AbortSignal): Promise<Chart> {
  const technique = pilotForChart(payload.kind);
  if (!technique || !usesSkill(technique)) throw Error('此命盘未选择Skill试点');
  const result = await runTechnique(technique, skillBirthInput(payload.params), { signal });
  return { kind: payload.kind as Chart['kind'], name: payload.name, params: payload.params as unknown as Chart['params'],
    result: result.data, coreVersion: skillCoreVersion(result), calculatedAt: result.calculatedAt, techniqueResult: result };
}
export async function calculateSkillSolarReturn(params: TechniqueInput, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const input = skillBirthInput(params);
  input.datetime = params.datetime || `${String(params.targetDate)} ${String(params.targetTime || '12:00:00')}`;
  input.dirZone = params.returnZone ?? params.dirZone ?? params.zone;
  input.dirLat = params.returnLat ?? params.dirLat ?? input.lat;
  input.dirLon = params.returnLon ?? params.dirLon ?? input.lon;
  for (const key of ['returnType', 'targetDate', 'targetTime', 'returnZone', 'returnLat', 'returnLon']) delete input[key];
  const result = await runTechnique('solarreturn', input, { signal });
  // Both the page and automatic AI share this boundary. A partial return must
  // remain retryable instead of entering either successful-result cache.
  if (!result.complete) throw Error(`太阳返照结果不完整，请重试${result.export.missingSections.length ? `（缺少：${result.export.missingSections.join('、')}）` : ''}`);
  return { ...result.data, techniqueResult: result };
}
export function skillTextFromChart(chart: { techniqueResult?: unknown } | null | undefined, technique?: PilotTechnique): string | null {
  const result = chart?.techniqueResult as TechniqueResult | undefined;
  return result && (!technique || result.technique === technique) ? projectTechniqueText(result) : null;
}
