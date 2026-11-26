/**
 * 紫微显示层自定义表（十干四化 / 庙旺亮度）
 *
 * 纯函数模块：只服务 ZiWeiStudio / ZiWeiSettingsSidebar 的显示层，
 * 不 import AI 侧单例、不触发排盘、不修改 chart.result。
 *
 * 持久化键名沿用原版：
 * - 四化：localStorage['ziweiSihuaCustom']  = { "甲": ["廉贞","破军","武曲","太阳"], ... }
 * - 亮度：localStorage['ziweiBrightnessCustom'] = { "太阳": { "子": "陷", ... }, ... }
 */

import { DI_ZI, SI_HUA_MAP } from "./ziweiConstants";
import { ZIWEI_SIHUA_CUSTOM_STORAGE_KEY, ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY,
  notifyZiweiCustomSettingsChanged } from '../../platform/zeri/ziweiCustomSettings';
export { ZIWEI_SIHUA_CUSTOM_STORAGE_KEY, ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY } from '../../platform/zeri/ziweiCustomSettings';

export type SiHuaTuple = [string, string, string, string];
export type SiHuaTable = Record<string, SiHuaTuple>;
export type StarLightTable = Record<string, Record<string, string | null>>;

export const GAN_LIST = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
export type Gan = (typeof GAN_LIST)[number];

/** 庙旺九档（与原版 BRIGHTNESS_GRADES 同口径） */
export const BRIGHTNESS_GRADES = ["庙", "旺", "得", "地", "利", "平", "闲", "不", "陷"] as const;
export type BrightnessGrade = (typeof BRIGHTNESS_GRADES)[number];

export const SI_HUA_NAMES = ["禄", "权", "科", "忌"] as const;

/** 原版十干四化各派差异（顺序 禄/权/科/忌；未列干支沿用通行表）。 */
export const SI_HUA_SCHOOL_OVERRIDES: Record<string, Partial<Record<string, SiHuaTuple>>> = {
  beipai: {},
  zhongzhou: {
    戊: ["贪狼", "太阴", "太阳", "天机"],
    庚: ["太阳", "武曲", "天府", "天同"],
    壬: ["天梁", "紫微", "天府", "武曲"],
  },
  quanshu: {
    庚: ["太阳", "武曲", "天同", "太阴"],
    壬: ["天梁", "紫微", "天府", "武曲"],
  },
  beixiang: {
    庚: ["太阳", "武曲", "天同", "天相"],
  },
};

/** 取某内置流派的完整十干四化表（通用表 + 该派覆写）。 */
export function siHuaTableFor(school: string): SiHuaTable {
  const out: SiHuaTable = { ...SI_HUA_MAP };
  const overrides = SI_HUA_SCHOOL_OVERRIDES[school];
  if (overrides) {
    for (const [stem, row] of Object.entries(overrides)) {
      if (row) out[stem] = row;
    }
  }
  return out;
}

/** 一行的严格清洗：必须 4 个非空字符串且互不重复；否则返回 null。 */
export function cleanSihuaRow(raw: unknown): SiHuaTuple | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const names = raw.map((item) => (typeof item === "string" ? item.trim() : ""));
  if (names.some((name) => !name)) return null;
  if (new Set(names).size !== 4) return null;
  return names as SiHuaTuple;
}

/** 表格 → 编辑器草稿（保证 10 个天干都有 4 格）。 */
export function siHuaTableToDraft(table: SiHuaTable): Record<string, string[]> {
  const draft: Record<string, string[]> = {};
  for (const gan of GAN_LIST) {
    const row = table[gan];
    draft[gan] = row ? [...row] : ["", "", "", ""];
  }
  return draft;
}

export type SihuaDraftValidation =
  | { ok: true; table: SiHuaTable }
  | { ok: false; errors: string[] };

/**
 * 编辑器保存校验（严格）：
 * - 10 个天干齐全；
 * - 每行 4 个星名全部非空；
 * - 同一行 4 个星名不得重复。
 * 任一不满足即拒绝保存并返回逐行错误。
 */
export function validateSihuaDraft(draft: Record<string, unknown>): SihuaDraftValidation {
  const errors: string[] = [];
  const table: SiHuaTable = {} as SiHuaTable;

  for (const gan of GAN_LIST) {
    const row = draft?.[gan];
    if (!Array.isArray(row)) {
      errors.push(`「${gan}」行缺失，必须填写禄、权、科、忌 4 个星名`);
      continue;
    }
    if (row.length !== 4) {
      errors.push(`「${gan}」行必须填写 4 个星名（当前 ${row.length} 个）`);
      continue;
    }
    const names = row.map((item) => (typeof item === "string" ? item.trim() : ""));
    if (names.some((name) => !name)) {
      errors.push(`「${gan}」行存在空星名，4 个星名均不可为空`);
      continue;
    }
    if (new Set(names).size !== 4) {
      errors.push(`「${gan}」行的四化星名不可重复`);
      continue;
    }
    table[gan] = names as SiHuaTuple;
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, table };
}

