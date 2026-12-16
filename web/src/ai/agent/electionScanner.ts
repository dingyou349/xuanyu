import { safeZoneCurrentCivil } from "../../design/techniqueCapabilityParams";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { buildHuangliSnapshotText } from "../../platform/calendar/huangliSnapshot.js";
import { personBazi, scoreDateForPersonExport } from "../../platform/calendar/riziEngine.js";
import { explainHuangliAt, scanHuangli } from "../../platform/zeri/huangliZeriScanEngine.js";
import { runScan } from "../../platform/zeri/scanOrchestrator.js";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import { sourceSignature } from "../sourceIdentity";
import { resolveTechniqueAnchor } from "./intentRouter";
import {
  buildProfileChartParams,
  DEFAULT_INSTANT_CASE_LOCATION,
  hasValidBirthProfile,
} from "./dimensionCalculators";
import type { GroundedFact, ZeriScanWindowSummary } from "./types";

function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function detectElectionEvent(query: string): {
  eventKey: string;
  eventLabel: string;
  yiKeywords: string[];
} {
  if (/搬家|入宅|乔迁|移徙/.test(query)) return { eventKey: "move", eventLabel: "入宅搬迁", yiKeywords: ["入宅", "移徙"] };
  if (/签约|立券|合同|交易|合作/.test(query)) return { eventKey: "trade", eventLabel: "签约交易", yiKeywords: ["立券", "交易"] };
  if (/开业|开市|开张|动工/.test(query)) return { eventKey: "start", eventLabel: "开业开市", yiKeywords: ["开市", "开张"] };
  if (/结婚|嫁娶|领证|订婚|纳采/.test(query)) return { eventKey: "marriage", eventLabel: "婚嫁纳采", yiKeywords: ["嫁娶", "纳采"] };
  if (/出行|旅游|远行|出差/.test(query)) return { eventKey: "travel", eventLabel: "出行远行", yiKeywords: ["出行"] };
  if (/安床/.test(query)) return { eventKey: "bed", eventLabel: "安床", yiKeywords: ["安床"] };
  return { eventKey: "general", eventLabel: "综合吉日", yiKeywords: [] };
}

