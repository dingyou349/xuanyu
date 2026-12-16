import { validateNatalMount } from './natalMountValidation';
import { buildAstroSnapshotContent } from './original/astro/astroAiSnapshot';
import { INDIA_MOUNT_VARGA_OPTIONS } from './original/eastern/AstroConst';
import { pickIndiaVargaBriefLines } from './original/eastern/indiaSnapshot';

type Data = Record<string, unknown>;
type Calculator = (params: Data, signal?: AbortSignal) => Promise<{ result?: Data }>;

/** Starque caps the normalized selection before removing the already mounted main chart. */
export function planIndiaExtraVargas(mainChartnum: unknown, extraVargas: unknown): number[] {
  const values = typeof extraVargas === 'string'
    ? (extraVargas.trim() ? extraVargas.split(/[,，\s]+/) : [])
    : extraVargas;
  if (!Array.isArray(values)) return [];
  const result: number[] = [];
  for (const value of values) {
    const number = parseInt(String(value), 10);
    if (!Number.isFinite(number) || number <= 1 || result.includes(number) ||
        !INDIA_MOUNT_VARGA_OPTIONS.some((option: { value: number }) => option.value === number)) continue;
    if (result.length < 4) result.push(number);
  }
  const main = parseInt(String(mainChartnum), 10);
  return result.filter(number => number !== (Number.isFinite(main) && main > 0 ? main : 1));
}

/** Calculate each selected varga from the same source, then append only its position tables. */
export async function appendIndiaExtraVargas(
  mainText: string, params: Data, fields: Data, calculate: Calculator, signal?: AbortSignal,
): Promise<string> {
  const selected = planIndiaExtraVargas(params.chartnum ?? params.fractal ?? params.indiaChartnum ?? 1, params.indiaExtraVargas);
  if (!mainText || !selected.length) return mainText;
  const { indiaExtraVargas: _selection, ...base } = params;
  const lines: string[] = [];
  for (const chartnum of selected) {
    if (signal?.aborted) throw Error('计算已取消');
    const request = { ...base, chartnum };
    const response = await calculate(request, signal);
    if (signal?.aborted) throw Error('计算已取消');
    const result = response?.result;
    if (!result || typeof result !== 'object') throw Error(`D${chartnum} 附加分盘未返回结果`);
    validateNatalMount(result, request, 'india');
    const text = String(buildAstroSnapshotContent(result, fields) || '');
    const brief: string[] = pickIndiaVargaBriefLines(text, chartnum);
    if (!brief.length) throw Error(`D${chartnum} 附加分盘缺少星曜或宫位`);
    lines.push(...brief);
  }
  const body = [
    '以下为主盘之外另挂的分盘,只列该分盘的宫头与星曜落宫(大运/瑜伽/相位等仍以主盘段为准)。',
    '', ...lines,
  ].map(line => String(line || '').trimEnd()).filter(line => line.trim());
  return `${mainText}\n\n[附加分盘]\n${body.join('\n')}`.replace(/\n{3,}/g, '\n\n').trim();
}
