import type { getRealtimeCosmicSnapshot } from "../../../MobileDashboardPortal";
import type { CivilYmd } from "../../../platform/calendar/civilCalendar";
import type { buildHuangliDay } from "../../../platform/calendar/huangliDay.js";
import type { UserProfile } from "../../../profile/profileManager";
import { formatDayItems, tenGodOfStem } from "./observationEngineCompute";
import type {
  ObservationBaziSummary,
  ObservationEvidenceItem,
  ObservationIdentityBadge,
  ObservationReportSection,
  ObservationTraceFactory,
  ObservationYanqinSummary,
  ObservationZiweiSummary,
  PalmCalculation,
  ParsedObservationBirth,
} from "./observationReportTypes";

export interface ObservationSectionBuildContext {
  profile: UserProfile;
  birth: ParsedObservationBirth | null;
  enginesReady: boolean;
  incompleteText: string;
  bazi: ObservationBaziSummary | null;
  ziwei: ObservationZiweiSummary | null;
  yanqin: ObservationYanqinSummary | null;
  yzjPersonality: { star: string; text: string } | null;
  yzjPeriod: ReturnType<PalmCalculation["yiZhangJingPeriodAt"]> | null;
  date: string;
  dateParts: CivilYmd | null;
  zone: string;
  zodiac: string;
  chong: boolean | null;
  day: ReturnType<typeof buildHuangliDay> | null;
  cosmic: ReturnType<typeof getRealtimeCosmicSnapshot>;
  dailyMansionName: string;
  flowGanzhi: string;
  traceFor: ObservationTraceFactory;
}

export function buildIdentityBadges(ctx: ObservationSectionBuildContext): ObservationIdentityBadge[] {
  const { bazi, ziwei, yzjPersonality, yanqin, zodiac, date, zone, traceFor } = ctx;
  const identityBadges: ObservationIdentityBadge[] = [];
  if (bazi) {
    identityBadges.push({
      id: "badge-bazi",
      label: "日主",
      value: `${bazi.dayStem}${bazi.dayElement}${bazi.verdict ? `·${bazi.verdict}` : ""}`,
      trace: traceFor("personality", "个性解读", "bazi", "bazi", "八字 · 日柱本命", `${bazi.dayStem}${bazi.dayElement}日主`),
    });
  }
  if (ziwei) {
    const lifeText = ziwei.lifeStars.length ? ziwei.lifeStars.join("·") : `命宫${ziwei.lifePalaceBranch}`;
    identityBadges.push({
      id: "badge-ziwei",
      label: "命宫",
      value: lifeText,
      trace: traceFor("personality", "个性解读", "ziwei", "ziwei", "紫微 · 命宫主星", lifeText),
    });
  }
  if (yzjPersonality) {
    identityBadges.push({
      id: "badge-yzj",
      label: "时星",
      value: yzjPersonality.star,
      trace: traceFor("personality", "个性解读", "yizhangjing", "mingother", "一掌经 · 时柱星性", yzjPersonality.star, "yizhangjing"),
    });
  }
  if (yanqin) {
    identityBadges.push({
      id: "badge-yanqin",
      label: "本命宿",
      value: yanqin.birthMansionName,
      trace: traceFor("personality", "个性解读", "xianqin", "mingother", "演禽 · 出生日禽", yanqin.birthMansionName, "xianqin"),
    });
  }
  if (zodiac) {
    identityBadges.push({
      id: "badge-zodiac",
      label: "生肖",
      value: `属${zodiac}`,
      trace: traceFor("almanac", "择日", "zeri", "zeri", "黄历 · 本命生肖", `属${zodiac}`, "huanglizeri", { view: "almanac", date, zone }),
    });
  }
  return identityBadges;
}

