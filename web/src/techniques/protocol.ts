import pilot from '../../../shared/techniques/pilot.v1.json';
import enginePin from '../../../backend/skill-bridge/client-pin.json';

export type PilotTechnique = 'astrochart' | 'bazi' | 'solarreturn' | 'rizi';
export type TechniqueInput = Record<string, unknown>;
export interface TechniqueSection { id: string; title: string; body: string }
export interface TechniqueChartObject { id?: string; lon?: number; [key: string]: unknown }
export interface TechniqueChartPayload { objects: TechniqueChartObject[]; [key: string]: unknown }
export interface TechniqueResultData { chart: TechniqueChartPayload; [key: string]: unknown }
export interface TechniqueResult {
  schema: 'horosa.technique.v1'; requestId: string; technique: PilotTechnique;
  input: TechniqueInput; inputNormalized: TechniqueInput; data: TechniqueResultData;
  export: { text: string; sections: TechniqueSection[]; missingSections: string[] };
  engine: { provider: 'horosa-skill'; packageVersion: string; upstreamCommit: string; sourceHash: string; [key: string]: unknown };
  complete: boolean; calculatedAt: string; warnings: string[];
}
const PILOT_TECHNIQUES = pilot.techniques as { id: PilotTechnique; label: string; tool: string; dataKind: string }[];
export const TECHNIQUE_SCHEMA = pilot.schema as TechniqueResult['schema'];
export const PILOT_ENGINE_PIN = enginePin;
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
export function canonicalTechniqueInput(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalTechniqueInput).join(',')}]`;
  if (record(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalTechniqueInput(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
export function validateTechniqueResult(value: unknown, request: { requestId: string; technique: PilotTechnique; input: TechniqueInput }): TechniqueResult {
  if (!record(value) || value.schema !== TECHNIQUE_SCHEMA || value.requestId !== request.requestId || value.technique !== request.technique ||
      canonicalTechniqueInput(value.input) !== canonicalTechniqueInput(request.input)) throw Error('技法响应与请求合同不匹配');
  const data = value.data;
  const engine = value.engine;
  if (!record(data) || !record(value.inputNormalized) || !record(engine) || engine.provider !== 'horosa-skill' ||
      typeof engine.packageVersion !== 'string' || typeof engine.upstreamCommit !== 'string' ||
      typeof engine.sourceHash !== 'string' || !/^[a-f0-9]{64}$/.test(engine.sourceHash) ||
      typeof value.calculatedAt !== 'string' || !Number.isFinite(Date.parse(value.calculatedAt)) ||
      typeof value.complete !== 'boolean' || !Array.isArray(value.warnings) ||
      value.warnings.some((item: unknown) => typeof item !== 'string')) throw Error('技法未返回完整来源与计算数据');
  const exported = value.export;
  if (Object.entries(PILOT_ENGINE_PIN).some(([key, expected]) => engine[key] !== expected))
    throw Error('技法服务版本与已验证版本不匹配，请先完成升级验证');
  if (!record(exported) || typeof exported.text !== 'string' || !exported.text.trim() || !Array.isArray(exported.sections) || !exported.sections.length ||
      exported.sections.some((item: unknown) => !record(item) || typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.body !== 'string') ||
      !Array.isArray(exported.missingSections) || exported.missingSections.some((item: unknown) => typeof item !== 'string') ||
      data.response_view || value.response_view) throw Error('技法未返回完整分段与原始数据');
  const chart = record(data.chart) ? data.chart : null;
  const chartObjects = chart && Array.isArray(chart.objects) ? chart.objects : null;
  if (request.technique === 'astrochart' && !chartObjects?.length) throw Error('本命盘未返回完整星体数据');
  const bazi = record(data.bazi) ? data.bazi : null;
  const fourColumns = bazi && record(bazi.fourColumns) ? bazi.fourColumns : null;
  if (request.technique === 'bazi' && !['year', 'month', 'day', 'time'].every(key => {
    const column = fourColumns?.[key];
    return record(column) && typeof column.ganzi === 'string' && column.ganzi.trim();
  }))
    throw Error('八字未返回完整四柱数据');
  const dirChart = record(data.dirChart) ? data.dirChart : null;
  const dirChartInner = dirChart && record(dirChart.chart) ? dirChart.chart : null;
  const dirChartObjects = dirChartInner && Array.isArray(dirChartInner.objects) ? dirChartInner.objects : null;
  if (request.technique === 'solarreturn' && (!chartObjects?.length || !dirChartObjects?.length || !data.date))
    throw Error('太阳返照未返回真实时刻和完整星盘');
  if (request.technique === 'rizi') {
    const riziResult = record(data.result) ? data.result : null;
    const riziList = riziResult && Array.isArray(riziResult.list) ? riziResult.list : null;
    const dataPersons = Array.isArray(data.persons) ? data.persons : null;
    const inputPersons = Array.isArray(request.input.persons) ? request.input.persons : null;
    const day = record(data.day) ? data.day : null;
    const daySolar = day && record(day.solar) ? day.solar : null;
    const personsMismatch =
      !dataPersons || !inputPersons || dataPersons.length !== inputPersons.length ||
      dataPersons.some((person, index) => {
        const expected = inputPersons[index];
        return !record(person) || !record(expected) || person.id !== expected.id || !record(person.bazi);
      });
    const dayMismatch = !riziList
      ? true
      : riziList.length
        ? !day || daySolar?.ymd !== data.selectedYmd || !riziList.some((row) => record(row) && row.ymd === data.selectedYmd)
        : data.selectedYmd !== null;
    const selectedMismatch = Boolean(request.input.selectedYmd && request.input.selectedYmd !== data.selectedYmd);
    if (!riziResult || !riziList || personsMismatch || dayMismatch || selectedMismatch)
      throw Error('日子馆未返回所选日期的完整结果');
  }
  return value as unknown as TechniqueResult;
}
