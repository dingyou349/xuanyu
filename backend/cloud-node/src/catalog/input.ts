// ModuleInput 的 TS 移植（backend/src/main/java/com/horosa/mobile/ModuleInput.java）。
// 默认值只写进下发给核心的 effective options，不回写保存的 params。
import { apiErrors } from "../errors.js";
import {
  asDouble, canConvertToInt, codepointLength, copyObject, defaultValueNode, getField, hasOwn,
  isBoolean, isJsonObject, isTextual, objectSize, treeByteLength,
} from "../lib/jsonTree.js";
import { ENTROPY_SEED_PATTERN, findModule, type CatalogModule, type ModuleField } from "./modules.js";

export interface ValidatedModuleInput {
  readonly module: CatalogModule;
  readonly params: Record<string, unknown>;
  readonly options: Record<string, unknown>;
}

const PARAMS_KEYS: readonly string[] = [
  "date", "time", "zone", "latitude", "longitude", "gender", "hsys", "zodiacal", "options",
];

function invalid(): never { throw apiErrors.invalidInput(); }

export function inputText(node: Record<string, unknown>, key: string, min: number, max: number): string {
  const value = getField(node, key);
  if (!isTextual(value)) invalid();
  const size = codepointLength(value);
  if (size < min || size > max) invalid();
  return value;
}

export function inputInteger(node: Record<string, unknown>, key: string, min: number, max: number): number {
  const value = getField(node, key);
  if (value === undefined || !canConvertToInt(value)) invalid();
  const parsed = Number((value as { raw: string }).raw);
  if (parsed < min || parsed > max) invalid();
  return parsed;
}

export function inputFields(node: unknown, allowed: readonly string[]): Record<string, unknown> {
  if (!isJsonObject(node)) invalid();
  for (const key of Object.keys(node)) {
    if (!allowed.includes(key)) invalid();
  }
  return node;
}

const DATE_PATTERN = /^(-?\d{4,5})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^\d{2}:\d{2}:\d{2}$/;
const ZONE_PATTERN = /^[+-]\d{2}:\d{2}$/;
const isGregorianDate = (year: number, month: number, day: number) =>
  year > 1582 || year === 1582 && (month > 10 || month === 10 && day >= 15);

/** v3.12 historical years and the Julian/Gregorian civil-calendar boundary. */
export function parseLocalDateOrNull(value: string): number | null {
  const matched = DATE_PATTERN.exec(value);
  if (!matched) return null;
  const year = Number(matched[1]), month = Number(matched[2]), day = Number(matched[3]);
  if (year === 0 || month < 1 || month > 12 || day < 1) return null;
  if (year === 1582 && month === 10 && day >= 5 && day <= 14) return null;
  const astro = year < 0 ? year + 1 : year;
  const gregorian = isGregorianDate(year, month, day);
  const leap = astro % 4 === 0 && (!gregorian || astro % 100 !== 0 || astro % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > (days[month - 1] as number)) return null;
  return year * 10000 + month * 100 + day;
}

/** Weekday of a validated civil date (0 = Sunday), using the same 1582 cutover. */
export function civilWeekday(date: string): number {
  if (parseLocalDateOrNull(date) === null) invalid();
  const [, yearText, monthText, dayText] = DATE_PATTERN.exec(date)!;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const shift = Math.floor((14 - month) / 12);
  const shiftedYear = (year < 0 ? year + 1 : year) + 4800 - shift;
  const shiftedMonth = month + 12 * shift - 3;
  const base = day + Math.floor((153 * shiftedMonth + 2) / 5) + 365 * shiftedYear + Math.floor(shiftedYear / 4);
  const julianDay = isGregorianDate(year, month, day)
    ? base - Math.floor(shiftedYear / 100) + Math.floor(shiftedYear / 400) - 32045
    : base - 32083;
  return ((julianDay + 1) % 7 + 7) % 7;
}

export function moduleDate(node: Record<string, unknown>, key: string): string {
  const value = inputText(node, key, 10, 12);
  if (parseLocalDateOrNull(value) === null) invalid();
  return value;
}

export function moduleTime(node: Record<string, unknown>, key: string): string {
  const value = inputText(node, key, 8, 8);
  if (!TIME_PATTERN.test(value)) invalid();
  const hour = Number(value.slice(0, 2));
  const minute = Number(value.slice(3, 5));
  const second = Number(value.slice(6, 8));
  if (hour > 23 || minute > 59 || second > 59) invalid();
  return value;
}

