import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { chartZoneCurrentCivil } from '../../src/renderers/astro/astroOriginalRadixParams';

const cases: any[] = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-relocation-mount-v314-oracle.json.gz')).toString('utf8')).cases;
export const relocationLondon = cases.find(item => item.id === 'london');
export const relocationBirth = cases.find(item => item.id === 'london-birth');
export const relocationChart = { kind: 'astrology', name: '测试命盘', params: relocationBirth.params, result: relocationBirth.natal };
export const relocationAsc = (item: any) => item.result.chart.chart.objects.find((point: any) => point.id === 'Asc').lon;

/** Replay the moving one-year detail table in the reference recording window. */
export function withRelocationReferenceClock(url: RequestInfo | URL, init?: RequestInit, clock?: string): RequestInit | undefined {
  if (!String(url).endsWith('/api/v1/predict/native') || typeof init?.body !== 'string') return init;
  const request = JSON.parse(init.body);
  if (request.method !== 'chartdetails' || request.params.detailTable === 'perfections') return init;
  if (request.params.targetDate != null || request.params.targetTime != null) {
    throw Error('Relocation details must use the current clock by default');
  }
  const captured = clock ? chartZoneCurrentCivil(new Date(clock), request.params.zone) : null;
  return {
    ...init,
    body: JSON.stringify({
      ...request,
      params: { ...request.params, targetDate: captured?.date.replaceAll('-', '/') ?? '2026/11/15',
        targetTime: captured?.time ?? '06:00:00' },
    }),
  };
}

/** UI tests use independently recorded full charts at both real target places. */
export function relocationReference(request: { method: string; params: Record<string, any> }): any {
  const { method, params } = request;
  const lat = method === 'relocation' ? params.relocLat : params.lat;
  const lon = method === 'relocation' ? params.relocLon : params.lon;
  const item = [relocationBirth, relocationLondon].find(row => row.target.relocLat === lat && row.target.relocLon === lon);
  if (!item) throw Error(`Unrecorded synthetic relocation target: ${lat},${lon}`);
  if (method === 'relocation') return structuredClone(item.result);
  if (method === 'chartdetails') return params.detailTable === 'perfections'
    ? { perfections: structuredClone(item.details.perfections) } : structuredClone(item.details);
  throw Error(`Unexpected reference request: ${method}`);
}
