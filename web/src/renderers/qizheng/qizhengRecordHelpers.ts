import type { QizhengBody, QizhengChartData, QizhengRecord, QizhengRootResult } from './qizhengTypes';

export function isPresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

export function asRecord(value: unknown): QizhengRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as QizhengRecord)
    : null;
}

export function asRecordOrEmpty(value: unknown): QizhengRecord {
  return asRecord(value) ?? {};
}

export function asFiniteNumber(value: unknown): number | null {
  if (!isPresent(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function asNormDegree(value: unknown): number | null {
  const n = asFiniteNumber(value);
  if (n === null) return null;
  return ((n % 360) + 360) % 360;
}

export function asString(value: unknown, fallback = ''): string {
  if (value === undefined || value === null) return fallback;
  return typeof value === 'string' ? value : String(value);
}

export function asBodyList(value: unknown): QizhengBody[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is QizhengBody => item !== null && typeof item === 'object');
}

export function extractChartFromRoot(root: unknown): QizhengChartData {
  const r = asRecord(root) as QizhengRootResult | null;
  if (!r) return {};
  const qz = asRecord(r.qizheng);
  if (qz && asRecord(qz.chart)) return asRecord(qz.chart) as QizhengChartData;
  if (asRecord(r.chart)) return asRecord(r.chart) as QizhengChartData;
  if (qz) return qz as QizhengChartData;
  return {};
}