export function buildPersonalitySection(ctx: ObservationSectionBuildContext): ObservationReportSection {
  const { birth, enginesReady, incompleteText, yzjPersonality, bazi, ziwei, yanqin, traceFor } = ctx;
  const personalityEvidences: ObservationEvidenceItem[] = [];
  if (yzjPersonality) {
    personalityEvidences.push({
      id: "ev-yzj-birth",
      techniqueLabel: "一掌经",
      anchor: `时柱 ${yzjPersonality.star}`,
      excerpt: yzjPersonality.text,
      detail: `时柱落「${yzjPersonality.star}」：${yzjPersonality.text}`,
      trace: traceFor("personality", "个性解读", "yizhangjing", "mingother", "一掌经 · 时柱星性", yzjPersonality.star, "yizhangjing"),
    });
  }
  if (bazi) {
    personalityEvidences.push({
      id: "ev-bazi-daymaster",
      techniqueLabel: "八字",
      anchor: `${bazi.dayStem}${bazi.dayElement}日主${bazi.verdict ? `（${bazi.verdict}）` : ""}`,
      excerpt: `四柱 ${bazi.pillarsText}；五行以${bazi.dominantElement || "中和"}见旺。`,
      detail: `四柱：${bazi.pillarsText}，日主${bazi.dayStem}${bazi.dayElement}（${bazi.verdict}），五行最旺「${bazi.dominantElement}」、最弱「${bazi.weakestElement}」。`,
      trace: traceFor("personality", "个性解读", "bazi", "bazi", "八字 · 日主强弱", `${bazi.dayStem}${bazi.dayElement} · ${bazi.verdict}`),
    });
  }
  if (ziwei) {
    const lifeDesc = ziwei.lifeStars.length ? `${ziwei.lifeStars.join("、")}坐命（${ziwei.lifePalaceBranch}宫）` : `借星安命（${ziwei.lifePalaceBranch}宫）`;
    personalityEvidences.push({
      id: "ev-ziwei-life",
      techniqueLabel: "紫微",
      anchor: lifeDesc,
      excerpt: `身宫在${ziwei.bodyPalaceName}，命主${ziwei.lifeLord}、身主${ziwei.bodyLord}。`,
      detail: `${lifeDesc}；${ziwei.wuxingJuText}，身宫落${ziwei.bodyPalaceName}${ziwei.bodyStars.length ? `（${ziwei.bodyStars.join("、")}）` : ""}，命主${ziwei.lifeLord}。`,
      trace: traceFor("personality", "个性解读", "ziwei", "ziwei", "紫微 · 命身十二宫", lifeDesc),
    });
  }
  if (yanqin) {
    personalityEvidences.push({
      id: "ev-yanqin-birth",
      techniqueLabel: "演禽",
      anchor: `${yanqin.birthMansionName}（${yanqin.birthElement}）`,
      excerpt: `${yanqin.birthMansionQuad}方${yanqin.birthMansionName}，年禽${yanqin.yearQinName}。`,
      detail: `出生日值宿「${yanqin.birthMansionName}」（七曜${yanqin.birthMansionYao}，五行属${yanqin.birthElement}），年禽「${yanqin.yearQinName}」。`,
      trace: traceFor("personality", "个性解读", "xianqin", "mingother", "演禽 · 日禽本宿", yanqin.birthMansionName, "xianqin"),
    });
  }

  return {
    id: "personality",
    title: "个性解读",
    subtitle: "一掌经 · 时柱星性",
    sourceSummary: personalityEvidences.map((e) => e.techniqueLabel).join(" · ") || "一掌经 · 八字 · 紫微",
    headline: yzjPersonality ? `${yzjPersonality.star} · 原文节选` : (bazi ? `${bazi.dayStem}${bazi.dayElement}日主 · ${bazi.verdict}` : ""),
    summary: yzjPersonality?.text ?? (bazi ? `四柱 ${bazi.pillarsText}，日主${bazi.dayStem}${bazi.dayElement}${bazi.verdict ? `（${bazi.verdict}）` : ""}。` : ""),
    primaryActionLabel: "查看一掌经",
    primaryTrace: traceFor("personality", "个性解读", "yizhangjing", "mingother", "一掌经 · 时柱星性", yzjPersonality?.star ?? "本命星性", "yizhangjing"),
    evidences: personalityEvidences,
    aiPrompt: `请结合我的一掌经时柱「${yzjPersonality?.star ?? "待定"}」、八字日主「${bazi ? `${bazi.dayStem}${bazi.dayElement}${bazi.verdict}` : "待定"}」和紫微命宫「${ziwei?.lifeStars.join("·") || ziwei?.lifePalaceBranch || "待定"}」，解读我的核心性格潜能与适合的发展方式`,
    hasData: personalityEvidences.length > 0,
    emptyMessage: !birth ? incompleteText : !enginesReady ? incompleteText : "当前档案暂无一掌经与本命星象结果。",
  };
}

