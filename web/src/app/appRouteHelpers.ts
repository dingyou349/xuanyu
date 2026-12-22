import type { OracleSubjectSnapshot } from "../ai/oracleBridge";
import { sourceSignature } from "../ai/sourceIdentity";
import type { PageMotionMode } from "../hooks/usePageMotion";
import { normalizeLidianTab } from "../pages/lidian/lidianTabs";
import { directionProfileKey as profileKey } from "../profile/profileIdentity";
import type { UserProfile } from "../profile/profileManager";
import {
  isPushStackRoute,
  LIDIAN_KNOWLEDGE_SUBTABS,
  parseRouteFromLocation,
  routeToRouterPath,
  withAppBasepath,
  type AppPageId,
  type Route,
  type RouteMode,
} from "../routes/appRoute";
import type { WorkbenchSource } from "../routes/workbenchSession";
import type { Chart } from "../types";

/** Resolves a navigation target (`"home"`, `"dianji"`, `"xuanshi"`, `"/lidian/astrodata"`, `"/profile?tab=charts"`, etc.) into a canonical `Route`. */
export function resolveNavigateTargetRoute(next: string, current: Route, lidianSubtab?: string): Route {
  if (next.startsWith("/")) {
    const [rawPath, rawSearch] = next.split("?", 2);
    return { ...current, ...parseRouteFromLocation(rawPath, rawSearch ? `?${rawSearch}` : ""), modal: undefined, save: undefined };
  }
  if (next === "lidian") {
    const subtab = lidianSubtab && LIDIAN_KNOWLEDGE_SUBTABS.has(lidianSubtab) ? undefined : lidianSubtab;
    return { ...current, page: "lidian", subtab, modal: undefined, save: undefined };
  }
  if (next === "dianji") return { ...current, page: "dianji", subtab: undefined, modal: undefined, save: undefined };
  if (next === "xuanshi") return { ...current, page: "xuanshi", subtab: undefined, modal: undefined, save: undefined };
  if (next === "profile") return { ...current, page: "profile", tab: undefined, modal: undefined, save: undefined };
  return { ...current, page: next as AppPageId, modal: undefined, save: undefined };
}

/** Formats a `Route` into the full history href matching the router's configured basepath. */
export function routerHistoryHrefFor(basepath: string | undefined, route: Route): string {
  const path = routeToRouterPath(route);
  return basepath && basepath !== "/" ? withAppBasepath(path) : path;
}

export const MOBILE_BAR_HIDDEN_PAGES = new Set(["chart", "ai", "member", "payment-return"]);
export const FOOTER_HIDDEN_PAGES = new Set(["home", "chart", "community", "ai", "dianji", "xuanshi"]);

export function computeAppShellViewFlags(args: {
  page: string;
  step: string;
  mode: RouteMode;
  kind: string;
  activeMenuId?: string;
  activeSubtabId?: string;
  lidianSubtab?: string;
  chart: Chart | null;
  chartProfileKey: string | null;
  activeProfile: UserProfile;
  formSource: WorkbenchSource;
  formDraftName?: string;
  hasDirectionSource: boolean;
}) {
  const isChartResultActive = args.page === "chart" && args.step === "result";
  const usingProfile =
    args.mode === "direction"
      ? !args.hasDirectionSource
      : args.chart && isChartResultActive
        ? args.chartProfileKey === profileKey(args.activeProfile)
        : args.formSource === "profile";
  const quickProfileName =
    args.mode !== "direction" && args.formSource === "temporary" && !isChartResultActive
      ? args.formDraftName?.trim() || "临时资料"
      : undefined;
  const isLidianKnowledge = args.page === "lidian" && Boolean(args.lidianSubtab && LIDIAN_KNOWLEDGE_SUBTABS.has(args.lidianSubtab));
  const transitionKey =
    args.page === "chart"
      ? `${args.page}:${args.step}:${args.kind}:${args.activeMenuId ?? ""}:${args.mode === "direction" ? "" : (args.activeSubtabId ?? "")}`
      : args.page === "lidian"
        ? `${args.page}:${isLidianKnowledge ? args.lidianSubtab : normalizeLidianTab(args.lidianSubtab)}`
        : args.page;
  return {
    isChartResultActive,
    usingProfile,
    quickProfileName,
    transitionKey,
    showMobileBar: !MOBILE_BAR_HIDDEN_PAGES.has(args.page) && !isLidianKnowledge,
    showFooter: !FOOTER_HIDDEN_PAGES.has(args.page) && !isLidianKnowledge,
  };
}

