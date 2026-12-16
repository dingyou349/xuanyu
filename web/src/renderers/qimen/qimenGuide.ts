import { computeShuziYongShenGong } from "../../platform/qimen/DunJiaCalc";
import { computeCareer, computeRomance, computeWealth, computeYongShen } from "../../platform/qimen/DunJiaFaCalc";
import {
  NORMALIZE_PALACE,
  PALACES_LUOSHU,
  SHORT_DOOR,
  SHORT_STAR,
  type PalaceMeta,
} from "./qimenConstants";
import type { PalaceEvaluation } from "./qimenEvaluator";
import { asQimenPan, asRecord, readPanGanZhi, type QimenPanInput } from "./qimenTypes";

export {
  buildQimenPlainVerdict,
  detectQimenGlobalAlerts,
  type QimenGlobalAlert,
  type QimenPlainVerdict,
} from "./qimenVerdict";

export type QimenTopicId =
  | "all"
  | "general"
  | "wealth"
  | "career"
  | "romance"
  | "health"
  | "travel"
  | "exam"
  | "lost"
  | "number";

export interface QimenTopicMeta {
  id: QimenTopicId;
  label: string;
  shortLabel: string;
  hint: string;
  aiPromptFocus: string;
}

export const QIMEN_TOPICS: readonly QimenTopicMeta[] = [
  { id: "all", label: "全景总览", shortLabel: "全景", hint: "平等查看九宫全局格局与四锚点", aiPromptFocus: "整体格局走势与关键吉凶" },
  { id: "general", label: "问事（日时）", shortLabel: "问事", hint: "日干为我、时干为事，直判主客生克", aiPromptFocus: "日干与时干主客生克及成事概率" },
  { id: "wealth", label: "求财生意", shortLabel: "求财", hint: "日干为我，生门为利润、戊为本金", aiPromptFocus: "生门与戊仪财源走势、投入产出与风险" },
  { id: "career", label: "事业官运", shortLabel: "事业", hint: "日干为我，开门为工作、值符为贵人领导", aiPromptFocus: "开门与值符格局、升迁求职与职场机会" },
  { id: "romance", label: "婚恋情感", shortLabel: "婚恋", hint: "六合为媒缘，乙女庚男与日干互参", aiPromptFocus: "六合、乙庚关系与情感推进建议" },
  { id: "health", label: "健康疾厄", shortLabel: "疾病", hint: "天芮看病灶、天心看医药、日干看元气", aiPromptFocus: "天芮与天心落宫生克、就医方向与调养注意" },
  { id: "travel", label: "出行择方", shortLabel: "出行", hint: "驿马看动向、开门看通达、杜门防阻", aiPromptFocus: "出行方位吉凶、交通顺滞与择时建议" },
  { id: "exam", label: "考试文书", shortLabel: "考试", hint: "景门为考卷、天辅为文昌、丁奇为文书", aiPromptFocus: "景门天辅丁奇旺衰、发挥状态与备考策略" },
  { id: "lost", label: "寻人失物", shortLabel: "寻物", hint: "玄武看隐失、时干看失物方位与动静", aiPromptFocus: "失物/走失方位线索、能否找回与时间节点" },
  { id: "number", label: "数字报数", shortLabel: "报数", hint: "输入所报数字，各位求和除 9 定用神宫", aiPromptFocus: "所报数字对应宫位格局与即时应象" },
] as const;

export type PalaceRoleTone = "self" | "target" | "aux";

export interface PalaceRoleTag {
  label: string;
  tone: PalaceRoleTone;
}

export interface PalaceRelationSummary {
  tone: "good" | "neutral" | "warn" | "bad";
  headline: string;
  detail: string;
  selfPalaceName: string;
  targetPalaceName: string;
  relationTag: string;
}