export function buildFortuneSection(ctx: ObservationSectionBuildContext): ObservationReportSection {
  const { birth, enginesReady, incompleteText, bazi, yzjPeriod, date, dateParts, zone, flowGanzhi, traceFor } = ctx;
  const targetYear = dateParts?.year;
  const flowStem = flowGanzhi.charAt(0);
  const flowTenGod = bazi && flowStem ? tenGodOfStem(bazi.dayStem, flowStem) : "";
  const activeDayun = bazi && targetYear
    ? bazi.dayunList.find((d, i) => {
        const nextStart = bazi.dayunList[i + 1]?.startYear ?? 99999;
        return targetYear >= d.startYear && targetYear < nextStart;
      }) ?? bazi.dayunList[0]
    : undefined;

  const fortuneEvidences: ObservationEvidenceItem[] = [];
  if (yzjPeriod) {
    const limitDesc = yzjPeriod.limit
      ? `大限 ${yzjPeriod.limit.star} · ${yzjPeriod.limit.from}–${yzjPeriod.limit.to}岁`
      : yzjPeriod.childhood
        ? `童限 ${yzjPeriod.childhood.star}`
        : "现有盘面暂无该岁大限";
    fortuneEvidences.push({
      id: "ev-yzj-fortune",
      techniqueLabel: "一掌经",
      anchor: yzjPeriod.limit ? `大限 ${yzjPeriod.limit.star}` : yzjPeriod.annual.label,
      excerpt: yzjPeriod.limit?.yunshi ? `${limitDesc}；断语：${yzjPeriod.limit.yunshi}` : `${limitDesc} · ${yzjPeriod.annual.label}`,
      detail: `${yzjPeriod.year}年（${yzjPeriod.age}虚岁），${limitDesc}${yzjPeriod.limit?.yunshi ? `，大限断语「${yzjPeriod.limit.yunshi}」` : ""}，${yzjPeriod.annual.label}${yzjPeriod.annual.text ? `（${yzjPeriod.annual.text}）` : ""}。`,
      trace: traceFor("fortune", "运势", "yizhangjing", "mingother", "一掌经 · 大限运限", `${yzjPeriod.age}虚岁 · ${yzjPeriod.annual.label}`, "yizhangjing", { view: "fortune", date, zone }),
    });
  }
  if (bazi && dateParts) {
    const dayunPart = activeDayun ? `大运 ${activeDayun.stem}${activeDayun.branch}（${activeDayun.age}岁起）` : bazi.directInfo;
    const flowPart = flowGanzhi ? `流年 ${flowGanzhi}${flowTenGod ? `（${flowTenGod}）` : ""}` : "";
    fortuneEvidences.push({
      id: "ev-bazi-fortune",
      techniqueLabel: "八字",
      anchor: flowPart || `${targetYear}年流运`,
      excerpt: [dayunPart, flowPart].filter(Boolean).join(" · "),
      detail: `${dateParts.year}年查看：${dayunPart}${flowPart ? `，岁运值「${flowPart}」` : ""}。`,
      trace: traceFor("fortune", "运势", "bazi", "bazi", "八字 · 大运流年", flowPart || dayunPart, undefined, { view: "fortune", date, zone }),
    });
  }
  if (birth && dateParts) {
    fortuneEvidences.push({
      id: "ev-direction",
      techniqueLabel: "星运",
      anchor: `${date} 推运`,
      excerpt: `按档案坐标锚定 ${date}，可核对返照、次限、弧运与法达主星。`,
      detail: `携带查看日期 ${date} 进入星运工作台，复核返照盘、太阳弧、小限与十年大运时间线。`,
      trace: traceFor("fortune", "运势", "astrology", "direction", "星运 · 推运台", date, undefined, { view: "fortune", date, zone }),
    });
  }

  return {
    id: "fortune",
    title: "运势",
    subtitle: "一掌经 · 正月初一换年",
    sourceSummary: fortuneEvidences.map((e) => e.techniqueLabel).join(" · ") || "一掌经 · 八字 · 星运",
    headline: yzjPeriod ? `${yzjPeriod.year}年 · ${yzjPeriod.age}虚岁` : (flowGanzhi ? `${targetYear}年 · ${flowGanzhi}` : ""),
    summary: yzjPeriod
      ? [
          yzjPeriod.limit ? `大限 ${yzjPeriod.limit.star} · ${yzjPeriod.limit.from}–${yzjPeriod.limit.to}岁` : yzjPeriod.childhood ? `童限 ${yzjPeriod.childhood.star}` : "",
          yzjPeriod.limit?.yunshi ? `大限断语 · ${yzjPeriod.limit.yunshi}` : "",
          `${yzjPeriod.annual.label}${yzjPeriod.annual.text ? ` · ${yzjPeriod.annual.text}` : ""}`,
        ].filter(Boolean).join("｜")
      : (fortuneEvidences[0]?.excerpt ?? ""),
    primaryActionLabel: "查看一掌经运限",
    primaryTrace: traceFor(
      "fortune",
      "运势",
      "yizhangjing",
      "mingother",
      "一掌经 · 大限运限",
      yzjPeriod ? `${yzjPeriod.age}虚岁` : "当期运限",
      "yizhangjing",
      { view: "fortune", date, zone },
    ),
    evidences: fortuneEvidences,
    aiPrompt: `请根据我在 ${date} 的流年运限（${yzjPeriod ? `${yzjPeriod.age}虚岁 ${yzjPeriod.annual.label}` : ""} ${flowGanzhi ? `八字流年 ${flowGanzhi}${flowTenGod}` : ""}），帮我分析这一阶段需要注意的节奏、机会与关键节点`,
    hasData: Boolean(dateParts && birth && (yzjPeriod || fortuneEvidences.length > 0)),
    emptyMessage: !dateParts ? "请选择有效的查看日期。" : !birth ? incompleteText : enginesReady ? "所选日期无可用运限。" : incompleteText,
  };
}