export function moduleZone(node: Record<string, unknown>, key: string): string {
  const value = inputText(node, key, 6, 6);
  if (!ZONE_PATTERN.test(value)) invalid();
  const sign = value.startsWith("-") ? -1 : 1;
  const hours = Number(value.slice(1, 3));
  const minutes = Number(value.slice(4, 6));
  if (hours > 23 || minutes > 59) invalid();
  const seconds = sign * (hours * 3600 + minutes * 60);
  if (seconds < -43200 || seconds > 50400) invalid();
  return value;
}

export function moduleCoordinate(node: Record<string, unknown>, key: string, max: number): number {
  const value = getField(node, key);
  if (value === undefined) invalid();
  const parsed = asDouble(value);
  if (!Number.isFinite(parsed) || Math.abs(parsed) > max) invalid();
  return parsed;
}

function validateField(options: Record<string, unknown>, field: ModuleField): void {
  switch (field.type) {
    case "integer":
      inputInteger(options, field.key, field.min as number, field.max as number);
      return;
    case "castSeed": {
      const seed = getField(options, field.key);
      if (isTextual(seed) && ENTROPY_SEED_PATTERN.test(seed)) return;
      inputInteger(options, field.key, field.min as number, field.max as number);
      return;
    }
    case "number": {
      const parsed = asDouble(getField(options, field.key));
      if (!Number.isFinite(parsed) || parsed < (field.min as number) || parsed > (field.max as number)) invalid();
      return;
    }
    case "text":
      inputText(options, field.key, 0, field.maxLength as number);
      return;
    case "date":
      moduleDate(options, field.key);
      return;
    case "time":
      moduleTime(options, field.key);
      return;
    case "zone":
      moduleZone(options, field.key);
      return;
    case "boolean":
      if (!isBoolean(getField(options, field.key))) invalid();
      return;
    case "select": {
      const value = inputText(options, field.key, 1, 40);
      if (!(field.choices ?? []).some((choice) => choice.value === value)) invalid();
      return;
    }
    default:
      throw new Error("Unsupported module option type: " + field.type);
  }
}

export function validateModuleInput(request: unknown): ValidatedModuleInput {
  if (!isJsonObject(request)) invalid();
  const module = findModule(inputText(request, "kind", 1, 40));
  inputText(request, "name", 0, 80);
  const params = getField(request, "params");
  inputFields(params, PARAMS_KEYS);
  const scope = params as Record<string, unknown>;
  moduleDate(scope, "date");
  moduleTime(scope, "time");
  moduleZone(scope, "zone");
  moduleCoordinate(scope, "latitude", 90);
  moduleCoordinate(scope, "longitude", 180);
  const gender = inputText(scope, "gender", 1, 10);
  if (gender !== "male" && gender !== "female") invalid();
  if (hasOwn(scope, "hsys")) inputInteger(scope, "hsys", 0, 12);
  if (hasOwn(scope, "zodiacal")) inputInteger(scope, "zodiacal", 0, 1);
  const rawOptions = hasOwn(scope, "options") ? scope.options : {};
  if (!isJsonObject(rawOptions) || objectSize(rawOptions) > 20 || treeByteLength(rawOptions) > 8 * 1024) invalid();
  const options = inputFields(rawOptions, module.metadata.optionFields.map((field) => field.key));
  const effective: Record<string, unknown> = {};
  for (const field of module.metadata.optionFields) {
    if (!hasOwn(options, field.key)) {
      if (field.required) invalid();
      if (field.default !== undefined) effective[field.key] = defaultValueNode(field.default);
      continue;
    }
    validateField(options, field);
    effective[field.key] = options[field.key];
  }
  if (module.metadata.kind === "geomancy") {
    const method = getField(effective, "castMethod");
    const numbers = getField(effective, "castNumbers");
    if (method !== undefined && (method === "numbers") !== (numbers !== undefined)) invalid();
    if (typeof numbers === "string") {
      const values = numbers.split(/[\p{White_Space},，、]+/u).filter(Boolean);
      if (values.length !== 16 || !values.every((text) => {
        if (!/^\+?[0-9]+$/.test(text)) return false;
        const value = BigInt(text);
        return value > 0n && value <= 9223372036854775807n;
      })) invalid();
    }
  }
  return { module, params: scope, options: effective };
}

export function cloneParams(params: Record<string, unknown>): Record<string, unknown> { return copyObject(params); }