export interface QimenTopicFocus {
  topic: QimenTopicId;
  active: boolean;
  selfPalaceKey: string | null;
  targetPalaceKey: string | null;
  auxPalaceKeys: string[];
  rolesByPalace: Record<string, PalaceRoleTag[]>;
  relation: PalaceRelationSummary | null;
  numberReport: { digits: string; sum: number; gong: number; gua: string; direction: string } | null;
}

const SHENG_MAP: Record<PalaceMeta["element"], PalaceMeta["element"]> = {
  木: "火",
  火: "土",
  土: "金",
  金: "水",
  水: "木",
};

const KE_MAP: Record<PalaceMeta["element"], PalaceMeta["element"]> = {
  木: "土",
  土: "水",
  水: "火",
  火: "金",
  金: "木",
};

/**
 * Evaluates WuXing relationship between self palace (我宫) and target palace (事宫/用神宫).
 */
export function analyzePalaceRelation(
  selfEval: PalaceEvaluation | undefined,
  targetEval: PalaceEvaluation | undefined,
  selfLabel = "我宫",
  targetLabel = "事宫",
): PalaceRelationSummary | null {
  if (!selfEval || !targetEval || selfEval.pKey === "中" || targetEval.pKey === "中") return null;

  const sElem = selfEval.pm.element;
  const tElem = targetEval.pm.element;
  const selfName = `${selfEval.pm.name}(${sElem})`;
  const targetName = `${targetEval.pm.name}(${tElem})`;

  const hazards: string[] = [];
  if (selfEval.isKong) hazards.push(`${selfLabel}空亡`);
  if (targetEval.isKong) hazards.push(`${targetLabel}空亡`);
  if (targetEval.jiXing) hazards.push(`${targetLabel}击刑`);
  if (targetEval.ruMu) hazards.push(`${targetLabel}入墓`);
  if (targetEval.menPo) hazards.push(`${targetLabel}门迫`);
  const hazardSuffix = hazards.length ? `；需留意：${hazards.join("、")}。` : "。";

  if (selfEval.pKey === targetEval.pKey) {
    return {
      tone: hazards.length ? "warn" : "good",
      relationTag: "同宫比合",
      headline: `${selfLabel}与${targetLabel}同落${selfName}`,
      detail: `人事合一、紧贴切身，成败与当下行动高度同步${hazardSuffix}`,
      selfPalaceName: selfEval.pm.name,
      targetPalaceName: targetEval.pm.name,
    };
  }

  if (sElem === tElem) {
    return {
      tone: hazards.length ? "warn" : "good",
      relationTag: "比和相助",
      headline: `${targetLabel}${targetName} 与 ${selfLabel}${selfName} 比和`,
      detail: `气机相投、节奏平稳，顺势推进阻力较小${hazardSuffix}`,
      selfPalaceName: selfEval.pm.name,
      targetPalaceName: targetEval.pm.name,
    };
  }

  if (SHENG_MAP[tElem] === sElem) {
    return {
      tone: hazards.length ? "warn" : "good",
      relationTag: "事宫生我",
      headline: `${targetLabel}${targetName} 生 ${selfLabel}${selfName}`,
      detail: `事情主动来就、易得外缘与贵人相助，属顺遂得利之象${hazardSuffix}`,
      selfPalaceName: selfEval.pm.name,
      targetPalaceName: targetEval.pm.name,
    };
  }

  if (SHENG_MAP[sElem] === tElem) {
    return {
      tone: "neutral",
      relationTag: "我生事宫",
      headline: `${selfLabel}${selfName} 生 ${targetLabel}${targetName}`,
      detail: `需我方主动投入时间、心力或资金去促成，先付出后见效${hazardSuffix}`,
      selfPalaceName: selfEval.pm.name,
      targetPalaceName: targetEval.pm.name,
    };
  }

  if (KE_MAP[sElem] === tElem) {
    return {
      tone: hazards.length ? "warn" : "good",
      relationTag: "我克事宫",
      headline: `${selfLabel}${selfName} 克 ${targetLabel}${targetName}`,
      detail: `我方占主导权，虽需费力攻克但有望掌控或得财${hazardSuffix}`,
      selfPalaceName: selfEval.pm.name,
      targetPalaceName: targetEval.pm.name,
    };
  }

  return {
    tone: "bad",
    relationTag: "事宫克我",
    headline: `${targetLabel}${targetName} 克 ${selfLabel}${selfName}`,
    detail: `事情或环境带来掣肘与压力，宜先化解阻碍、审时缓行${hazardSuffix}`,
    selfPalaceName: selfEval.pm.name,
    targetPalaceName: targetEval.pm.name,
  };
}