export function buildCareerSection(ctx: ObservationSectionBuildContext): ObservationReportSection {
  const { bazi, ziwei, incompleteText, traceFor } = ctx;
  const careerEvidences: ObservationEvidenceItem[] = [];
  if (bazi) {
    const gejuLabel = bazi.gejuName || "常规格局";
    const xiText = bazi.xiElements.length ? `喜用${bazi.xiElements.join("·")}` : "五行平衡取用";
    const jiText = bazi.jiElements.length ? `忌${bazi.jiElements.join("·")}` : "";
    careerEvidences.push({
      id: "ev-bazi-career",
      techniqueLabel: "八字",
      anchor: `${gejuLabel} · ${xiText}`,
      excerpt: `${bazi.chengBaiVerdict ? `格局${bazi.chengBaiVerdict}` : gejuLabel}${bazi.chengBaiReason ? `：${bazi.chengBaiReason}` : ""}`,
      detail: `${gejuLabel}（${xiText}${jiText ? `，${jiText}` : ""}）。${bazi.chengBaiReason || ""}`.trim(),
      trace: traceFor("career", "事业与财帛", "bazi", "bazi", "八字 · 格局用神", `${gejuLabel} · ${xiText}`),
    });
  }
  if (ziwei) {
    const careerText = ziwei.careerStars.length ? `官禄 ${ziwei.careerStars.join("·")}` : "官禄宫借对宫";
    const wealthText = ziwei.wealthStars.length ? `财帛 ${ziwei.wealthStars.join("·")}` : "财帛宫借对宫";
    const patternNote = ziwei.patterns[0] ? `命中「${ziwei.patterns[0].name}」：${ziwei.patterns[0].duanyi}` : ziwei.wuxingJuText;
    careerEvidences.push({
      id: "ev-ziwei-career",
      techniqueLabel: "紫微",
      anchor: `${careerText} · ${wealthText}`,
      excerpt: patternNote,
      detail: `${careerText}，${wealthText}。${patternNote}`.trim(),
      trace: traceFor("career", "事业与财帛", "ziwei", "ziwei", "紫微 · 官禄与财帛宫", `${careerText} / ${wealthText}`),
    });
  }

  return {
    id: "career",
    title: "事业与财帛",
    subtitle: "八字格局 · 紫微财官双宫",
    sourceSummary: careerEvidences.map((e) => e.techniqueLabel).join(" · ") || "八字 · 紫微",
    headline: bazi ? `${bazi.gejuName || "命局取向"} · 喜${bazi.xiElements.join("·") || "均衡"}` : (ziwei?.careerStars.join(" · ") || ""),
    summary: careerEvidences[0]?.excerpt || ziwei?.patterns[0]?.duanyi || "",
    primaryActionLabel: "查看八字格局",
    primaryTrace: traceFor("career", "事业与财帛", "bazi", "bazi", "八字 · 格局用神", bazi?.gejuName || "四柱格局"),
    evidences: careerEvidences,
    aiPrompt: `结合八字「${bazi?.gejuName || "命局"}（喜${bazi?.xiElements.join("·") || "待核"}）」与紫微官禄/财帛宫（${ziwei?.careerStars.join("·") || "待核"} / ${ziwei?.wealthStars.join("·") || "待核"}），具体分析我当前的事业发力方向与求财重心`,
    hasData: careerEvidences.length > 0,
    emptyMessage: incompleteText,
  };
}

