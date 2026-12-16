import { getRealtimeCosmicSnapshot } from "../../../MobileDashboardPortal";
import type { CivilYmd } from "../../../platform/calendar/civilCalendar";
import type { buildHuangliDay } from "../../../platform/calendar/huangliDay.js";
import { HUANGLI_CONDITION_TYPES } from "../../../platform/zeri/huangliZeriConditionTypes.js";
import type { UserProfile } from "../../../profile/profileManager";
import type { ObservationPreferences } from "./observationPrefs";
import type {
  ObservationDimensionId,
  ObservationTraceTarget,
} from "./observationTrace";
import {
  personalityExcerpt,
  resolveObservationZodiac,
  targetYearGanzhi,
} from "./observationEngineCompute";
import {
  buildAlmanacSection,
  buildCareerSection,
  buildFortuneSection,
  buildIdentityBadges,
  buildLoveSection,
  buildPersonalitySection,
  type ObservationSectionBuildContext,
} from "./observationReportSections";
import type {
  ObservationComputedEngines,
  ObservationReportBundle,
  ObservationReportSection,
  ParsedObservationBirth,
} from "./observationReportTypes";

export type {
  ObservationBaziSummary,
  ObservationComputedEngines,
  ObservationEvidenceItem,
  ObservationIdentityBadge,
  ObservationReportBundle,
  ObservationReportSection,
  ObservationYanqinSummary,
  ObservationZiweiSummary,
  ParsedObservationBirth,
} from "./observationReportTypes";

export {
  buildObservationAlmanac,
  computeProfileEngines,
  parseObservationBirth,
} from "./observationEngineCompute";

function buildObservationReportBundle(args: {
  profile: UserProfile;
  birth: ParsedObservationBirth | null;
  engines: ObservationComputedEngines | undefined;
  date: string;
  dateParts: CivilYmd | null;
  zone: string;
  day: ReturnType<typeof buildHuangliDay> | null;
  dailyMansionName?: string;
  prefs: ObservationPreferences;
}): ObservationReportBundle {
  const { profile, birth, engines, date, dateParts, zone, day } = args;
  const dailyMansionName = args.dailyMansionName || (dateParts ? (engines?.dayMansionAt?.(dateParts.year, dateParts.month, dateParts.day) ?? "") : "");
  const enginesReady = Boolean(engines);
  const bazi = engines?.bazi ?? null;
  const ziwei = engines?.ziwei ?? null;
  const yanqin = engines?.yanqin ?? null;
  const yzjModel = engines?.yzjModel ?? null;

  const yzjPersonality = personalityExcerpt(yzjModel);
  const yzjPeriod = birth && yzjModel && dateParts
    ? (engines?.yzjPeriodAt?.(yzjModel, birth.date, date) ?? null)
    : null;
  const zodiac = resolveObservationZodiac(profile.date);
  const chong = day?.chong.shengxiao && zodiac
    ? HUANGLI_CONDITION_TYPES.chong_shengxiao.evaluate(day, { values: [zodiac], mode: "with" }).pass
    : null;
  const cosmic = getRealtimeCosmicSnapshot();
  const flowGanzhi = targetYearGanzhi(dateParts);

  const incompleteText = !birth
    ? "出生资料不完整或有误，请检查当前档案。"
    : !enginesReady
      ? "正在读取各术数实算结果…"
      : "当前档案暂无该维度实算结果。";

  const traceFor = (
    dimensionId: ObservationDimensionId,
    dimensionTitle: string,
    kind: string,
    menuId: string,
    sourceLabel: string,
    anchorNote: string,
    subtabId?: string,
    destination: ObservationTraceTarget["destination"] = { view: "birth" },
  ): ObservationTraceTarget => ({
    kind,
    menuId,
    subtabId,
    destination,
    sourceLabel,
    anchorNote,
    dimensionId,
    dimensionTitle,
  });

  const ctx: ObservationSectionBuildContext = {
    profile,
    birth,
    enginesReady,
    incompleteText,
    bazi,
    ziwei,
    yanqin,
    yzjPersonality,
    yzjPeriod,
    date,
    dateParts,
    zone,
    zodiac,
    chong,
    day,
    cosmic,
    dailyMansionName,
    flowGanzhi,
    traceFor,
  };

  const identityBadges = buildIdentityBadges(ctx);
  const sections: readonly ObservationReportSection[] = [
    buildPersonalitySection(ctx),
    buildFortuneSection(ctx),
    buildCareerSection(ctx),
    buildLoveSection(ctx),
    buildAlmanacSection(ctx),
  ];

  return {
    profileValid: Boolean(birth),
    enginesReady,
    dateValid: Boolean(dateParts),
    date,
    zone,
    zodiac,
    chong,
    day,
    yzjPersonality,
    yzjPeriod,
    cosmic,
    identityBadges,
    sections,
    signals: {
      dayClash: chong === true,
      baziPattern: bazi?.gejuName ?? "",
      ziweiPatterns: ziwei?.patterns.map((p) => p.name) ?? [],
      dayMasterLabel: bazi ? `${bazi.dayStem}${bazi.dayElement}${bazi.verdict}` : "",
      lifePalaceStars: ziwei?.lifeStars ?? [],
      careerStars: ziwei?.careerStars ?? [],
      loveStars: ziwei?.spouseStars ?? [],
      annualLabel: yzjPeriod?.annual.label ?? flowGanzhi,
      yzjStar: yzjPersonality?.star ?? "",
      dailyMansion: dailyMansionName,
    },
  };
}