export const MOBILE_PAGE_LABELS: Record<string, string> = {
  home: "问策",
  ai: "问策",
  profile: "档案",
  techniques: "排盘",
  lidian: "历典",
  dianji: "典籍",
  xuanshi: "玄学史",
  community: "星社",
  member: "会员与订单",
  "payment-return": "支付结果",
};

const LIDIAN_SUBTAB_LABELS: Record<string, string> = {
  astrodata: "名人星盘",
  planetarium: "天文馆",
  verify: "验证",
};

export function resolveMobilePageLabel(page: string, topBarKindLabel: string, subtab?: string): string {
  if (page === "chart") return topBarKindLabel;
  if (page === "lidian" && subtab && LIDIAN_SUBTAB_LABELS[subtab]) return LIDIAN_SUBTAB_LABELS[subtab];
  return MOBILE_PAGE_LABELS[page] || topBarKindLabel;
}

export function profileFromSubjectSnapshot(
  base: UserProfile,
  snapshot?: OracleSubjectSnapshot | null,
): UserProfile {
  if (!snapshot) return base;
  const rawGender = String(snapshot.gender ?? "").toLowerCase();
  const gender: "male" | "female" =
    rawGender === "female" || rawGender === "女" || rawGender === "坤造" || rawGender === "0"
      ? "female"
      : rawGender === "male" || rawGender === "男" || rawGender === "乾造" || rawGender === "1"
        ? "male"
        : base.gender;
  return {
    ...base,
    name: snapshot.subjectName?.trim() || base.name,
    date: snapshot.date?.trim() || base.date,
    time: snapshot.time?.trim() || base.time,
    zone: snapshot.zone?.trim() || base.zone,
    cityName: snapshot.place?.trim() || base.cityName,
    latitude:
      typeof snapshot.latitude === "number" && Number.isFinite(snapshot.latitude)
        ? snapshot.latitude
        : base.latitude,
    longitude:
      typeof snapshot.longitude === "number" && Number.isFinite(snapshot.longitude)
        ? snapshot.longitude
        : base.longitude,
    gender,
  };
}

export function snapshotMatchesChart(
  snapshot: OracleSubjectSnapshot | null | undefined,
  currentChart: Chart | null,
): boolean {
  if (!currentChart) return false;
  if (!snapshot) return true;
  if (snapshot.sourceSignature && sourceSignature(currentChart) === snapshot.sourceSignature) {
    return true;
  }
  const params = currentChart.params;
  if (snapshot.date && String(params?.date ?? "") !== snapshot.date) return false;
  if (snapshot.time && String(params?.time ?? "").slice(0, 5) !== snapshot.time.slice(0, 5)) return false;
  if (snapshot.zone && String(params?.zone ?? "") !== snapshot.zone) return false;
  return true;
}

export function identityForProfile(profile: UserProfile): string {
  return JSON.stringify([
    profile.id,
    profile.date,
    profile.time,
    profile.zone,
    profile.latitude,
    profile.longitude,
    profile.gender,
    profile.cityName,
    profile.name,
    profile.isDst,
  ]);
}

export function resolveRouteMotion(from: Route, to: Route): PageMotionMode {
  if (
    (!isPushStackRoute(from) && isPushStackRoute(to)) ||
    (from.page === "chart" && from.step === "input" && to.page === "chart" && to.step === "result")
  ) {
    return "push";
  }
  if (
    (isPushStackRoute(from) && !isPushStackRoute(to)) ||
    (from.page === "chart" && from.step === "result" && to.page === "chart" && to.step === "input")
  ) {
    return "pop";
  }
  return "tab";
}