export function buildLoveSection(ctx: ObservationSectionBuildContext): ObservationReportSection {
  const { profile, birth, bazi, ziwei, incompleteText, traceFor } = ctx;
  const loveEvidences: ObservationEvidenceItem[] = [];
  if (ziwei) {
    const spouseText = ziwei.spouseStars.length ? `夫妻宫 ${ziwei.spouseStars.join("·")}` : "夫妻宫借星";
    const friendsText = ziwei.friendsStars.length ? `交友宫 ${ziwei.friendsStars.join("·")}` : "交友宫辅照";
    loveEvidences.push({
      id: "ev-ziwei-love",
      techniqueLabel: "紫微",
      anchor: `${spouseText} · ${friendsText}`,
      excerpt: `${spouseText}，人际协作与贵人往来看${friendsText}。`,
      detail: `夫妻宫见${ziwei.spouseStars.length ? ziwei.spouseStars.join("、") : "空宫借对宫"}，反映伴侣互动气质；交友宫见${ziwei.friendsStars.length ? ziwei.friendsStars.join("、") : "辅星引动"}。`,
      trace: traceFor("love", "情感与人际", "ziwei", "ziwei", "紫微 · 夫妻与交友宫", spouseText),
    });
  }
  if (bazi) {
    const spousePalace = `日支${bazi.dayBranch}${bazi.daySpouseGod ? `（${bazi.daySpouseGod}）` : ""}`;
    loveEvidences.push({
      id: "ev-bazi-love",
      techniqueLabel: "八字",
      anchor: spousePalace,
      excerpt: `日坐${spousePalace}，配${bazi.dayStem}${bazi.dayElement}日主定相处底色。`,
      detail: `八字日柱「${bazi.dayStem}${bazi.dayBranch}」，配偶宫坐${bazi.dayBranch}（${bazi.daySpouseGod || "本气"}），可结合合盘检验两人气场冷暖生克。`,
      trace: traceFor("love", "情感与人际", "bazi", "bazi", "八字 · 日支夫妻宫", spousePalace),
    });
  }
  if (birth) {
    loveEvidences.push({
      id: "ev-synastry-entry",
      techniqueLabel: "合盘",
      anchor: "双人关系对比",
      excerpt: "支持与亲友或伴侣档案发起比较盘、组合盘与关系量化。",
      detail: "若要查看与特定对象的情感默契与冲突位，可直接进入合盘比较工作台选用对方档案对比。",
      trace: traceFor("love", "情感与人际", "synastry", "relativechart", "合盘 · 比较盘", profile.name, "Comp"),
    });
  }

  return {
    id: "love",
    title: "情感与人际",
    subtitle: "紫微夫妻交友 · 八字日支",
    sourceSummary: loveEvidences.slice(0, 2).map((e) => e.techniqueLabel).join(" · ") || "紫微 · 八字 · 合盘",
    headline: ziwei ? (ziwei.spouseStars.length ? `夫妻宫 · ${ziwei.spouseStars.join("·")}` : "夫妻宫 · 借对宫参看") : (bazi ? `日支 · ${bazi.dayBranch}` : ""),
    summary: loveEvidences[0]?.excerpt || "",
    primaryActionLabel: "查看紫微夫妻宫",
    primaryTrace: traceFor("love", "情感与人际", "ziwei", "ziwei", "紫微 · 夫妻宫", ziwei?.spouseStars.join("·") || "夫妻宫"),
    evidences: loveEvidences,
    aiPrompt: `请结合我的紫微夫妻宫（${ziwei?.spouseStars.join("·") || "待核"}）、交友宫（${ziwei?.friendsStars.join("·") || "待核"}）与八字日支「${bazi?.dayBranch || "待核"}（${bazi?.daySpouseGod || "本气"}）」，分析我在亲密关系与人际协作上的相处模式与契合方向`,
    hasData: loveEvidences.length > 0 && Boolean(bazi || ziwei),
    emptyMessage: incompleteText,
  };
}

