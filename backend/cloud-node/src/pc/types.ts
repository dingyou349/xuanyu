export type Json = null | boolean | number | string | Json[] | JsonObject;
export interface JsonObject { [key: string]: Json }
export interface PcRestorePreferenceRule { requiredKeys: string[]; optionalKeys: string[] }
export type PcOperationId = 'astro.chart' | 'astro.analysis' | 'calendar.jdn-date';
export interface PcOperationRequest { version: 1; operation: PcOperationId; params: JsonObject }
export interface PcOperationResult {
  version: 1; operation: PcOperationId; input: JsonObject; response: JsonObject;
  coreVersion: string; receivedAt: string;
}
export interface PcDateSnapshot {
  zone: string; ad: -1 | 1; year: number; month: number; date: number;
  hour: number; minute: number; second: number; jdn: number;
}
export type EncodedPcValue =
  | { t: 'undefined' } | { t: 'null' }
  | { t: 'boolean'; v: boolean } | { t: 'number'; v: number } | { t: 'string'; v: string }
  | { t: 'array'; v: EncodedPcValue[] }
  | { t: 'object'; v: [string, EncodedPcValue][] }
  | { t: 'date'; v: PcDateSnapshot };
export interface PcDateAdapter {
  is(value: unknown): boolean;
  snapshot(value: unknown): PcDateSnapshot;
  restore(snapshot: PcDateSnapshot): unknown;
}
export interface PcResultBundle {
  format: 'horosa-pc-result'; version: 1; workflow: 'astro.natal';
  source: { pcGitHead: string; uiFingerprint: string; copyManifestSha256: string };
  primary: PcOperationResult; supplemental: PcOperationResult[];
  restore: {
    baselineDate: PcDateSnapshot; fields: EncodedPcValue; app: EncodedPcValue;
    preferences: JsonObject; view: EncodedPcValue;
  };
}
export interface PcChart {
  calculationFormat: 'pc-v1'; kind: 'pc-astro-natal'; name: string;
  params: JsonObject; result: PcResultBundle; coreVersion: string; calculatedAt: string;
}
export interface ScopedPreferences {
  begin(snapshot?: JsonObject): void;
  getItem(key: string): string | null;
  setItem(key: string, text: string): void;
  removeItem(key: string): void;
  snapshot(): JsonObject;
  commitDevicePreference(key: string, text: string): void;
}
export interface SourceFieldFactory {
  newEmptyFields(): Record<string, unknown>;
  fieldsToParams(fields: Record<string, unknown>): JsonObject;
  newCurrentFields(nowDate: unknown): Record<string, unknown>;
  applyRecordToFields(baseFields: Record<string, unknown>, record: JsonObject): Record<string, unknown>;
  restoreNatalRecord(baseFields: Record<string, unknown>, record: JsonObject, memoType: number):
    { fields: Record<string, unknown>; memo: unknown; memoType: number };
  enrichSourceResult(primary: JsonObject, fields: Record<string, unknown>, chartId: string): JsonObject;
}