function palaceKeyFromNum(num: number | undefined): string | null {
  if (!num || num === 5) return null;
  const found = PALACES_LUOSHU.find((p) => p.number === num);
  return found ? found.key : null;
}

function palaceKeyFromName(name: string | undefined): string | null {
  if (!name) return null;
  const clean = name.replace(/宫$/, "").trim();
  const normalized = NORMALIZE_PALACE[clean] || NORMALIZE_PALACE[name.trim()];
  return normalized && normalized !== "中" ? normalized : null;
}

function findByDoor(evaluations: PalaceEvaluation[], shortDoor: string): string | null {
  const hit = evaluations.find((e) => e.pKey !== "中" && (SHORT_DOOR[e.men] === shortDoor || e.men.includes(shortDoor)));
  return hit ? hit.pKey : null;
}

function findByStar(evaluations: PalaceEvaluation[], shortStar: string): string | null {
  const hit = evaluations.find((e) => e.pKey !== "中" && (SHORT_STAR[e.xing] === shortStar || e.xing.includes(shortStar)));
  return hit ? hit.pKey : null;
}

function findByGod(evaluations: PalaceEvaluation[], godName: string): string | null {
  const hit = evaluations.find((e) => e.pKey !== "中" && e.shen.includes(godName));
  return hit ? hit.pKey : null;
}

function findByStem(evaluations: PalaceEvaluation[], stem: string): string | null {
  const hit = evaluations.find((e) => e.pKey !== "中" && (e.tian === stem || e.cell?.jiTianGan === stem));
  return hit ? hit.pKey : null;
}

function pushRole(map: Record<string, PalaceRoleTag[]>, key: string | null, label: string, tone: PalaceRoleTone) {
  if (!key || key === "中") return;
  const list = map[key] ?? (map[key] = []);
  if (!list.some((item) => item.label === label)) {
    list.push({ label, tone });
  }
}

