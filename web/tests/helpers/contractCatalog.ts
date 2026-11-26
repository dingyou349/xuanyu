import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { TechniqueMenuItem } from "../../src/design/techniqueMenu";

/**
 * 测试侧读契约真值：直接解析 Rust 契约源码里的 catalog 列表，
 * 避免在 web 侧另维护一份 kind 清单（两份清单迟早漂移）。
 * 不依赖 import.meta.url（vitest 下并非 file:// URL），改为从 cwd 向上找仓库根。
 */
const CONTRACT_PATH = ["rust", "horosa-contract", "src", "lib.rs"] as const;

function repoRoot(start: string): string {
  let dir = start;
  for (let i = 0; i < 6; i += 1) {
    if (existsSync(join(dir, ...CONTRACT_PATH))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`找不到 ${CONTRACT_PATH.join("/")}（从 ${start} 向上找了 6 层）`);
}

export function contractCatalogSource(): string {
  return readFileSync(resolve(repoRoot(process.cwd()), ...CONTRACT_PATH), "utf8");
}

/** catalog 区间的全部 kind（去重排序）；区间取 `static CATALOG` 到 `pub fn catalog()` 之间。 */
export function contractKinds(): string[] {
  const source = contractCatalogSource();
  const start = source.indexOf("static CATALOG");
  const end = source.indexOf("pub fn catalog()");
  const catalog = start >= 0 && end > start ? source.slice(start, end) : "";
  const kinds = [...catalog.matchAll(/module\(\s*"([a-z0-9-]+)"/g)].map((match) => match[1]);
  return [...new Set(kinds)].sort();
}

/** 27 条菜单实际能到达的 kind（含子页签档位）。 */
export function menuReachableKinds(menus: readonly TechniqueMenuItem[]): string[] {
  const kinds = new Set<string>();
  for (const menu of menus) {
    if (menu.kind) kinds.add(menu.kind);
    for (const tab of menu.subtabs ?? []) if (tab.kind) kinds.add(tab.kind);
  }
  return [...kinds].sort();
}
