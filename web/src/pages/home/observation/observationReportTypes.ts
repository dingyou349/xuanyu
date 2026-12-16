import type { getRealtimeCosmicSnapshot } from "../../../MobileDashboardPortal";
import type { buildHuangliDay } from "../../../platform/calendar/huangliDay.js";
import type { YiZhangJingModel } from "../../../platform/yizhangjing";
import type { UserProfile } from "../../../profile/profileManager";
import type {
  ObservationDimensionId,
  ObservationTraceTarget,
} from "./observationTrace";

export type PalmCalculation = typeof import("../../../renderers/yizhangjing/yizhangjingCalculation");

export interface ParsedObservationBirth {
  name: string;
  date: string;
  time: string;
  zone: string;
  gender: "male" | "female";
  longitude: number;
  latitude: number;
  cityName?: string;
  isDst?: boolean;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface ObservationBaziSummary {
  pillarsText: string;
  yearStemBranch: string;
  monthStemBranch: string;
  dayStem: string;
  dayBranch: string;
  dayElement: string;
  verdict: string;
  dominantElement: string;
  weakestElement: string;
  gejuName: string;
  xiElements: string[];
  jiElements: string[];
  chengBaiVerdict: string;
  chengBaiReason: string;
  daySpouseGod: string;
  directInfo: string;
  dayunList: Array<{ age: number; startYear: number; stem: string; branch: string }>;
}

export interface ObservationZiweiSummary {
  wuxingJuText: string;
  lifePalaceBranch: string;
  lifeStars: string[];
  bodyPalaceName: string;
  bodyStars: string[];
  careerStars: string[];
  wealthStars: string[];
  spouseStars: string[];
  friendsStars: string[];
  lifeLord: string;
  bodyLord: string;
  patterns: Array<{ name: string; category?: string; duanyi: string }>;
}

export interface ObservationYanqinSummary {
  birthMansionName: string;
  birthMansionYao: string;
  birthMansionQuad: string;
  birthElement: string;
  yearQinName: string;
}

export interface ObservationComputedEngines {
  profile: UserProfile;
  yzjModel: YiZhangJingModel | null;
  yzjPeriodAt?: PalmCalculation["yiZhangJingPeriodAt"];
  bazi: ObservationBaziSummary | null;
  ziwei: ObservationZiweiSummary | null;
  yanqin: ObservationYanqinSummary | null;
  dayMansionAt?: (year: number, month: number, day: number) => string;
}

export interface ObservationEvidenceItem {
  id: string;
  techniqueLabel: string;
  anchor: string;
  excerpt: string;
  detail: string;
  trace: ObservationTraceTarget;
}

export interface ObservationReportSection {
  id: ObservationDimensionId;
  title: string;
  subtitle: string;
  sourceSummary: string;
  headline: string;
  summary: string;
  primaryActionLabel: string;
  primaryTrace: ObservationTraceTarget;
  evidences: ObservationEvidenceItem[];
  aiPrompt: string;
  hasData: boolean;
  emptyMessage?: string;
}

export interface ObservationIdentityBadge {
  id: string;
  label: string;
  value: string;
  trace: ObservationTraceTarget;
}

export interface ObservationReportBundle {
  profileValid: boolean;
  enginesReady: boolean;
  dateValid: boolean;
  date: string;
  zone: string;
  zodiac: string;
  chong: boolean | null;
  day: ReturnType<typeof buildHuangliDay> | null;
  yzjPersonality: { star: string; text: string } | null;
  yzjPeriod: ReturnType<PalmCalculation["yiZhangJingPeriodAt"]> | null;
  cosmic: ReturnType<typeof getRealtimeCosmicSnapshot>;
  identityBadges: ObservationIdentityBadge[];
  sections: readonly ObservationReportSection[];
  signals: {
    dayClash: boolean;
    baziPattern: string;
    ziweiPatterns: string[];
    dayMasterLabel: string;
    lifePalaceStars: string[];
    careerStars: string[];
    loveStars: string[];
    annualLabel: string;
    yzjStar: string;
    dailyMansion: string;
  };
}

export type ObservationTraceFactory = (
  dimensionId: ObservationDimensionId,
  dimensionTitle: string,
  kind: string,
  menuId: string,
  sourceLabel: string,
  anchorNote: string,
  subtabId?: string,
  destination?: ObservationTraceTarget["destination"],
) => ObservationTraceTarget;
