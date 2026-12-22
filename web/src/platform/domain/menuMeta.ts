import { TECHNIQUE_MENU, type MenuGroup, type TechniqueMenuItem, type TechniqueSubtab } from "../../design/techniqueMenu";
import { TECHNIQUE_METADATA } from "../../domainRegistry";
import { readRouteFromWindow, routeToRouterPath, stripAppBasepath, type Route } from "../../routes/appRoute";

/**
 * 结果页三标准的唯一数据源（E13）：
 *  · 标题：kind → 主菜单名（子页签 kind 为「主菜单 · 子页签」）→ TECHNIQUE_METADATA 中文名 → kind；
 *  · 面包屑：路由（readRoute）+ 同一张菜单表派生出「首页 / 分组 / 主菜单 / 子页签」；
 *  · 工具条不在这里取文案（见 ResultToolbar.tsx）。
 *
 * 约定：本文件是标题回落链的**唯一实现**（platform/aiExport.ts 的 aiExportKindLabel 直接复用本函数），
 * 因此任何新面板都不要再自己写中式标题字符串；面包屑也不许手写，只能经 breadcrumbForKind 派生。
 */

/** 面包屑里允许出现的非菜单文字：只有这两个（首页/分组根），其余全部来自菜单表。 */
const RESULT_CRUMB_LABELS = {
  home: "首页",
  technique: "技法",
} as const;

export interface ResultCrumb {
  label: string;
  /** 有 hash 即可点击跳转；当前页（末段）不带 hash。 */
  hash?: string;
}

export interface MenuMatch {
  item: TechniqueMenuItem;
  subtab?: TechniqueSubtab;
}

function allSubtabKinds(item: TechniqueMenuItem): TechniqueSubtab[] {
  return (item.subtabs ?? []).filter((sub) => Boolean(sub.kind));
}

/** kind 在主菜单表里的归属；同一 kind 可能被多个菜单引用（如 germany），取第一条声明。 */
function menuMatchForKind(kind: string): MenuMatch | null {
  for (const item of TECHNIQUE_MENU) {
    if (item.kind === kind) {
      const sub = allSubtabKinds(item).find((s) => s.kind === kind);
      return sub && sub.label !== item.label ? { item, subtab: sub } : { item };
    }
    const sub = allSubtabKinds(item).find((s) => s.kind === kind);
    if (sub) return { item, subtab: sub };
  }
  return null;
}

/** 标题：菜单名优先；无菜单归属时回落 domainRegistry 的中文名；再不行用 kind。 */
export function kindLabelForKind(kind: string): string {
  const match = menuMatchForKind(kind);
  if (match) return match.subtab ? `${match.item.label} · ${match.subtab.label}` : match.item.label;
  const meta = (TECHNIQUE_METADATA as Record<string, { name?: string } | undefined>)[kind];
  return meta?.name || kind || "命盘";
}

/** 主菜单分组（面包屑第二段）。 */
function menuGroupForKind(kind: string): MenuGroup | null {
  return menuMatchForKind(kind)?.item.group ?? null;
}

function routeMatchesKind(route: Route | null | undefined, match: MenuMatch): boolean {
  if (!route || !route.menu) return false;
  if (route.menu !== match.item.id) return false;
  if (!route.subtab) return !match.subtab;
  return route.subtab === match.subtab?.id;
}

function hashForMenu(item: TechniqueMenuItem, subtab?: TechniqueSubtab): string {
  return routeToRouterPath({
    page: "chart",
    step: "input",
    menu: item.id,
    ...(subtab ? { subtab: subtab.id } : {}),
  });
}

/**
 * 面包屑：优先用当前路由（菜单/子页签与 kind 一致时），否则用菜单表按 kind 反查。
 * 末段（当前页）不带 hash，其余段可点击。
 */
export function breadcrumbForKind(kind: string, route?: Route | null): ResultCrumb[] {
  const match = menuMatchForKind(kind);
  if (!match) {
    return [
      { label: RESULT_CRUMB_LABELS.home, hash: "/home" },
      { label: RESULT_CRUMB_LABELS.technique, hash: "/techniques" },
      { label: kindLabelForKind(kind) },
    ];
  }
  const current = routeMatchesKind(route, match) ? route : null;
  const subtab = current?.subtab
    ? allSubtabKinds(match.item).find((s) => s.id === current.subtab)
    : match.subtab;
  const crumbs: ResultCrumb[] = [
    { label: RESULT_CRUMB_LABELS.home, hash: "/home" },
    { label: match.item.group },
    { label: match.item.label, hash: hashForMenu(match.item) },
  ];
  if (subtab) crumbs.push({ label: subtab.label });
  return crumbs;
}

/** 浏览器环境下取当前路由；测试/SSR 无 location 时返回 null（面包屑退回菜单表反查）。 */
export function safeReadRoute(): Route | null {
  try {
    if (typeof location === "undefined") return null;
    const localPath = stripAppBasepath(location.pathname);
    if (!localPath || localPath === "/" || localPath === "/home" || localPath === "/index.html") return null;
    return readRouteFromWindow();
  } catch {
    return null;
  }
}