export interface CustomTableReadResult<T> {
  /** 可用于显示层的表；null 表示无有效数据。 */
  table: T | null;
  /** 存储中存在数据但完全不可用（解析失败/形状错误/零有效行）。 */
  invalid: boolean;
  /** 数据可用，但部分行/格被丢弃或按内置表补全。 */
  repaired: boolean;
  /** localStorage 中是否存在该键。 */
  present: boolean;
}

function parseStoredJson(raw: unknown): { value: unknown; failed: boolean } {
  if (typeof raw !== "string") return { value: raw, failed: false };
  if (!raw.trim()) return { value: null, failed: true };
  try {
    return { value: JSON.parse(raw), failed: false };
  } catch {
    return { value: null, failed: true };
  }
}

/**
 * 读取期归一（与原版同口径、额外拒绝重复星名）：
 * - 合法行保留；缺失/非法行按通用表补全并标记 repaired；
 * - 全无合法行 → null（调用侧回退通用表并提示）；
 * - 物理行内重复星名按非法行处理（避免保存校验绕过）。
 */
export function normalizeStoredSihuaTable(raw: unknown): {
  table: SiHuaTable | null;
  repaired: boolean;
} {
  const parsed = parseStoredJson(raw);
  if (parsed.failed) return { table: null, repaired: false };
  const obj = parsed.value;
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { table: null, repaired: false };
  }

  const rows: Partial<Record<Gan, SiHuaTuple>> = {};
  let validRows = 0;
  let repaired = false;
  for (const gan of GAN_LIST) {
    const row = cleanSihuaRow((obj as Record<string, unknown>)[gan]);
    if (row) {
      rows[gan] = row;
      validRows += 1;
    } else {
      repaired = true;
    }
  }
  if (validRows === 0) return { table: null, repaired: false };

  return {
    table: { ...SI_HUA_MAP, ...rows } as SiHuaTable,
    repaired,
  };
}

function getLocalStorage(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSihuaCustomFromStorage(
  storage?: Storage | null,
): CustomTableReadResult<SiHuaTable> {
  const store = storage === undefined ? getLocalStorage() : storage;
  if (!store) return { table: null, invalid: false, repaired: false, present: false };
  let raw: string | null;
  try {
    raw = store.getItem(ZIWEI_SIHUA_CUSTOM_STORAGE_KEY);
  } catch {
    return { table: null, invalid: false, repaired: false, present: false };
  }
  if (raw === null) return { table: null, invalid: false, repaired: false, present: false };
  const normalized = normalizeStoredSihuaTable(raw);
  return {
    table: normalized.table,
    invalid: normalized.table === null,
    repaired: normalized.repaired,
    present: true,
  };
}

export function saveSihuaCustomToStorage(
  table: SiHuaTable,
  storage?: Storage | null,
): boolean {
  const store = storage === undefined ? getLocalStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(ZIWEI_SIHUA_CUSTOM_STORAGE_KEY, JSON.stringify(table));
    try { notifyZiweiCustomSettingsChanged(); } catch { /* Storage has already succeeded. */ }
    return true;
  } catch {
    return false;
  }
}

/** 读取期归一：非法格丢弃；任一格被丢弃标记 repaired；零有效格 → null。 */
export function normalizeStoredBrightnessTable(raw: unknown): {
  table: StarLightTable | null;
  repaired: boolean;
} {
  const parsed = parseStoredJson(raw);
  if (parsed.failed) return { table: null, repaired: false };
  const obj = parsed.value;
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { table: null, repaired: false };
  }

  const out: StarLightTable = {};
  let repaired = false;
  for (const rawStar of Object.keys(obj as Record<string, unknown>)) {
    const star = rawStar.trim();
    const row = (obj as Record<string, unknown>)[rawStar];
    if (!star || !row || typeof row !== "object" || Array.isArray(row)) {
      repaired = true;
      continue;
    }
    const clean: Record<string, string> = {};
    for (const rawBranch of Object.keys(row as Record<string, unknown>)) {
      const branch = rawBranch.trim();
      const rawGrade = (row as Record<string, unknown>)[rawBranch];
      const grade = typeof rawGrade === "string" ? rawGrade.trim() : "";
      if (DI_ZI.includes(branch) && (BRIGHTNESS_GRADES as readonly string[]).includes(grade)) {
        clean[branch] = grade;
      } else {
        repaired = true;
      }
    }
    if (Object.keys(clean).length > 0) {
      out[star] = clean;
    } else {
      repaired = true;
    }
  }

  if (Object.keys(out).length === 0) return { table: null, repaired: false };
  return { table: out, repaired };
}

