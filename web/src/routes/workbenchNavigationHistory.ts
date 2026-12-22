import { useSyncExternalStore } from "react";
import type { IconName } from "../design/icons";
import type { QuantifiedView } from "../design/techniqueMenu";
import { LIDIAN_KNOWLEDGE_SUBTABS, type Route } from "./appRoute";

export type OriginRootPage = "home" | "techniques" | "community" | "lidian" | "dianji" | "xuanshi" | "profile";

export interface PrimarySectionNavItem {
  page: OriginRootPage;
  label: string;
  icon: IconName;
}

export const PRIMARY_SECTION_NAV: readonly PrimarySectionNavItem[] = [
  { page: "home", label: "问策", icon: "home" },
  { page: "techniques", label: "排盘", icon: "technique" },
  { page: "lidian", label: "历典", icon: "calendar" },
  { page: "dianji", label: "典籍", icon: "book" },
  { page: "xuanshi", label: "玄学史", icon: "scrollTools" },
  { page: "community", label: "星社", icon: "sparkle" },
  { page: "profile", label: "档案", icon: "user" },
];

export function isLidianChildRoute(route: Pick<Route, "page" | "subtab">): boolean {
  return route.page === "lidian" && Boolean(route.subtab && LIDIAN_KNOWLEDGE_SUBTABS.has(route.subtab));
}

export interface WorkbenchHistoryMeta {
  xuanyuCanBack?: boolean;
  xuanyuOriginPage?: OriginRootPage;
  xuanyuChartDepth?: number;
}

export interface RecentTechniqueEntry {
  key: string;
  label: string;
  kind: string;
  menu?: string;
  subtab?: string;
  view?: QuantifiedView;
}

export type PushStackFallbackPage = "lidian" | "techniques" | "profile";

export type PushStackBackAction =
  | { type: "history-back" }
  | { type: "history-go"; delta: number }
  | { type: "fallback"; page: PushStackFallbackPage };

const MAX_RECENT_TECHNIQUES = 8;
let recentTechniques: readonly RecentTechniqueEntry[] = [];
const listeners = new Set<() => void>();

function emitTrailChange() {
  for (const listener of listeners) listener();
}

