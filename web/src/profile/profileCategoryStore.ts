export const DEFAULT_PROFILE_CATEGORIES = ["自己", "朋友", "家人", "客户", "案例", "长辈"] as const;
const PROFILE_CATEGORIES_STORAGE_KEY = "xuanyu.profile_categories.v1";
export const PROFILE_CATEGORIES_CHANGED_EVENT = "xuanyu:profile_categories_changed";

const RESERVED_CATEGORY_NAMES = new Set(["全部", "未分类", "先贤案例"]);
const MAX_CATEGORY_LENGTH = 24;

type CategoryMutationResult =
  | { ok: true; name: string; categories: string[]; merged?: boolean }
  | { ok: false; error: string };

function normalizeCategoryName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, MAX_CATEGORY_LENGTH);
}

function validateCategoryName(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = normalizeCategoryName(raw);
  if (!name) return { ok: false, error: "分类名称不能为空" };
  if (RESERVED_CATEGORY_NAMES.has(name)) {
    return { ok: false, error: `「${name}」为系统保留名称，请换一个名称` };
  }
  return { ok: true, name };
}

function dedupeCategories(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const clean = normalizeCategoryName(item);
    if (!clean || RESERVED_CATEGORY_NAMES.has(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

function notifyCategoriesChanged(categories: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(PROFILE_CATEGORIES_CHANGED_EVENT, { detail: { categories } }));
  } catch {
    // Ignore restricted dispatch environments
  }
}

export function readProfileCategories(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_PROFILE_CATEGORIES];
  try {
    const raw = localStorage.getItem(PROFILE_CATEGORIES_STORAGE_KEY);
    if (raw === null) return [...DEFAULT_PROFILE_CATEGORIES];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_PROFILE_CATEGORIES];
    return dedupeCategories(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return [...DEFAULT_PROFILE_CATEGORIES];
  }
}

function saveProfileCategories(categories: readonly string[]): string[] {
  const clean = dedupeCategories(categories);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(PROFILE_CATEGORIES_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Non-fatal in private storage quota mode
    }
  }
  notifyCategoriesChanged(clean);
  return clean;
}

export function isDefaultProfileCategories(list: readonly string[]): boolean {
  if (list.length !== DEFAULT_PROFILE_CATEGORIES.length) return false;
  return DEFAULT_PROFILE_CATEGORIES.every((item, idx) => list[idx] === item);
}

export function addProfileCategory(raw: string): CategoryMutationResult {
  const checked = validateCategoryName(raw);
  if (!checked.ok) return checked;
  const current = readProfileCategories();
  if (current.includes(checked.name)) {
    return { ok: false, error: `分类「${checked.name}」已存在` };
  }
  const categories = saveProfileCategories([...current, checked.name]);
  return { ok: true, name: checked.name, categories };
}

export function renameProfileCategory(oldName: string, rawNext: string): CategoryMutationResult {
  const checked = validateCategoryName(rawNext);
  if (!checked.ok) return checked;
  const current = readProfileCategories();
  if (oldName === checked.name) {
    return { ok: true, name: checked.name, categories: current, merged: false };
  }
  const idx = current.indexOf(oldName);
  const existsTarget = current.includes(checked.name);
  let next: string[];
  if (idx >= 0) {
    if (existsTarget) {
      next = current.filter((item) => item !== oldName);
    } else {
      next = [...current];
      next[idx] = checked.name;
    }
  } else {
    next = existsTarget ? current : [...current, checked.name];
  }
  const categories = saveProfileCategories(next);
  return { ok: true, name: checked.name, categories, merged: existsTarget };
}

export function removeProfileCategory(name: string): string[] {
  const current = readProfileCategories();
  const next = current.filter((item) => item !== name);
  return saveProfileCategories(next);
}

export function moveProfileCategory(name: string, direction: "up" | "down"): string[] {
  const current = readProfileCategories();
  const idx = current.indexOf(name);
  if (idx < 0) return current;
  const target = direction === "up" ? idx - 1 : idx + 1;
  if (target < 0 || target >= current.length) return current;
  const next = [...current];
  [next[idx], next[target]] = [next[target], next[idx]];
  return saveProfileCategories(next);
}

export function resetProfileCategories(): string[] {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(PROFILE_CATEGORIES_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  const defaults = [...DEFAULT_PROFILE_CATEGORIES];
  notifyCategoriesChanged(defaults);
  return defaults;
}
