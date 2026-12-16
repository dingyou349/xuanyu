import type { QizhengPatternResult } from "../../platform/qizheng/qizhengMoiraRules";
import { guolaoAscModeLines } from "./qizhengFullChart";
import type { buildGuolaoMoiraInfoFacts } from "./qizhengMoiraTables";
import type { QizhengChartData, QizhengParams, QizhengRecord } from "./qizhengTypes";

export interface GuolaoAiSnapshotInput {
  facts: ReturnType<typeof buildGuolaoMoiraInfoFacts>;
  natalChart: QizhengChartData | QizhengRecord | null | undefined;
  params: QizhengParams | QizhengRecord | null | undefined;
  fullSource: boolean;
  natalPlanets: Array<{
    def: { label: string; fullName: string };
    lon: number | null;
    displayDegree: number | null;
    coordinate?: string | null;
    zhi: string | null;
    mansion: string | null;
    dignity: string;
    motion: string;
  }>;
  huayao: {
    stem: string;
    star: string;
    fullName: string;
    zhi: string | null;
  };
  shenshaNames: string[];
  patternResult: QizhengPatternResult;
  patternHits: Array<{ name: string; level: string }>;
  coordinateNotice: string;
  aspectsList: Array<{ from: string; aspect: string; to: string; state: string; orb: string }>;
}

/**
 * 构建七政四余（果老星宗）盘面实算 AI 快照正文（供简明解读与专业研盘共源）。
 */
export function buildGuolaoAiSnapshotText({
  facts,
  natalChart,
  params,
  fullSource,
  natalPlanets,
  huayao,
  shenshaNames,
  patternResult,
  patternHits,
  coordinateNotice,
  aspectsList,
}: GuolaoAiSnapshotInput): string {
  const txt = (v: unknown): string => (v === null || v === undefined || v === "" ? "暂无数据" : `${v}`);
  const timeText = params?.date ? `${params.date} ${params.time || ""}`.trim() : "";
  const lifeText = facts.life ? `${facts.life.signName} ${facts.life.degreeText}`.trim() : "";
  const lines = [
    `本命时间：${timeText || "暂无数据"}；四柱：${facts.pillars.length ? facts.pillars.join(" ") : "暂无数据"}`,
    ...(fullSource ? guolaoAscModeLines(natalChart, params) : []),
    `命度：${lifeText || "暂无数据"}${fullSource && facts.life?.longitude != null ? `（盘面坐标 ${Number(facts.life.longitude).toFixed(2)}°）` : ""}；命主：${txt(fullSource ? facts.masters.lifeMasterStar : natalChart?.lifeMaster)}`,
    "星曜（盘面坐标 / 落宫 / 宿度 / 庙旺 / 行度）：",
    ...natalPlanets.map(
      (p) =>
        `· ${p.def.fullName}（${p.def.label}）：${p.coordinate || "坐标"} ${p.displayDegree === null ? "暂无数据" : `${p.displayDegree.toFixed(2)}°`}；落宫 ${p.zhi ? `${p.zhi}宫` : "暂无数据"}；宿度 ${p.mansion || "暂无数据"}；庙旺 ${p.dignity || "暂无数据"}；行度 ${p.motion || "暂无数据"}`,
    ),
    `生年干化曜：${
      huayao.stem
        ? `${huayao.stem}干 → ${huayao.fullName || huayao.star || "暂无数据"}${huayao.zhi ? `（落 ${huayao.zhi}宫）` : ""}`
        : "暂无数据（缺少出生年份）"
    }`,
    `神煞：${shenshaNames.length ? shenshaNames.join("、") : "暂无数据"}`,
    `格局（Moira 政余规则实算）：${
      patternResult.available
        ? patternHits.length
          ? patternHits.map((h) => `${h.name}（${h.level === "good" ? "喜" : "忌"}）`).join("、")
          : "本盘未命中已接入的喜格/忌格"
        : patternResult.unavailableReason
    }`,
    ...(coordinateNotice ? [coordinateNotice] : []),
    ...(aspectsList.length
      ? aspectsList.map((row) => `· 相位：${row.from} ${row.aspect} ${row.to}（${row.state}，误差 ${row.orb}）`)
      : ["相位：无可显示的相位"]),
  ];
  return lines.join(String.fromCharCode(10));
}
