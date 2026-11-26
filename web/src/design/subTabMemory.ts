import { TECHNIQUE_MENU } from "./techniqueMenu";

/**
 * 子页签「合法性 + 记忆」单一真值源（对应原版 constants/SubTabRegistry.js）。
 *
 * 原版的病灶（见参考 SubTabRegistry.js:1-13）：导航层与各技法 Main 各写一份
 * 合法子页签集合，新增子技法只改 Main 忘改导航层时，用户停在子技法上切走再切回
 * 会被静默打回该组首档。本仓库的合法集已经只有 `TECHNIQUE_MENU[].subtabs`
 * 一处声明，这里只做纯派生，不再手写第二份清单。
 *
 * 第二件事是「各组最后停留的子页签」记忆：共享单槽的 currentSubTab 会被别的主
 * 菜单覆写（参考实现实测 2026-08-11 复现），所以按菜单分组记忆，回落顺序是
 * 「current 合法 → 该组记忆合法 → 首档」。写域限制：真正的导航层接线在
 * App.tsx / pages/technique（web-shell 域），本模块只提供可直接调用的纯函数，
 * 接线由 web-shell 一行调用完成（见 `.artifacts/survey/e3b-p2-handoff.md`）。
 */

const STORAGE_PREFIX = "horosa.subtab.";

/** 组（= 菜单 id）→ 合法子页签 id 列表，顺序即首档。 */
export const SUBTAB_LEGAL: Readonly<Record<string, readonly string[]>> = (() => {
  const table: Record<string, string[]> = {};
  for (const item of TECHNIQUE_MENU) {
    if (!item.subtabs?.length) continue;
    table[item.id] = item.subtabs.map((tab) => tab.id);
  }
  return table;
})();

/** 有子页签的菜单 id（原版 5 组 + 本仓库多出的星运/数算/其他）。 */
export const SUBTAB_GROUP_IDS: readonly string[] = Object.keys(SUBTAB_LEGAL);

const memory = new Map<string, string>();

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage ?? null;
  } catch {
    // 隐私模式 / 沙箱下 sessionStorage 可能直接抛错。
    return null;
  }
}

function readMemory(group: string): string | null {
  const store = storage();
  if (store) {
    try {
      const stored = store.getItem(STORAGE_PREFIX + group);
      if (stored) return stored;
    } catch {
      /* fall through to in-memory */
    }
  }
  return memory.get(group) ?? null;
}

function writeMemory(group: string, tab: string): void {
  memory.set(group, tab);
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_PREFIX + group, tab);
  } catch {
    /* 配额/隐私模式：内存记忆仍生效 */
  }
}

/** 某组的首档（数组第一项）；未知组返回 ""。 */
export function firstSubTab(group: string): string {
  return SUBTAB_LEGAL[group]?.[0] ?? "";
}

/** 合法则原样返回，否则回落首档。 */
export function resolveSubTab(group: string, current?: string | null): string {
  const list = SUBTAB_LEGAL[group];
  if (!list?.length) return "";
  return current && list.includes(current) ? current : list[0];
}

/** 记住某组当前子页签（非法值/未知组静默忽略）。 */
export function rememberSubTab(group: string, tab: string | null | undefined): void {
  if (!tab) return;
  const list = SUBTAB_LEGAL[group];
  if (!list?.length || !list.includes(tab)) return;
  writeMemory(group, tab);
}

/** 回落决策：current 合法用它；否则该组记忆合法用它；都不合法回退到 fallback 或首档。 */
export function recallSubTab(group: string, current?: string | null, fallback?: string): string {
  const list = SUBTAB_LEGAL[group];
  if (!list?.length) return fallback ?? "";
  if (current && list.includes(current)) return current;
  const remembered = readMemory(group);
  if (remembered && list.includes(remembered)) return remembered;
  if (fallback && list.includes(fallback)) return fallback;
  return list[0];
}

/**
 * 温启恢复：旧快照里的子页签可能已改名/下架。
 * 已登记的组按合法集回落，未登记的组原样交给宿主页（与参考实现一致）。
 */
export function restoredSubTab(group: string, sub?: string | null): string | null {
  const list = SUBTAB_LEGAL[group];
  if (!list?.length) return sub ?? null;
  return resolveSubTab(group, sub);
}

/** 测试/登出用：清掉某组或全部记忆。 */
export function clearSubTabMemory(group?: string): void {
  const groups = group ? [group] : [...memory.keys(), ...SUBTAB_GROUP_IDS];
  for (const key of groups) {
    memory.delete(key);
    const store = storage();
    if (!store) continue;
    try {
      store.removeItem(STORAGE_PREFIX + key);
    } catch {
      /* ignore */
    }
  }
}

/** 是否某组挂着有效记忆（测试用）。 */
export function peekSubTabMemory(group: string): string | null {
  return readMemory(group);
}