export function resolveQimenTopicFocus(params: {
  topic: QimenTopicId;
  pan: QimenPanInput;
  evaluations: PalaceEvaluation[];
  chartCategory?: unknown;
  reportDigits?: string;
}): QimenTopicFocus {
  const { topic, pan, evaluations, chartCategory, reportDigits = "" } = params;
  const rolesByPalace: Record<string, PalaceRoleTag[]> = {};
  const panData = asQimenPan(pan);
  const panRecord = panData ? asRecord(panData) : null;
  const gz = readPanGanZhi(panData);

  const hasValidPan = Boolean(
    panData &&
      panRecord &&
      !panData.isJinhan &&
      Array.isArray(panData.cells) &&
      panData.cells.length === 9 &&
      gz?.day &&
      gz?.time,
  );
  const yong = hasValidPan && panRecord ? computeYongShen(panRecord, { faceToFace: true, chartCategory }) : null;

  const dayKey =
    palaceKeyFromNum(yong?.dayGan?.palaceNum) ??
    palaceKeyFromName(yong?.dayGan?.palaceName) ??
    evaluations.find((e) => e.isDayGan)?.pKey ??
    null;
  const timeKey =
    palaceKeyFromNum(yong?.timeGan?.palaceNum) ??
    palaceKeyFromName(yong?.timeGan?.palaceName) ??
    evaluations.find((e) => e.isTimeGan)?.pKey ??
    null;

  if (topic === "all") {
    pushRole(rolesByPalace, dayKey, "日", "self");
    pushRole(rolesByPalace, timeKey, "时", "target");
    return {
      topic,
      active: false,
      selfPalaceKey: dayKey,
      targetPalaceKey: timeKey,
      auxPalaceKeys: [],
      rolesByPalace,
      relation: null,
      numberReport: null,
    };
  }

  let selfKey: string | null = dayKey;
  let targetKey: string | null = timeKey;
  let selfLabel = "日干·我宫";
  let targetLabel = "时干·事宫";
  const auxKeys: string[] = [];

  if (topic === "general") {
    pushRole(rolesByPalace, selfKey, "日·我", "self");
    pushRole(rolesByPalace, targetKey, "时·事", "target");
    const zfKey = evaluations.find((e) => e.isZF)?.pKey ?? null;
    const zsKey = evaluations.find((e) => e.isZS)?.pKey ?? null;
    if (zfKey) auxKeys.push(zfKey);
    if (zsKey) auxKeys.push(zsKey);
  } else if (topic === "wealth") {
    const wealth = hasValidPan && panRecord ? computeWealth(panRecord) : null;
    const shengKey = findByDoor(evaluations, "生");
    const wuKey = findByStem(evaluations, "戊");
    targetKey = shengKey ?? palaceKeyFromNum(wealth?.items?.[0]?.palaceNum) ?? timeKey;
    targetLabel = shengKey ? "生门·利润" : "财利宫";
    pushRole(rolesByPalace, selfKey, "日·我", "self");
    pushRole(rolesByPalace, targetKey, "生门·利", "target");
    if (wuKey) {
      pushRole(rolesByPalace, wuKey, "戊·本金", "aux");
      auxKeys.push(wuKey);
    }
  } else if (topic === "career") {
    const career = hasValidPan && panRecord ? computeCareer(panRecord) : null;
    const kaiKey = findByDoor(evaluations, "开");
    const zfKey = evaluations.find((e) => e.isZF)?.pKey ?? null;
    targetKey = kaiKey ?? palaceKeyFromNum(career?.items?.[0]?.palaceNum) ?? timeKey;
    targetLabel = kaiKey ? "开门·事业" : "事业宫";
    pushRole(rolesByPalace, selfKey, "日·我", "self");
    pushRole(rolesByPalace, targetKey, "开门·职", "target");
    if (zfKey) {
      pushRole(rolesByPalace, zfKey, "值符·贵", "aux");
      auxKeys.push(zfKey);
    }
  } else if (topic === "romance") {
    const romance = hasValidPan && panRecord ? computeRomance(panRecord) : null;
    const liuheKey = findByGod(evaluations, "六合");
    const yiKey = findByStem(evaluations, "乙");
    const gengKey = findByStem(evaluations, "庚");
    targetKey = liuheKey ?? palaceKeyFromNum(romance?.zhengYuan?.[0]?.palaceNum) ?? timeKey;
    targetLabel = liuheKey ? "六合·情缘" : "姻缘宫";
    pushRole(rolesByPalace, selfKey, "日·我", "self");
    pushRole(rolesByPalace, targetKey, "六合·缘", "target");
    if (yiKey) {
      pushRole(rolesByPalace, yiKey, "乙·女", "aux");
      auxKeys.push(yiKey);
    }
    if (gengKey) {
      pushRole(rolesByPalace, gengKey, "庚·男", "aux");
      auxKeys.push(gengKey);
    }
  } else if (topic === "health") {
    const ruiKey = findByStar(evaluations, "芮");
    const xinKey = findByStar(evaluations, "心");
    targetKey = ruiKey ?? timeKey;
    targetLabel = ruiKey ? "天芮·病灶" : "病灶宫";
    pushRole(rolesByPalace, selfKey, "日·元气", "self");
    pushRole(rolesByPalace, targetKey, "天芮·病", "target");
    if (xinKey) {
      pushRole(rolesByPalace, xinKey, "天心·医", "aux");
      auxKeys.push(xinKey);
    }
  } else if (topic === "travel") {
    const maKey = evaluations.find((e) => e.isMa && e.pKey !== "中")?.pKey ?? null;
    const kaiKey = findByDoor(evaluations, "开");
    const duKey = findByDoor(evaluations, "杜");
    targetKey = maKey ?? kaiKey ?? timeKey;
    targetLabel = maKey ? "驿马·行向" : "出行宫";
    pushRole(rolesByPalace, selfKey, "日·我", "self");
    pushRole(rolesByPalace, targetKey, maKey ? "驿马·行" : "开门·通", "target");
    if (kaiKey && kaiKey !== targetKey) {
      pushRole(rolesByPalace, kaiKey, "开门·通", "aux");
      auxKeys.push(kaiKey);
    }
    if (duKey) {
      pushRole(rolesByPalace, duKey, "杜门·阻", "aux");
      auxKeys.push(duKey);
    }
  } else if (topic === "exam") {
    const jingKey = findByDoor(evaluations, "景");
    const fuKey = findByStar(evaluations, "辅");
    const dingKey = findByStem(evaluations, "丁");
    targetKey = jingKey ?? fuKey ?? timeKey;
    targetLabel = jingKey ? "景门·考卷" : "文昌宫";
    pushRole(rolesByPalace, selfKey, "日·考生", "self");
    pushRole(rolesByPalace, targetKey, "景门·卷", "target");
    if (fuKey) {
      pushRole(rolesByPalace, fuKey, "天辅·文", "aux");
      auxKeys.push(fuKey);
    }
    if (dingKey) {
      pushRole(rolesByPalace, dingKey, "丁·文书", "aux");
      auxKeys.push(dingKey);
    }
  } else if (topic === "lost") {
    const xuanKey = findByGod(evaluations, "玄武");
    const duKey = findByDoor(evaluations, "杜");
    targetKey = timeKey ?? xuanKey;
    targetLabel = "时干·失物";
    pushRole(rolesByPalace, selfKey, "日·失主", "self");
    pushRole(rolesByPalace, targetKey, "时·失物", "target");
    if (xuanKey) {
      pushRole(rolesByPalace, xuanKey, "玄武·隐", "aux");
      auxKeys.push(xuanKey);
    }
    if (duKey) {
      pushRole(rolesByPalace, duKey, "杜门·藏", "aux");
      auxKeys.push(duKey);
    }
  } else if (topic === "number") {
    const numRep = computeShuziYongShenGong(reportDigits);
    const numKey = numRep ? palaceKeyFromNum(numRep.gong) : null;
    targetKey = numKey;
    targetLabel = numRep ? `报数·${numRep.gua}${numRep.gong}宫` : "报数宫";
    pushRole(rolesByPalace, selfKey, "日·我", "self");
    pushRole(rolesByPalace, targetKey, "报数用神", "target");
    const selfEval = evaluations.find((e) => e.pKey === selfKey);
    const targetEval = evaluations.find((e) => e.pKey === targetKey);
    return {
      topic,
      active: Boolean(numKey),
      selfPalaceKey: selfKey,
      targetPalaceKey: targetKey,
      auxPalaceKeys: [],
      rolesByPalace,
      relation: analyzePalaceRelation(selfEval, targetEval, selfLabel, targetLabel),
      numberReport: numRep,
    };
  }

  const selfEval = evaluations.find((e) => e.pKey === selfKey);
  const targetEval = evaluations.find((e) => e.pKey === targetKey);
  return {
    topic,
    active: true,
    selfPalaceKey: selfKey,
    targetPalaceKey: targetKey,
    auxPalaceKeys: Array.from(new Set(auxKeys.filter((k) => k !== selfKey && k !== targetKey))),
    rolesByPalace,
    relation: analyzePalaceRelation(selfEval, targetEval, selfLabel, targetLabel),
    numberReport: null,
  };
}