export function subscribeRecentTechniques(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getRecentTechniquesSnapshot(): readonly RecentTechniqueEntry[] {
  return recentTechniques;
}

export function useRecentTechniques(): readonly RecentTechniqueEntry[] {
  return useSyncExternalStore(
    subscribeRecentTechniques,
    getRecentTechniquesSnapshot,
    getRecentTechniquesSnapshot,
  );
}

export function buildTechniqueTrailKey(entry: {
  kind: string;
  menu?: string;
  subtab?: string;
  view?: string;
}): string {
  return [entry.menu || entry.kind, entry.subtab || "", entry.view || ""].join(":");
}

export function recordRecentTechnique(entry: RecentTechniqueEntry): void {
  if (!entry.label || !entry.kind) return;
  const filtered = recentTechniques.filter((item) => item.key !== entry.key);
  const next = [entry, ...filtered].slice(0, MAX_RECENT_TECHNIQUES);
  if (
    next.length === recentTechniques.length &&
    next.every((item, idx) => item.key === recentTechniques[idx]?.key && item.label === recentTechniques[idx]?.label)
  ) {
    return;
  }
  recentTechniques = next;
  emitTrailChange();
}

export function clearRecentTechniques(): void {
  if (recentTechniques.length === 0) return;
  recentTechniques = [];
  emitTrailChange();
}

export function resolveOriginRootPage(page: string | undefined): OriginRootPage | undefined {
  switch (page) {
    case "home":
    case "ai":
      return "home";
    case "techniques":
      return "techniques";
    case "community":
      return "community";
    case "lidian":
      return "lidian";
    case "dianji":
      return "dianji";
    case "xuanshi":
      return "xuanshi";
    case "profile":
    case "member":
      return "profile";
    default:
      return undefined;
  }
}

export function originPageLabel(page: OriginRootPage | undefined): string {
  return PRIMARY_SECTION_NAV.find((item) => item.page === page)?.label ?? "主菜单";
}

function isSameChartTechnique(prev: Route, next: Route): boolean {
  return (
    (prev.menu ?? "") === (next.menu ?? "") &&
    (prev.subtab ?? "") === (next.subtab ?? "") &&
    (prev.mode ?? "") === (next.mode ?? "")
  );
}

/**
 * 统一平切历史规则（移动端与桌面端一致）：
 * - 已处于技法工作台（#chart）时，同级技法互切、子标签切换、表单提交落盘均采用 replaceState，
 *   避免浏览器历史无限堆叠，确保一次返回 / 左滑即可直达进入前的来源主板块；
 * - 同一技法内部从结果页进入修改生辰/参数表单（result -> input）仍保留 pushState 子步骤，
 *   返回时先回到当前盘面，再返回则直达来源主板块；
 * - 历典各子页之间互跳同样采用平切替换，弹窗（save / auth）保持正常 push/pop。
 */
export function shouldReplacePeerHistory(
  prev: Route,
  next: Route,
  explicitReplace = false,
): boolean {
  if (next.modal || prev.modal) return explicitReplace;
  if (prev.page === "chart" && next.page === "chart") {
    if (prev.step === "result" && next.step === "input" && isSameChartTechnique(prev, next)) {
      return false;
    }
    return true;
  }
  if (isLidianChildRoute(prev) && isLidianChildRoute(next) && prev.subtab !== next.subtab) {
    return true;
  }
  return explicitReplace;
}

export function computeWorkbenchHistoryMeta(
  prev: Route,
  next: Route,
  prevState: WorkbenchHistoryMeta | null | undefined,
  willReplace: boolean,
): WorkbenchHistoryMeta {
  const prevCanBack = Boolean(prevState?.xuanyuCanBack);
  const prevOrigin = resolveOriginRootPage(prevState?.xuanyuOriginPage);
  const prevDepth = typeof prevState?.xuanyuChartDepth === "number" && prevState.xuanyuChartDepth > 0
    ? prevState.xuanyuChartDepth
    : 0;

  if (next.page === "chart") {
    if (prev.page !== "chart") {
      const origin = resolveOriginRootPage(prev.page) ?? prevOrigin ?? "techniques";
      return {
        xuanyuCanBack: willReplace ? prevCanBack : true,
        xuanyuOriginPage: origin,
        xuanyuChartDepth: 0,
      };
    }
    if (next.modal || prev.modal) {
      return {
        xuanyuCanBack: willReplace ? prevCanBack : true,
        ...(prevOrigin ? { xuanyuOriginPage: prevOrigin } : {}),
        xuanyuChartDepth: prevDepth,
      };
    }
    const isSubstepPush = !willReplace && prev.step === "result" && next.step === "input";
    return {
      xuanyuCanBack: willReplace ? prevCanBack : true,
      ...(prevOrigin ? { xuanyuOriginPage: prevOrigin } : {}),
      xuanyuChartDepth: isSubstepPush ? prevDepth + 1 : prevDepth,
    };
  }

  if (isLidianChildRoute(next)) {
    const entering = !isLidianChildRoute(prev);
    const origin = entering
      ? (resolveOriginRootPage(prev.page) ?? prevOrigin ?? "lidian")
      : (prevOrigin ?? "lidian");
    return {
      xuanyuCanBack: willReplace ? prevCanBack : true,
      xuanyuOriginPage: origin,
      xuanyuChartDepth: 0,
    };
  }

  if (next.page === "member" || next.page === "payment-return") {
    const entering = prev.page !== "member" && prev.page !== "payment-return";
    const origin = entering
      ? (resolveOriginRootPage(prev.page) ?? prevOrigin ?? "profile")
      : (prevOrigin ?? "profile");
    return {
      xuanyuCanBack: willReplace ? prevCanBack : true,
      xuanyuOriginPage: origin,
      xuanyuChartDepth: 0,
    };
  }

  return {
    xuanyuCanBack: willReplace ? prevCanBack : true,
  };
}

export function resolvePushStackBackAction(
  currentRoute: Route,
  historyState: WorkbenchHistoryMeta | null | undefined,
  historyLength: number,
  fallbackPage: PushStackFallbackPage,
): PushStackBackAction {
  const canBack = Boolean(historyState?.xuanyuCanBack) && historyLength > 1;
  if (!canBack) {
    return { type: "fallback", page: fallbackPage };
  }
  const depth = typeof historyState?.xuanyuChartDepth === "number" && historyState.xuanyuChartDepth > 0
    ? historyState.xuanyuChartDepth
    : 0;
  if (currentRoute.page === "chart") {
    if (currentRoute.step === "input" && depth > 0) {
      return { type: "history-back" };
    }
    if (depth > 0 && historyLength > depth + 1) {
      return { type: "history-go", delta: -(depth + 1) };
    }
    return { type: "history-back" };
  }
  return { type: "history-back" };
}

export function readCurrentOriginPage(
  page: string,
  historyState: WorkbenchHistoryMeta | null | undefined,
): OriginRootPage {
  const stored = resolveOriginRootPage(historyState?.xuanyuOriginPage);
  if (stored) return stored;
  if (page === "lidian") return "lidian";
  if (page === "member" || page === "payment-return") return "profile";
  return "techniques";
}
