import { DOOR_META, SHORT_DOOR, SHORT_STAR } from "./qimenConstants";
import type { PalaceEvaluation } from "./qimenEvaluator";
import type { QimenTopicFocus } from "./qimenGuide";
import { asQimenPan, readPanGanZhi, type QimenPanInput } from "./qimenTypes";

export interface QimenGlobalAlert {
  key: string;
  label: string;
  tone: "warn" | "danger" | "info";
  detail: string;
}

const WU_BU_YU_SHI: Record<string, string> = {
  甲: "庚", 乙: "辛", 丙: "壬", 丁: "癸", 戊: "甲",
  己: "乙", 庚: "丙", 辛: "丁", 壬: "戊", 癸: "己",
};

const HOME_DOOR_BY_PALACE: Record<string, string> = {
  坎: "休", 坤: "死", 震: "伤", 巽: "杜", 乾: "开", 兌: "惊", 艮: "生", 離: "景",
};

const OPPOSITE_DOOR_BY_PALACE: Record<string, string> = {
  坎: "景", 坤: "生", 震: "惊", 巽: "开", 乾: "杜", 兌: "伤", 艮: "死", 離: "休",
};

const HOME_STAR_BY_PALACE: Record<string, string> = {
  坎: "蓬", 坤: "芮", 震: "冲", 巽: "辅", 乾: "心", 兌: "柱", 艮: "任", 離: "英",
};

const OPPOSITE_STAR_BY_PALACE: Record<string, string> = {
  坎: "英", 坤: "任", 震: "柱", 巽: "心", 乾: "辅", 兌: "冲", 艮: "芮", 離: "蓬",
};

/**
 * Detects classic global chart conditions: 伏吟, 反吟, and 五不遇时.
 */
export function detectQimenGlobalAlerts(pan: QimenPanInput, evaluations: PalaceEvaluation[]): QimenGlobalAlert[] {
  const alerts: QimenGlobalAlert[] = [];
  const outer = evaluations.filter((e) => e.pKey !== "中");
  if (outer.length === 8) {
    const doorFuyin = outer.every((e) => SHORT_DOOR[e.men] === HOME_DOOR_BY_PALACE[e.pKey]);
    const starFuyin = outer.every((e) => SHORT_STAR[e.xing] === HOME_STAR_BY_PALACE[e.pKey]);
    if (doorFuyin || starFuyin) {
      alerts.push({
        key: "fuyin",
        label: doorFuyin && starFuyin ? "全盘伏吟" : doorFuyin ? "八门伏吟" : "九星伏吟",
        tone: "warn",
        detail: "事多迟滞僵持，宜静守待时、不宜轻率躁进。",
      });
    }

    const doorFanyin = outer.every((e) => SHORT_DOOR[e.men] === OPPOSITE_DOOR_BY_PALACE[e.pKey]);
    const starFanyin = outer.every((e) => SHORT_STAR[e.xing] === OPPOSITE_STAR_BY_PALACE[e.pKey]);
    if (doorFanyin || starFanyin) {
      alerts.push({
        key: "fanyin",
        label: doorFanyin && starFanyin ? "全盘反吟" : doorFanyin ? "八门反吟" : "九星反吟",
        tone: "danger",
        detail: "局势反复多变、成败易翻盘，利短平快而不利长久固守。",
      });
    }
  }

  const gz = readPanGanZhi(asQimenPan(pan));
  const dayGan = String(gz?.day || "").slice(0, 1);
  const timeGan = String(gz?.time || "").slice(0, 1);
  if (dayGan && timeGan && WU_BU_YU_SHI[dayGan] === timeGan) {
    alerts.push({
      key: "wubuyu",
      label: "五不遇时",
      tone: "danger",
      detail: `时干「${timeGan}」阳克日干「${dayGan}」，百事多阻，须格外留意用神旺衰与化解时机。`,
    });
  }

  return alerts;
}

export interface QimenPlainVerdict {
  tone: "good" | "neutral" | "warn" | "bad";
  badge: string;
  headline: string;
  summary: string;
  highlights: string[];
  cautions: string[];
}

export function buildQimenPlainVerdict(params: {
  evaluations: PalaceEvaluation[];
  topicFocus: QimenTopicFocus;
  alerts: QimenGlobalAlert[];
  goodCount: number;
  xiongCount: number;
}): QimenPlainVerdict {
  const { evaluations, topicFocus, alerts, goodCount, xiongCount } = params;
  const selfEval = evaluations.find((e) => e.pKey === topicFocus.selfPalaceKey);
  const targetEval = evaluations.find((e) => e.pKey === topicFocus.targetPalaceKey);
  const focusEval = targetEval ?? selfEval ?? evaluations.find((e) => e.isZF);

  const highlights: string[] = [];
  const cautions: string[] = [];

  const luckyDoors = evaluations
    .filter((e) => e.pKey !== "中" && DOOR_META[e.men]?.type === "lucky" && !e.menPo && !e.isKong)
    .map((e) => `${e.pm.name}（${e.men}）`);
  if (luckyDoors.length > 0) {
    highlights.push(`全盘可用吉门：${luckyDoors.slice(0, 3).join("、")}`);
  }
  if (focusEval) {
    const doorMeta = DOOR_META[focusEval.men];
    if (doorMeta?.type === "lucky") {
      highlights.push(`焦点${focusEval.pm.name}临${focusEval.men}，${doorMeta.desc.replace(/^[^·]*·\s*/, "")}`);
    } else if (doorMeta?.type === "danger") {
      cautions.push(`焦点${focusEval.pm.name}临${focusEval.men}，${doorMeta.desc.replace(/^[^·]*·\s*/, "")}`);
    }
  }

  for (const alert of alerts) {
    cautions.push(`${alert.label}：${alert.detail}`);
  }

  const harmPalaces = evaluations.filter((e) => e.pKey !== "中" && (e.jiXing || e.ruMu || e.menPo));
  if (harmPalaces.length > 0) {
    cautions.push(
      `局中 ${harmPalaces.length} 宫见六害（${harmPalaces
        .slice(0, 3)
        .map((e) => `${e.pm.name}${[e.jiXing && "击刑", e.ruMu && "入墓", e.menPo && "门迫"].filter(Boolean).join("/")}`)
        .join("、")}）`,
    );
  }

  let tone: QimenPlainVerdict["tone"] = "neutral";
  let badge = "平中求稳";
  let headline = "局势平和，重在找准用神借力而行";

  if (topicFocus.relation) {
    tone = topicFocus.relation.tone;
    badge = topicFocus.relation.relationTag;
    headline = topicFocus.relation.headline;
  } else if (alerts.some((a) => a.tone === "danger")) {
    tone = "bad";
    badge = alerts[0].label;
    headline = `盘逢${alerts[0].label}，宜审时慎行`;
  } else if (goodCount > xiongCount + 1) {
    tone = "good";
    badge = "吉格偏旺";
    headline = `全盘吉格占优（吉 ${goodCount} · 凶 ${xiongCount}），可择吉方推进`;
  } else if (xiongCount > goodCount + 2) {
    tone = "warn";
    badge = "阻力偏多";
    headline = `全盘凶格与阻滞偏多（吉 ${goodCount} · 凶 ${xiongCount}），宜避凶就吉`;
  }

  const summary =
    topicFocus.relation?.detail ||
    (focusEval?.interaction
      ? `当前参考${focusEval.pm.name}（${focusEval.interaction.title}）：${focusEval.interaction.text}`
      : "点选上方问事主题，或在九宫格内轻点任意宫位即可直看详断与类象。");

  return { tone, badge, headline, summary, highlights, cautions };
}
