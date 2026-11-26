// @ts-nocheck —— vendored 自仓库根 pc-contract/（其 tsconfig 未开 noUncheckedIndexedAccess）；
// 行为等价性由 backend/cloud-node/test/pc-api.test.ts 与 charts 的 pc-v1 用例覆盖。
import { validateEncodedPcContexts, validatePcDateSnapshot } from './codec.js';
import type { Json, JsonObject, PcChart, PcOperationId, PcOperationRequest, PcOperationResult, PcRestorePreferenceRule } from './types.js';

interface Rule {
  rule: string; values?: Json[]; maxBytes?: number; maxCodepoints?: number; minCodepoints?: number;
  min?: number; max?: number; exclusiveMin?: number; maxItems?: number; allowedKeys?: string[];
  maxAbsDegrees?: number; directions?: string[]; separatorByOperation?: Record<string, string>;
  rows?: number; cellsPerRow?: number; tupleSize?: number; planetIds?: string[];
  widthExclusiveMin?: number; widthMax?: number; rowSum?: number; tolerance?: number;
}
interface OperationRegistry {
  timestamp: { pattern: string; semantics: 'strict-gregorian-utc'; maxFractionDigits: number; leapSeconds: boolean };
  maxParamsBytes: number; maxRestoreBytes: number; maxRestoreDepth: number; maxRestoreNodes: number;
  sourceIdentity: { pcGitHead: string; uiFingerprint: string };
  operations: Record<PcOperationId, { required: string[]; fields: Record<string, Rule> }>;
  workflows: { 'astro.natal': {
    requiredVariants: { ownKey: string; presence: string; value?: boolean }[];
    requiredLiteral: Record<string, Json>; echoedKeys: string[];
    equalVariantsExceptOwnKey: { variants: number[]; key: string };
    restorePreferences: PcRestorePreferenceRule;
  } };
}
let operationRegistry: OperationRegistry | null = null;
export function initPcRegistry(json: unknown): void { operationRegistry = json as OperationRegistry; }
function reg(): OperationRegistry {
  if (operationRegistry === null) throw new Error('PC registry not initialized');
  return operationRegistry;
}
const MAX_RESULT_BYTES = 8 * 1024 * 1024;
function invalid(reason: string): never { throw new Error(`Invalid PC calculation: ${reason}`); }
function utf8(value: string): number { return new TextEncoder().encode(value).length; }
function ownEntries(value: unknown): [string, unknown][] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid('expected plain object');
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) invalid('unsupported prototype');
  if (Object.getOwnPropertySymbols(value).length) invalid('symbol key');
  return Object.entries(Object.getOwnPropertyDescriptors(value)).map(([key, descriptor]) => {
    if (!('value' in descriptor) || !descriptor.enumerable) invalid('accessor or hidden key');
    return [key, descriptor.value];
  });
}
function exactObject(value: unknown, keys: string[], optional: string[] = []): Record<string, unknown> {
  const entries = ownEntries(value);
  if (keys.some(key => !entries.some(([actual]) => key === actual))
    || entries.some(([key]) => !keys.includes(key) && !optional.includes(key))) invalid('object key set');
  return Object.fromEntries(entries);
}
function denseArray(value: unknown): unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) invalid('expected dense array');
  if (Object.getOwnPropertySymbols(value).length) invalid('symbol key');
  const descriptors: Record<string, PropertyDescriptor> = Object.getOwnPropertyDescriptors(value);
  if (!('value' in descriptors.length) || value.length > reg().maxRestoreNodes
    || Object.keys(descriptors).length !== value.length + 1) invalid('array size, hole or extra key');
  return Array.from({ length: value.length }, (_, index) => {
    const descriptor = descriptors[String(index)];
    if (!descriptor || !('value' in descriptor) || !descriptor.enumerable) invalid('array accessor or hole');
    return descriptor.value;
  });
}
function plainJson(value: unknown): asserts value is Json {
  const active = new Set<object>();
  let nodes = 0;
  function check(input: unknown, depth: number): void {
    if (depth > reg().maxRestoreDepth || ++nodes > reg().maxRestoreNodes) invalid('JSON depth or node limit');
    if (input === null || typeof input === 'string' || typeof input === 'boolean') return;
    if (typeof input === 'number' && Number.isFinite(input)) return;
    if (input === null || typeof input !== 'object') invalid('non-JSON value');
    if (active.has(input)) invalid('JSON cycle');
    active.add(input);
    try {
      const values = Array.isArray(input) ? denseArray(input) : ownEntries(input).map(([, item]) => item);
      values.forEach(item => check(item, depth + 1));
    } finally { active.delete(input); }
  }
  check(value, 0);
}
function plainJsonObject(value: unknown): JsonObject {
  ownEntries(value); plainJson(value);
  return value as JsonObject;
}
function text(value: unknown, min: number, max: number): void {
  if (typeof value !== 'string' || Array.from(value).length < min || Array.from(value).length > max) invalid('text length/type');
}
function finite(value: unknown, rule: Rule): void {
  if (typeof value !== 'number' || !Number.isFinite(value)
    || value < (rule.min ?? -Infinity) || value > (rule.max ?? Infinity)
    || value <= (rule.exclusiveMin ?? -Infinity)) invalid('finite number domain');
}
function coordinate(value: unknown, rule: Rule): void {
  if (typeof value !== 'string' || utf8(value) > rule.maxBytes!) invalid('coordinate text');
  const input = value.trim().toUpperCase();
  const decimal = '\\d+(?:\\.\\d+)?';
  let number: number;
  if (new RegExp(`^[+-]?${decimal}$`).test(input)) number = Number(input);
  else {
    const trailing = new RegExp(`^(${decimal})([NSEW])$`).exec(input);
    const directionDms = /^(\d+)([NSEW])(\d+)(?::(\d+))?$/.exec(input);
    const colonDms = /^([+-]?\d+):(\d+)(?::(\d+))?$/.exec(input);
    if (trailing) {
      if (!rule.directions!.includes(trailing[2])) invalid('coordinate axis');
      number = Number(trailing[1]) * ('SW'.includes(trailing[2]) ? -1 : 1);
    } else if (directionDms || colonDms) {
      const degrees = Number((directionDms || colonDms)![1]);
      const minute = Number(directionDms ? directionDms[3] : colonDms![2]);
      const second = Number((directionDms ? directionDms[4] : colonDms![3]) ?? 0);
      if (minute > 59 || second > 59) invalid('coordinate minute/second');
      if (directionDms && !rule.directions!.includes(directionDms[2])) invalid('coordinate axis');
      const sign = directionDms ? ('SW'.includes(directionDms[2]) ? -1 : 1) : (colonDms![1].startsWith('-') ? -1 : 1);
      number = sign * (Math.abs(degrees) + minute / 60 + second / 3600);
    } else invalid('coordinate grammar');
  }
  if (!Number.isFinite(number) || Math.abs(number) > rule.maxAbsDegrees!) invalid('coordinate range');
}
function validateRule(value: Json, rule: Rule, operation: PcOperationId): void {
  switch (rule.rule) {
    case 'literal-enum': case 'source-binary-flag':
      if (!rule.values!.some(expected => value === expected)) invalid('literal enum'); return;
    case 'number-or-decimal-integer-string-enum': {
      const number = typeof value === 'string' && /^[+-]?\d+$/.test(value) ? Number(value) : value;
      if (typeof number !== 'number' || !Number.isFinite(number) || !rule.values!.some(expected => number === expected)) invalid('source integer enum');
      return;
    }
    case 'boolean': if (typeof value !== 'boolean') invalid('boolean'); return;
    case 'nullable-text': if (value === null) return;
      text(value, rule.minCodepoints ?? 0, rule.maxCodepoints!); return;
    case 'text': text(value, rule.minCodepoints ?? 0, rule.maxCodepoints!); return;
    case 'nullable-text-or-text-array':
      if (value === null) return;
      if (Array.isArray(value)) {
        if (value.length > rule.maxItems!) invalid('text array size');
        value.forEach(item => text(item, 0, rule.maxCodepoints!));
      } else text(value, 0, rule.maxCodepoints!);
      return;
    case 'source-date': {
      const separator = rule.separatorByOperation![operation];
      if (typeof value !== 'string' || utf8(value) > rule.maxBytes!
        || !new RegExp(`^-?[1-9]\\d{0,4}${separator}(0[1-9]|1[0-2])${separator}(0[1-9]|[12]\\d|3[01])$`).test(value)) invalid('source date');
      return;
    }
    case 'source-clock':
      if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value)) invalid('source clock'); return;
    case 'source-offset':
      if (typeof value !== 'string' || !/^[+-]\d{2}:[0-5]\d$/.test(value)) invalid('source offset'); return;
    case 'source-coordinate': coordinate(value, rule); return;
    case 'finite-number': finite(value, rule); return;
    case 'finite-number-or-decimal-string': {
      const number = typeof value === 'string' && utf8(value) <= rule.maxBytes! && /^[+-]?\d+(?:\.\d+)?$/.test(value) ? Number(value) : value;
      finite(number, rule); return;
    }
    case 'closed-finite-number-object':
      for (const [key, number] of Object.entries(plainJsonObject(value))) {
        if (!rule.allowedKeys!.includes(key)) invalid('unknown numeric object key');
        finite(number, rule);
      }
      return;
    case 'enum-array':
      if (!Array.isArray(value) || value.length > rule.maxItems!) invalid('enum array');
      value.forEach(item => { if (!rule.values!.some(expected => expected === item)) invalid('enum array item'); }); return;
    case 'finite-angle-array':
      if (!Array.isArray(value) || value.length > rule.maxItems!) invalid('angle array');
      value.forEach(item => finite(item, rule)); return;
    case 'source-terms-table':
      if (!Array.isArray(value) || value.length !== rule.rows!) invalid('terms rows');
      for (const row of value) {
        if (!Array.isArray(row) || row.length !== rule.cellsPerRow!) invalid('terms cells');
        let sum = 0;
        for (const tuple of row) {
          if (!Array.isArray(tuple) || tuple.length !== rule.tupleSize! || typeof tuple[0] !== 'string'
            || !rule.planetIds!.includes(tuple[0])) invalid('terms tuple');
          finite(tuple[1], { rule: 'finite-number', exclusiveMin: rule.widthExclusiveMin, max: rule.widthMax });
          sum += tuple[1] as number;
        }
        if (Math.abs(sum - rule.rowSum!) > rule.tolerance!) invalid('terms sum');
      }
      return;
    default: invalid(`unknown registry rule ${rule.rule}`);
  }
}
function validateDateSign(params: JsonObject): void {
  if (Object.hasOwn(params, 'ad') && typeof params.date === 'string'
    && Number(params.ad) !== (params.date.startsWith('-') ? -1 : 1)) invalid('ad disagrees with signed date');
}
export function validatePcOperation(value: unknown): asserts value is PcOperationRequest {
  const request = exactObject(value, ['version', 'operation', 'params']);
  if (request.version !== 1 || typeof request.operation !== 'string' || !Object.hasOwn(reg().operations, request.operation)) invalid('operation envelope');
  const operation = request.operation as PcOperationId;
  const definition = reg().operations[operation];
  const params = plainJsonObject(request.params);
  if (utf8(JSON.stringify(params)) > reg().maxParamsBytes) invalid('params exceeds 512 KiB');
  for (const required of definition.required) if (!Object.hasOwn(params, required)) invalid(`missing ${required}`);
  for (const [key, input] of Object.entries(params)) {
    const rule = Object.hasOwn(definition.fields, key) ? definition.fields[key] : undefined;
    if (!rule) invalid(`unknown parameter ${key}`);
    validateRule(input, rule, operation);
  }
  validateDateSign(params);
}
function timestamp(value: unknown): void {
  if (typeof value !== 'string' || value.length > 80
    || new RegExp(reg().timestamp.pattern).exec(value)?.[0] !== value) invalid('timestamp');
  const year = Number(value.slice(0, 4)), month = Number(value.slice(5, 7)), day = Number(value.slice(8, 10));
  const hour = Number(value.slice(11, 13)), minute = Number(value.slice(14, 16)), second = Number(value.slice(17, 19));
  // Date.UTC remaps years 0..99. A private explicit epoch and setUTCFullYear avoids that quirk.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day
    || date.getUTCHours() !== hour || date.getUTCMinutes() !== minute || date.getUTCSeconds() !== second) invalid('timestamp date');
}
export function validatePcOperationResult(value: unknown): asserts value is PcOperationResult {
  const result = exactObject(value, ['version', 'operation', 'input', 'response', 'coreVersion', 'receivedAt']);
  validatePcOperation({ version: result.version, operation: result.operation, params: result.input });
  text(result.coreVersion, 1, 160); timestamp(result.receivedAt);
  const response = plainJsonObject(result.response);
  if (utf8(JSON.stringify(response)) > MAX_RESULT_BYTES) invalid('response exceeds 8 MiB');
  if (response.ResultCode !== 0 && response.ResultCode !== '0') invalid('unsuccessful ResultCode');
  const body = plainJsonObject(response.Result);
  if (result.operation === 'astro.chart') {
    plainJsonObject(body.params);
    const chart = plainJsonObject(body.chart);
    if (!Array.isArray(chart.objects) || !Array.isArray(chart.houses)) invalid('source chart structure');
  } else if (result.operation === 'astro.analysis') {
    if (!Array.isArray(body.patterns) || !Array.isArray(body.fixedStarHits)) invalid('source analysis structure');
    plainJsonObject(body.classicalPatterns); plainJsonObject(body.egyptianCalendar);
  } else {
    if (typeof body.date !== 'string') invalid('source calendar structure');
    const parts = body.date.split(' ');
    if (parts.length !== 2) invalid('source calendar date');
    validateRule(parts[0], reg().operations['astro.analysis'].fields.date, 'astro.analysis');
    validateRule(parts[1], reg().operations['astro.analysis'].fields.time, 'astro.analysis');
  }
}
function semantic(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(semantic).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${semantic(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
function sourceEcho(params: JsonObject): JsonObject {
  // Exact AstroExtraCommon.chartParams date/time fallback; raw response is untouched.
  const birth = params.birth || '';
  if (typeof birth !== 'string') invalid('source birth fallback');
  const parts = birth.split(' ');
  const date = params.date || parts[0];
  const time = params.time || parts[1] || '12:00:00';
  validateRule(date, reg().operations['astro.analysis'].fields.date, 'astro.analysis');
  validateRule(time, reg().operations['astro.analysis'].fields.time, 'astro.analysis');
  return { ...params, date, time };
}
export function validatePcChart(value: unknown): asserts value is PcChart {
  const chart = exactObject(value, ['calculationFormat', 'kind', 'name', 'params', 'result', 'coreVersion', 'calculatedAt'],
    ['id', 'createdAt', 'updatedAt', 'revision', 'recordType', 'notes', 'settings']);
  if (chart.calculationFormat !== 'pc-v1' || chart.kind !== 'pc-astro-natal') invalid('PC chart markers');
  text(chart.name, 0, 80); text(chart.coreVersion, 1, 160); timestamp(chart.calculatedAt);
  for (const key of ['id', 'createdAt', 'updatedAt', 'revision', 'recordType', 'notes', 'settings']) if (Object.hasOwn(chart, key)) plainJson(chart[key]);
  const params = plainJsonObject(chart.params);
  validatePcOperation({ version: 1, operation: 'astro.chart', params });
  const bundle = exactObject(chart.result, ['format', 'version', 'workflow', 'source', 'primary', 'supplemental', 'restore']);
  if (bundle.format !== 'horosa-pc-result' || bundle.version !== 1 || bundle.workflow !== 'astro.natal') invalid('bundle markers');
  const source = exactObject(bundle.source, ['pcGitHead', 'uiFingerprint', 'copyManifestSha256']);
  if (source.pcGitHead !== reg().sourceIdentity.pcGitHead || source.uiFingerprint !== reg().sourceIdentity.uiFingerprint
    || typeof source.copyManifestSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(source.copyManifestSha256)) invalid('source provenance');
  validatePcOperationResult(bundle.primary);
  const primary = bundle.primary;
  if (primary.operation !== 'astro.chart' || primary.coreVersion !== chart.coreVersion || semantic(primary.input) !== semantic(params)) invalid('primary consistency');
  const supplemental = denseArray(bundle.supplemental);
  const seen = new Set<string>();
  const analyses: PcOperationResult[] = [];
  const echo = sourceEcho((primary.response.Result as JsonObject).params as JsonObject);
  const workflow = reg().workflows['astro.natal'];
  for (const item of supplemental) {
    validatePcOperationResult(item);
    if (item.operation !== 'astro.analysis' && item.operation !== 'calendar.jdn-date') invalid('unexpected supplemental operation');
    const identity = `${item.operation}:${semantic(item.input)}`;
    if (seen.has(identity)) invalid('duplicate supplemental input');
    seen.add(identity);
    if (item.operation === 'astro.analysis') {
      if (item.coreVersion !== primary.coreVersion) invalid('analysis core version');
      for (const [key, expected] of Object.entries(workflow.requiredLiteral)) if (item.input[key] !== expected) invalid('analysis literal');
      for (const key of workflow.echoedKeys) if (typeof echo[key] !== 'string' || item.input[key] !== echo[key]) invalid(`analysis echoed ${key}`);
      analyses.push(item);
    }
  }
  const variants = workflow.requiredVariants.map(variant => {
    const matches = analyses.filter(item => variant.presence === 'absent'
      ? !Object.hasOwn(item.input, variant.ownKey)
      : Object.hasOwn(item.input, variant.ownKey) && item.input[variant.ownKey] === variant.value);
    if (matches.length !== 1) invalid('required analysis coverage');
    return matches[0];
  });
  if (analyses.length !== variants.length) invalid('unexpected analysis variant');
  const [first, second] = workflow.equalVariantsExceptOwnKey.variants.map(index => {
    const copy = { ...variants[index].input }; delete copy[workflow.equalVariantsExceptOwnKey.key]; return semantic(copy);
  });
  if (first !== second) invalid('analysis variants differ beyond toggle');
  const restore = exactObject(bundle.restore, ['baselineDate', 'fields', 'app', 'preferences', 'view']);
  validatePcDateSnapshot(restore.baselineDate);
  validateEncodedPcContexts([restore.fields, restore.app, restore.view]);
  const rule = workflow.restorePreferences;
  const preferences = exactObject(restore.preferences, rule.requiredKeys, rule.optionalKeys);
  for (const input of Object.values(preferences)) if (input !== null && typeof input !== 'string') invalid('preference snapshot type');
  if (utf8(JSON.stringify(restore)) > reg().maxRestoreBytes) invalid('restore exceeds 2 MiB');
  if (utf8(JSON.stringify(bundle)) > MAX_RESULT_BYTES) invalid('result exceeds 8 MiB');
}
export function isPcChart(value: unknown): value is PcChart {
  try { validatePcChart(value); return true; } catch { return false; }
}

// ---------------------------------------------------------------------------
// B8-4 追加（非 pc-contract 上游内容）：PcSchema.success 的等价物。
// 上游 /pc/operations 的 Result 必须按 operation 做结构校验，失败统一 502 CORE_INVALID_RESPONSE
// （backend/src/main/java/com/horosa/mobile/PcOperationInput.java:16-19 + PcSchema.java:141-152）。
// ---------------------------------------------------------------------------
function requireObject(value: unknown, reason: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid(reason);
  return value as Record<string, unknown>;
}
function requireDenseArray(value: unknown, reason: string): unknown[] {
  if (!Array.isArray(value)) invalid(reason);
  return value;
}
function analysisField(name: 'date' | 'time'): Rule {
  return reg().operations['astro.analysis'].fields[name];
}
export function validatePcSuccess(operation: string, response: unknown): void {
  plainJson(response);
  if (utf8(JSON.stringify(response)) > MAX_RESULT_BYTES) invalid('response exceeds 8 MiB');
  const envelope = requireObject(response, 'envelope');
  if (!(envelope.ResultCode === 0 || envelope.ResultCode === '0')) invalid('ResultCode');
  const body = requireObject(envelope.Result, 'Result');
  if (operation === 'astro.chart') {
    requireObject(body.params, 'params');
    const chart = requireObject(body.chart, 'chart');
    requireDenseArray(chart.objects, 'chart.objects');
    requireDenseArray(chart.houses, 'chart.houses');
    return;
  }
  if (operation === 'astro.analysis') {
    requireDenseArray(body.patterns, 'patterns');
    requireDenseArray(body.fixedStarHits, 'fixedStarHits');
    requireObject(body.classicalPatterns, 'classicalPatterns');
    requireObject(body.egyptianCalendar, 'egyptianCalendar');
    return;
  }
  if (operation === 'calendar.jdn-date') {
    if (typeof body.date !== 'string') invalid('calendar date');
    const parts = body.date.split(' ');
    if (parts.length !== 2) invalid('calendar date parts');
    validateRule(parts[0] as Json, analysisField('date'), 'astro.analysis');
    validateRule(parts[1] as Json, analysisField('time'), 'astro.analysis');
    return;
  }
  invalid('unknown operation');
}