export async function runBoundedElectionScan(input: {
  query: string;
  selfProfile?: UserProfile | null;
  windowDays?: number;
  startDate?: string;
  includeCelestialScan?: boolean;
  signal?: AbortSignal;
}): Promise<{
  chart: Chart;
  facts: GroundedFact[];
  zeriWindow: ZeriScanWindowSummary;
}> {
  const zone = input.selfProfile?.zone || DEFAULT_INSTANT_CASE_LOCATION.zone;
  const now = safeZoneCurrentCivil(zone);
  const startDate = input.startDate && /^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ? input.startDate : now.date;
  const boundedDays = Math.max(7, Math.min(14, Math.round(input.windowDays ?? 14)));
  const endDate = addDaysYmd(startDate, boundedDays - 1);
  const evt = detectElectionEvent(input.query);

  const tree = evt.yiKeywords.length
    ? {
        type: "all",
        conditions: [
          { type: "yi_has", params: { values: evt.yiKeywords, matchMode: "any" } },
          { type: "xiongsha_not", params: { values: ["月破", "致死", "四废"], mode: "without" } },
        ],
      }
    : {
        type: "all",
        conditions: [{ type: "tianshen_dao", params: { dao: "黄道", values: [] } }],
      };

  const scanRes = await scanHuangli({
    cfg: { startDate, endDate },
    tree,
    signal: input.signal,
    limits: { maxHits: 14 },
  });

  const candidateDates: string[] = [];
  for (const row of scanRes.intervals ?? []) {
    let cur = String(row.start);
    const stop = String(row.end);
    while (cur <= stop && candidateDates.length < boundedDays) {
      candidateDates.push(cur);
      if (cur === stop) break;
      cur = addDaysYmd(cur, 1);
    }
  }
  if (candidateDates.length === 0) {
    for (let i = 0; i < boundedDays; i++) {
      candidateDates.push(addDaysYmd(startDate, i));
    }
  }

  let selfBazi: ReturnType<typeof personBazi> | null = null;
  if (hasValidBirthProfile(input.selfProfile)) {
    try {
      selfBazi = personBazi(buildProfileChartParams(input.selfProfile));
    } catch {
      selfBazi = null;
    }
  }

  const scoredCandidates = candidateDates
    .map((ymd) => {
      const [y, m, d] = ymd.split("-").map(Number);
      const day = buildHuangliDay(y, m, d, 12);
      const personScore = selfBazi
        ? scoreDateForPersonExport(ymd, selfBazi, {
            event: evt.eventKey,
            gender: input.selfProfile?.gender === "female" ? 0 : 1,
          })
        : null;
      const baseScore =
        (day.tianshen?.type === "黄道" ? 2 : 0) +
        (day.jianchu?.jx === "good" ? 2 : day.jianchu?.jx === "bad" ? -2 : 0) +
        (day.xiu?.jx === "good" ? 1 : 0);
      const totalScore = personScore ? (personScore.hardBlock ? -999 : baseScore + personScore.score) : baseScore;
      return { ymd, day, personScore, totalScore };
    })
    .filter((item) => !item.personScore?.hardBlock)
    .sort((a, b) => b.totalScore - a.totalScore || (a.ymd < b.ymd ? -1 : 1));

  const topCandidate =
    scoredCandidates[0] ??
    (() => {
      const [y, m, d] = startDate.split("-").map(Number);
      return { ymd: startDate, day: buildHuangliDay(y, m, d, 12), personScore: null, totalScore: 0 };
    })();

  const topExplain = explainHuangliAt({ tree, t: topCandidate.ymd });
  const snapshotText = buildHuangliSnapshotText(topCandidate.day, {});
  const lat = input.selfProfile?.latitude ?? DEFAULT_INSTANT_CASE_LOCATION.latitude;
  const lon = input.selfProfile?.longitude ?? DEFAULT_INSTANT_CASE_LOCATION.longitude;
  const cityName = input.selfProfile?.cityName || DEFAULT_INSTANT_CASE_LOCATION.cityName;

  const calendarChart: Chart = {
    kind: "calendar",
    name: `${evt.eventLabel}择吉 · ${topCandidate.ymd}`,
    params: {
      date: topCandidate.ymd,
      time: "12:00:00",
      zone,
      latitude: lat,
      longitude: lon,
      lat,
      lon,
      cityName,
      place: cityName,
    },
    coreVersion: "xuanyu-zeri-0.3",
    result: {
      day: topCandidate.day,
      snapshotText,
      topPickDate: topCandidate.ymd,
      topExplain,
      intervals: scanRes.intervals ?? [],
      candidates: scoredCandidates.slice(0, 5).map((c) => ({
        date: c.ymd,
        score: c.totalScore,
        jianchu: c.day.jianchu?.name,
        tianshen: `${c.day.tianshen?.type || ""}${c.day.tianshen?.name || ""}`,
        yi: (c.day.yi ?? []).slice(0, 8),
        ji: (c.day.ji ?? []).slice(0, 6),
        reasons: c.personScore?.reasons ?? [],
      })),
      window: { startDate, endDate, days: boundedDays },
    },
    calculatedAt: new Date().toISOString(),
  };

  const chartSig = sourceSignature(calendarChart);
  const topBadge = `${topCandidate.day.jianchu?.name || ""}日·${topCandidate.day.tianshen?.type || ""}${topCandidate.day.tianshen?.name || ""}`;
  const candidateSummary = scoredCandidates
    .slice(0, 3)
    .map((c) => `${c.ymd}（${c.day.jianchu?.name || ""}日·${c.day.tianshen?.type || ""}）`)
    .join("、");

  const facts: GroundedFact[] = [
    {
      key: "huangli",
      label: "老黄历日课",
      status: "computed",
      summary: `${startDate} 至 ${endDate}（${boundedDays}天）首选 ${topCandidate.ymd}（${topBadge}），候选：${candidateSummary || topCandidate.ymd}`,
      detail: snapshotText,
      sourceSignature: chartSig,
      anchor: resolveTechniqueAnchor("huangli"),
      techniqueKey: "huangli",
      kind: "calendar",
      menuId: "calendar",
    },
  ];

  if (selfBazi) {
    const reasons = (topCandidate.personScore?.reasons ?? []).map((r: { text: string }) => r.text).join("、");
    facts.push({
      key: "rizi",
      label: "日子馆八字合参",
      status: "computed",
      summary: `已结合命主年支「${selfBazi.yearZhi}（属${selfBazi.shengxiao}）」避开冲煞并重排吉日${reasons ? `：${reasons}` : ""}`,
      sourceSignature: chartSig,
      anchor: resolveTechniqueAnchor("rizi"),
      techniqueKey: "rizi",
      kind: "calendar",
      menuId: "calendar",
    });
  }

  let electionStatus: GroundedFact["status"] = "missing";
  let electionSummary = "天星择日需连接高精度星历服务进行月亮与宫位扫描，当前已先行提供黄历与八字择吉结果。";
  if (input.includeCelestialScan) {
    try {
      const skyScan = await runScan({
        base: {
          startDate,
          startTime: "00:00",
          endDate,
          endTime: "23:59",
          zone,
          lat,
          lon,
          gpsLat: lat,
          gpsLon: lon,
          hsys: 1,
          zodiacal: 0,
          precision: 60,
        },
        tree: { type: "all", conditions: [] },
        signal: input.signal,
      });
      if (Array.isArray(skyScan?.intervals)) {
        electionStatus = "computed";
        electionSummary = `天星择日已完成 ${startDate} 至 ${endDate} 扫描，命中 ${skyScan.intervals.length} 个天象窗口。`;
      }
    } catch {
      electionStatus = "missing";
    }
  }

  facts.push({
    key: "election",
    label: "天星择日",
    status: electionStatus,
    summary: electionSummary,
    sourceSignature: chartSig,
    anchor: resolveTechniqueAnchor("election"),
    techniqueKey: "election",
    kind: "zeri",
    menuId: "zeri",
  });

  return {
    chart: calendarChart,
    facts,
    zeriWindow: {
      startDate,
      endDate,
      days: boundedDays,
      candidateCount: scoredCandidates.length,
      topPickDate: topCandidate.ymd,
      topPickBadge: topBadge,
      eventLabel: evt.eventLabel,
    },
  };
}
