import { createSharedPageSettingsStore } from "../sharedPageSettingsStore";
import { EAST_ASIA_TABS } from "./model";
import { ZHUFANG_TABS, MAYAN_CORRELATIONS } from "../zhufang/model";

export type EastAsiaSettings = {
  tab: "tibetan" | "zurkhai" | "sanmei" | "ninestar" | "loshu" | "iching";
  fenyeVersion: "common" | "fajue";
  ichingMerge: "horizon" | "upper" | "lower";
};

export type ZhufangSettings = {
  tab: "mayan" | "dreamspell" | "hd" | "spirit";
  mayanCorrelation: number;
  hdTrueNode: boolean;
  spiritQuadrant: number;
};

type TabItem<K extends string> = { key: K };

export const eastAsiaSettingsStore = createSharedPageSettingsStore<EastAsiaSettings>("horosa.dongya.settings.v1", {
  tab: {
    label: "当前页签",
    def: "tibetan",
    oneOf: (EAST_ASIA_TABS as ReadonlyArray<TabItem<EastAsiaSettings["tab"]>>).map((t) => t.key),
  },
  fenyeVersion: { label: "算命学藏干表", def: "common", oneOf: ["common", "fajue"] },
  ichingMerge: { label: "易卦合卦规则", def: "horizon", oneOf: ["horizon", "upper", "lower"] },
});

export const zhufangSettingsStore = createSharedPageSettingsStore<ZhufangSettings>("horosa.zhufang.settings.v1", {
  tab: {
    label: "当前页签",
    def: "mayan",
    oneOf: (ZHUFANG_TABS as ReadonlyArray<TabItem<ZhufangSettings["tab"]>>).map((t) => t.key),
  },
  mayanCorrelation: { label: "玛雅历关联常数", def: 584283, oneOf: MAYAN_CORRELATIONS },
  hdTrueNode: { label: "人类图真交点", def: true },
  spiritQuadrant: { label: "灵名字母象限", def: 1, oneOf: [1, 2, 3] },
});

// Flow year is a temporary input. Scope it to its birth source and share it
// with AI/export without writing birth data or temporary input to preferences.
const annual = new Map<string, number>();
const ANNUAL_EVENT = "xuanyu:arts-annual-input";

export function readArtsFlowYear(source: string): number | null {
  return annual.get(source) ?? null;
}

export function setArtsFlowYear(source: string, year: number | null) {
  if (year !== null && (!Number.isInteger(year) || year < 1 || year > 9999)) return;
  if (year === null) annual.delete(source);
  else {
    annual.delete(source);
    annual.set(source, year);
  }
  while (annual.size > 16) annual.delete(annual.keys().next().value!);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(ANNUAL_EVENT));
}

export function subscribeArtsFlowYear(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(ANNUAL_EVENT, listener);
  return () => window.removeEventListener(ANNUAL_EVENT, listener);
}