export function buildAlmanacSection(ctx: ObservationSectionBuildContext): ObservationReportSection {
  const { date, zone, zodiac, chong, day, cosmic, dailyMansionName, traceFor } = ctx;
  const almanacEvidences: ObservationEvidenceItem[] = [];
  if (day) {
    const chongText = chong === null
      ? (day.chong.desc || "通用日课")
      : `属${zodiac} · 当日${chong ? "相冲" : "未冲本命生肖"}`;
    almanacEvidences.push({
      id: "ev-huangli-day",
      techniqueLabel: "黄历",
      anchor: `${day.lunar.text}${day.jianchu?.name ? ` · ${day.jianchu.name}日` : ""}`,
      excerpt: `宜：${formatDayItems(day.yi)}；忌：${formatDayItems(day.ji)}（${chongText}）。`,
      detail: `${day.lunar.text}（${day.jianchu?.name ?? ""}），宜${formatDayItems(day.yi)}，忌${formatDayItems(day.ji)}。${day.chong.desc ? `${day.chong.desc}${day.chong.sha ? ` · 煞${day.chong.sha}` : ""}；` : ""}${chongText}。`,
      trace: traceFor("almanac", "择日", "zeri", "zeri", "黄历择日 · 当日日课", day.lunar.text, "huanglizeri", { view: "almanac", date, zone }),
    });
    almanacEvidences.push({
      id: "ev-calendar-sky",
      techniqueLabel: "实时天象",
      anchor: `${cosmic.phaseName} · 日${cosmic.sunSign}${dailyMansionName ? ` · 值宿${dailyMansionName}` : ""}`,
      excerpt: `月相${cosmic.phaseName}（照度 ${cosmic.illumination}%），太阳入${cosmic.sunSign}、月亮行${cosmic.moonSign}。`,
      detail: `实时天象：${cosmic.phaseName}，日居${cosmic.sunSign}，月行${cosmic.moonSign}${dailyMansionName ? `，值日二十八宿「${dailyMansionName}」` : ""}。`,
      trace: traceFor("almanac", "择日", "planetarium", "planetarium", "天文馆 · 实时天象", `${cosmic.phaseName} · 日${cosmic.sunSign}`),
    });
  }

  return {
    id: "almanac",
    title: "择日",
    subtitle: "通用 · 老黄历日课",
    sourceSummary: dailyMansionName ? "黄历 · 生肖合参 · 二十八宿" : "黄历 · 命主生肖合参",
    headline: day ? day.lunar.text : "",
    summary: day
      ? `宜${formatDayItems(day.yi)}；忌${formatDayItems(day.ji)}${chong !== null ? `；属${zodiac}${chong ? "当日相冲" : "未冲"}` : ""}`
      : "",
    primaryActionLabel: "打开黄历择日",
    primaryTrace: traceFor("almanac", "择日", "zeri", "zeri", "黄历择日 · 当日日课", day?.lunar.text ?? date, "huanglizeri", { view: "almanac", date, zone }),
    evidences: almanacEvidences,
    aiPrompt: `请结合 ${date} 的老黄历（${day?.lunar.text ?? date}，宜${day ? formatDayItems(day.yi) : ""}，忌${day ? formatDayItems(day.ji) : ""}${chong !== null ? `，命主属${zodiac}${chong ? "当日相冲" : "未冲"}` : ""}），给出今天日程、谈判或出行的具体择时避忌建议`,
    hasData: Boolean(day),
    emptyMessage: date ? "该日期暂无黄历日课。" : "请选择查看日期。",
  };
}