export function loadBrightnessCustomFromStorage(
  storage?: Storage | null,
): CustomTableReadResult<StarLightTable> {
  const store = storage === undefined ? getLocalStorage() : storage;
  if (!store) return { table: null, invalid: false, repaired: false, present: false };
  let raw: string | null;
  try {
    raw = store.getItem(ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY);
  } catch {
    return { table: null, invalid: false, repaired: false, present: false };
  }
  if (raw === null) return { table: null, invalid: false, repaired: false, present: false };
  const normalized = normalizeStoredBrightnessTable(raw);
  return {
    table: normalized.table,
    invalid: normalized.table === null,
    repaired: normalized.repaired,
    present: true,
  };
}

export function saveBrightnessCustomToStorage(
  table: StarLightTable,
  storage?: Storage | null,
): boolean {
  const store = storage === undefined ? getLocalStorage() : storage;
  if (!store) return false;
  try {
    store.setItem(ZIWEI_BRIGHTNESS_CUSTOM_STORAGE_KEY, JSON.stringify(table));
    try { notifyZiweiCustomSettingsChanged(); } catch { /* Storage has already succeeded. */ }
    return true;
  } catch {
    return false;
  }
}

export type BrightnessValidation =
  | { ok: true; table: StarLightTable }
  | { ok: false; errors: string[] };

/**
 * 编辑器保存校验（严格）：
 * - 接受对象或 JSON 字符串；
 * - 形状必须是 { 星曜: { 地支: 亮度 } }；
 * - 地支限 子..亥，亮度限 庙/旺/得/地/利/平/闲/不/陷；
 * - 至少一格有效；任一非法格都会整体拒绝保存并逐项提示。
 */
export function validateBrightnessTable(raw: unknown): BrightnessValidation {
  const errors: string[] = [];
  const parsed = parseStoredJson(raw);
  if (parsed.failed) {
    return { ok: false, errors: ["JSON 解析失败，请检查括号、引号与逗号后重试"] };
  }
  const obj = parsed.value;
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { ok: false, errors: ["自定义亮度表必须是 { 星曜: { 地支: 亮度 } } 形式的对象"] };
  }

  const table: StarLightTable = {};
  for (const rawStar of Object.keys(obj as Record<string, unknown>)) {
    const star = rawStar.trim();
    if (!star) {
      errors.push("星曜名不可为空");
      continue;
    }
    const row = (obj as Record<string, unknown>)[rawStar];
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      errors.push(`星曜「${star}」必须是 { 地支: 亮度 } 对象`);
      continue;
    }
    const clean: Record<string, string> = {};
    for (const rawBranch of Object.keys(row as Record<string, unknown>)) {
      const branch = rawBranch.trim();
      const rawGrade = (row as Record<string, unknown>)[rawBranch];
      const grade = typeof rawGrade === "string" ? rawGrade.trim() : "";
      if (!DI_ZI.includes(branch)) {
        errors.push(`星曜「${star}」的地支「${rawBranch}」不合法（应为子、丑…亥）`);
        continue;
      }
      if (!(BRIGHTNESS_GRADES as readonly string[]).includes(grade)) {
        errors.push(
          `星曜「${star}」在「${branch}」的亮度「${String(rawGrade)}」不合法（应为 庙/旺/得/地/利/平/闲/不/陷）`,
        );
        continue;
      }
      clean[branch] = grade;
    }
    if (Object.keys(clean).length === 0) {
      errors.push(`星曜「${star}」未填写任何有效亮度`);
      continue;
    }
    table[star] = clean;
  }

  if (errors.length === 0 && Object.keys(table).length === 0) {
    errors.push("自定义亮度表为空，请至少填写一颗星曜的亮度");
  }
  if (errors.length > 0) return { ok: false, errors: errors.slice(0, 20) };
  return { ok: true, table };
}

export function brightnessTableToJson(table: StarLightTable | null): string {
  return table ? JSON.stringify(table, null, 2) : "";
}

export interface ChartStarRef {
  name: string;
  branch: string;
  starlight?: string;
}

/**
 * 以当前盘出现的星曜/地支生成可编辑模板。
 * 只收录本盘已有真实亮度的星/支；缺亮度的星不写入（不拿「平」冒充盘面值）。
 */
export function buildBrightnessTemplate(stars: ChartStarRef[]): StarLightTable {
  const out: StarLightTable = {};
  for (const item of stars) {
    const star = (item.name || "").trim();
    const branch = (item.branch || "").trim();
    if (!star || !DI_ZI.includes(branch)) continue;
    const raw = typeof item.starlight === "string" ? item.starlight.trim() : "";
    if (!(BRIGHTNESS_GRADES as readonly string[]).includes(raw)) continue;
    if (!out[star]) out[star] = {};
    out[star][branch] = raw;
  }
  return out;
}
