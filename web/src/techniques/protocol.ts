import pilot from '../../../shared/techniques/pilot.v1.json';
import enginePin from '../../../backend/skill-bridge/client-pin.json';

export type PilotTechnique = 'astrochart' | 'bazi' | 'solarreturn' | 'rizi';
export type TechniqueInput = Record<string, any>;
export interface TechniqueSection { id: string; title: string; body: string }
export interface TechniqueResult {
  schema: 'horosa.technique.v1'; requestId: string; technique: PilotTechnique;
  input: TechniqueInput; inputNormalized: TechniqueInput; data: Record<string, any>;
  export: { text: string; sections: TechniqueSection[]; missingSections: string[] };
  engine: { provider: 'horosa-skill'; packageVersion: string; upstreamCommit: string; sourceHash: string; [key: string]: unknown };
  complete: boolean; calculatedAt: string; warnings: string[];
}
export const PILOT_TECHNIQUES = pilot.techniques as { id: PilotTechnique; label: string; tool: string; dataKind: string }[];
export const TECHNIQUE_SCHEMA = pilot.schema as TechniqueResult['schema'];
export const PILOT_ENGINE_PIN = enginePin;
export const record = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
export function canonicalTechniqueInput(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalTechniqueInput).join(',')}]`;
  if (record(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalTechniqueInput(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
export function validateTechniqueResult(value: unknown, request: { requestId: string; technique: PilotTechnique; input: TechniqueInput }): TechniqueResult {
  if (!record(value) || value.schema !== TECHNIQUE_SCHEMA || value.requestId !== request.requestId || value.technique !== request.technique ||
      canonicalTechniqueInput(value.input) !== canonicalTechniqueInput(request.input)) throw Error('技法响应与请求合同不匹配');
  if (!record(value.data) || !record(value.inputNormalized) || !record(value.engine) || value.engine.provider !== 'horosa-skill' ||
      typeof value.engine.packageVersion !== 'string' || typeof value.engine.upstreamCommit !== 'string' || !/^[a-f0-9]{64}$/.test(value.engine.sourceHash) ||
      !Number.isFinite(Date.parse(value.calculatedAt)) || typeof value.complete !== 'boolean' || !Array.isArray(value.warnings) ||
      value.warnings.some((item: unknown) => typeof item !== 'string')) throw Error('技法未返回完整来源与计算数据');
  const exported = value.export;
  if (Object.entries(PILOT_ENGINE_PIN).some(([key, expected]) => value.engine[key] !== expected))
    throw Error('技法服务版本与已验证版本不匹配，请先完成升级验证');
  if (!record(exported) || typeof exported.text !== 'string' || !exported.text.trim() || !Array.isArray(exported.sections) || !exported.sections.length ||
      exported.sections.some((item: unknown) => !record(item) || typeof item.id !== 'string' || typeof item.title !== 'string' || typeof item.body !== 'string') ||
      !Array.isArray(exported.missingSections) || exported.missingSections.some((item: unknown) => typeof item !== 'string') ||
      value.data.response_view || value.response_view) throw Error('技法未返回完整分段与原始数据');
  if (request.technique === 'astrochart' && !value.data.chart?.objects?.length) throw Error('本命盘未返回完整星体数据');
  if (request.technique === 'bazi' && !['year', 'month', 'day', 'time'].every(key =>
    record(value.data.bazi?.fourColumns?.[key]) && typeof value.data.bazi.fourColumns[key].ganzi === 'string' && value.data.bazi.fourColumns[key].ganzi.trim()))
    throw Error('八字未返回完整四柱数据');
  if (request.technique === 'solarreturn' && (!value.data.chart?.objects?.length || !value.data.dirChart?.chart?.objects?.length || !value.data.date))
    throw Error('太阳返照未返回真实时刻和完整星盘');
  if (request.technique === 'rizi' && (!record(value.data.result) || !Array.isArray(value.data.result.list) || !Array.isArray(value.data.persons) ||
      !Array.isArray(request.input.persons) || value.data.persons.length !== request.input.persons.length ||
      value.data.persons.some((person: any, index: number) => person.id !== request.input.persons[index].id || !record(person.bazi)) ||
      (value.data.result.list.length ? !record(value.data.day) || value.data.day.solar?.ymd !== value.data.selectedYmd ||
        !value.data.result.list.some((row: any) => row.ymd === value.data.selectedYmd) : value.data.selectedYmd !== null) ||
      (request.input.selectedYmd && request.input.selectedYmd !== value.data.selectedYmd))) throw Error('日子馆未返回所选日期的完整结果');
  return value as TechniqueResult;
}
