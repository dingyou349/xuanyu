import {
  BRANCH_WUXING,
  MEN_WUXING,
  NORMALIZE_PALACE,
  PALACES_LUOSHU,
  SHORT_DOOR,
  SHORT_STAR,
  STAR_WUXING,
  STEM_INTERACTIONS,
  WANGSHUAI_BY_MONTH,
  type PalaceMeta,
} from "./qimenConstants";
import { literal } from "../../utils/resultValue";
import type { QimenCellOverlayData } from "../../platform/qimen/qimenOverlays";

const ZHI_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] as const;
const CHANGSHENG_STAGES = [
  "长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养",
] as const;

/**
 * 传统十干十二长生起位（阳顺阴逆、火土同宫）。
 * 阳干顺行：甲亥、丙寅、戊寅、庚巳、壬申；
 * 阴干逆行：乙午、丁酉、己酉、辛子、癸卯。
 */
const STEM_CHANGSHENG_START: Record<string, { startIdx: number; dir: 1 | -1 }> = {
  甲: { startIdx: 11, dir: 1 },
  乙: { startIdx: 6, dir: -1 },
  丙: { startIdx: 2, dir: 1 },
  丁: { startIdx: 9, dir: -1 },
  戊: { startIdx: 2, dir: 1 },
  己: { startIdx: 9, dir: -1 },
  庚: { startIdx: 5, dir: 1 },
  辛: { startIdx: 0, dir: -1 },
  壬: { startIdx: 8, dir: 1 },
  癸: { startIdx: 3, dir: -1 },
};

export function computeStemPalaceChangSheng(stem: string, branches: readonly string[]): string {
  const clean = stem.trim().slice(0, 1);
  const spec = STEM_CHANGSHENG_START[clean];
  if (!spec || !branches.length) return "";
  const stages: string[] = [];
  for (const branch of branches) {
    const zhiIdx = ZHI_ORDER.indexOf(branch as (typeof ZHI_ORDER)[number]);
    if (zhiIdx < 0) continue;
    const offset = ((zhiIdx - spec.startIdx) * spec.dir % 12 + 12) % 12;
    const stage = CHANGSHENG_STAGES[offset];
    if (stage && !stages.includes(stage)) stages.push(stage);
  }
  return stages.join("·");
}

function readBackendChangSheng(
  map: Record<string, unknown> | undefined,
  pKey: string,
  stem: string,
): string {
  if (!map) return "";
  const raw =
    map[pKey] ??
    (pKey === "離" ? map["离"] : undefined) ??
    (pKey === "兌" ? map["兑"] : undefined);
  if (typeof raw === "string") return raw.trim();
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const stemChar = stem.trim().slice(0, 1);
    if (stemChar && typeof obj[stemChar] === "string") return String(obj[stemChar]).trim();
    const first = Object.values(obj).find((v) => typeof v === "string" && v.trim());
    if (typeof first === "string") return first.trim();
  }
  return "";
}

export interface PalaceEvaluation {
  pm: PalaceMeta;
  pKey: string;
  tian: string;
  di: string;
  men: string;
  xing: string;
  shen: string;
  isZF: boolean;
  isZS: boolean;
  isKong: boolean;
  isMa: boolean;
  jiXing: boolean;
  ruMu: boolean;
  menPo: boolean;
  /** 天盘十二长生状态（优先读后端实算，缺失时按十干落宫地支实算） */
  tianChangSheng?: string;
  /** 地盘十二长生状态 */
  diChangSheng?: string;
  /** 月令星旺衰（旺/相/休/囚/死） */
  starWangShuai?: string;
  /** 月令门旺衰（旺/相/休/囚/死） */
  doorWangShuai?: string;
  /** 日干落天盘本宫 */
  isDayGan?: boolean;
  /** 时干落天盘本宫 */
  isTimeGan?: boolean;
  interaction: { title: string; auspicious: boolean; text: string } | null;
  cell?: QimenBoardCell;
}

export interface QimenBoardCell extends QimenCellOverlayData {
  palaceNum?: number;
  palaceName: string;
  tianGan?: string;
  diGan?: string;
  anGan?: string;
  anZhi?: string;
  isFeipan?: boolean;
  isZhiFu?: boolean;
  isZhiShi?: boolean;
  hasJiXing?: boolean;
  hasRuMu?: boolean;
  hasMenPo?: boolean;
  hasKongWang?: boolean;
  isYiMa?: boolean;
}

export interface GlobalPattern {
  name: string;
  type: "auspicious" | "inauspicious";
  palace: string;
  desc: string;
}

export interface EvaluatePalacesParams {
  tianMap: Record<string, unknown>;
  diMap: Record<string, unknown>;
  menMap: Record<string, unknown>;
  xingMap: Record<string, unknown>;
  shenMap: Record<string, unknown>;
  zhiFuPalace: string;
  zhiShiPalace: string;
  xunKong: Record<string, unknown>;
  maXing: Record<string, unknown>;
  cells?: unknown;
  tianChangSheng?: Record<string, unknown>;
  diChangSheng?: Record<string, unknown>;
  monthBranch?: string;
  dayGan?: string;
  timeGan?: string;
}

export function evaluatePalaces(params: EvaluatePalacesParams): PalaceEvaluation[] {
  const {
    tianMap,
    diMap,
    menMap,
    xingMap,
    shenMap,
    zhiFuPalace,
    zhiShiPalace,
    xunKong,
    maXing,
    cells,
    tianChangSheng,
    diChangSheng,
    monthBranch,
    dayGan,
    timeGan,
  } = params;
  const sourceCells = Array.isArray(cells) ? (cells as QimenBoardCell[]) : [];
  const monthElem = monthBranch ? BRANCH_WUXING[monthBranch] : "";
  const wangShuaiMap = monthElem ? (WANGSHUAI_BY_MONTH[monthElem] || {}) : {};
  const cleanDayGan = dayGan ? dayGan.trim().slice(0, 1) : "";
  const cleanTimeGan = timeGan ? timeGan.trim().slice(0, 1) : "";

  return PALACES_LUOSHU.map((pm) => {
    const pKey = pm.key;
    const cell = sourceCells.find((entry) => entry && NORMALIZE_PALACE[entry.palaceName] === pKey);
    const tian = literal(tianMap[pKey]);
    const di = literal(diMap[pKey]);
    const men = literal(menMap[pKey]);
    const xing = literal(xingMap[pKey]);
    const shen = literal(shenMap[pKey]);

    const isZF = NORMALIZE_PALACE[zhiFuPalace] === pKey || pKey === zhiFuPalace;
    const isZS = NORMALIZE_PALACE[zhiShiPalace] === pKey || pKey === zhiShiPalace;
    const isKong = Object.values(xunKong).some((v) => {
      const s = String(v);
      return s.includes(pKey) || (pm.branches && pm.branches.some((b) => s.includes(b)));
    });
    const isMa = Object.values(maXing).some((v) => {
      const s = String(v);
      return s.includes(pKey) || (pm.branches && pm.branches.some((b) => s.includes(b)));
    });

    // 击刑检测
    let jiXing = false;
    if (pKey === "震" && tian.includes("戊")) jiXing = true;
    if (pKey === "坤" && tian.includes("己")) jiXing = true;
    if (pKey === "艮" && tian.includes("庚")) jiXing = true;
    if (pKey === "離" && tian.includes("辛")) jiXing = true;
    if (pKey === "巽" && (tian.includes("壬") || tian.includes("癸"))) jiXing = true;

    // 入墓检测
    let ruMu = false;
    if (pKey === "坤" && (tian.includes("乙") || tian.includes("癸"))) ruMu = true;
    if (pKey === "乾" && (tian.includes("丙") || tian.includes("戊"))) ruMu = true;
    if (pKey === "艮" && (tian.includes("丁") || tian.includes("己") || tian.includes("庚"))) ruMu = true;
    if (pKey === "巽" && (tian.includes("辛") || tian.includes("壬"))) ruMu = true;

    // 门迫检测 (门克宫)
    let menPo = false;
    if ((men.includes("伤") || men.includes("杜")) && (pKey === "艮" || pKey === "坤")) menPo = true;
    if ((men.includes("生") || men.includes("死")) && pKey === "坎") menPo = true;
    if ((men.includes("惊") || men.includes("开")) && (pKey === "震" || pKey === "巽")) menPo = true;
    if (men.includes("休") && pKey === "離") menPo = true;
    if (men.includes("景") && (pKey === "乾" || pKey === "兌")) menPo = true;

    // 十干克应
    const pair = `${tian}${di}`;
    const interaction =
      STEM_INTERACTIONS[pair] ||
      (tian && di
        ? {
            title: `${tian}+${di}`,
            auspicious: true,
            text: `天盘${tian}仪加地盘${di}仪落${pm.name}。`,
          }
        : null);

    const tianCs =
      readBackendChangSheng(tianChangSheng, pKey, tian) ||
      (pm.branches.length > 0 && tian ? computeStemPalaceChangSheng(tian, pm.branches) : "");
    const diCs =
      readBackendChangSheng(diChangSheng, pKey, di) ||
      (pm.branches.length > 0 && di ? computeStemPalaceChangSheng(di, pm.branches) : "");

    const starShort = SHORT_STAR[xing] || xing.replace(/^天/, "");
    const doorShort = SHORT_DOOR[men] || men.replace(/门$/, "");
    const starElem = STAR_WUXING[starShort] || "";
    const doorElem = MEN_WUXING[doorShort] || "";

    const isDayGan = Boolean(
      cleanDayGan &&
        pKey !== "中" &&
        (tian === cleanDayGan || cell?.jiTianGan === cleanDayGan),
    );
    const isTimeGan = Boolean(
      cleanTimeGan &&
        pKey !== "中" &&
        (tian === cleanTimeGan || cell?.jiTianGan === cleanTimeGan),
    );

    return {
      pm,
      pKey,
      tian,
      di,
      men,
      xing,
      shen,
      isZF: cell?.isZhiFu ?? isZF,
      isZS: cell?.isZhiShi ?? isZS,
      isKong: cell?.hasKongWang ?? isKong,
      isMa: cell?.isYiMa ?? isMa,
      jiXing: cell?.hasJiXing ?? jiXing,
      ruMu: cell?.hasRuMu ?? ruMu,
      menPo: cell?.hasMenPo ?? menPo,
      tianChangSheng: tianCs,
      diChangSheng: diCs,
      starWangShuai: starElem ? wangShuaiMap[starElem] || "" : "",
      doorWangShuai: doorElem ? wangShuaiMap[doorElem] || "" : "",
      isDayGan,
      isTimeGan,
      interaction,
      cell,
    };
  });
}

export function evaluateGlobalPatterns(palaceEvaluations: PalaceEvaluation[]): GlobalPattern[] {
  const list: GlobalPattern[] = [];
  palaceEvaluations.forEach((item) => {
    const { pKey, tian, di, men, jiXing, ruMu, menPo } = item;
    if (tian === "戊" && di === "丙") {
      list.push({ name: "青龙返首", type: "auspicious", palace: pKey, desc: "戊加丙：大吉大利，求财百倍，谒贵大顺" });
    }
    if (tian === "丙" && di === "戊") {
      list.push({ name: "飞鸟跌穴", type: "auspicious", palace: pKey, desc: "丙加戊：百事皆吉，事半功倍，不劳而获" });
    }
    if (tian === "乙" && di === "辛") {
      list.push({ name: "青龙逃走", type: "inauspicious", palace: pKey, desc: "乙加辛：家财破耗，尊长受累，远行发祸" });
    }
    if (tian === "辛" && di === "乙") {
      list.push({ name: "白虎猖狂", type: "inauspicious", palace: pKey, desc: "辛加乙：凶煞临门，刑伤破败，诸事大忌" });
    }
    if (tian === "丁" && di === "癸") {
      list.push({ name: "朱雀投江", type: "inauspicious", palace: pKey, desc: "丁加癸：文书口舌，词讼反复，百事不利" });
    }
    if (tian === "癸" && di === "丁") {
      list.push({ name: "螣蛇夭矫", type: "inauspicious", palace: pKey, desc: "癸加丁：惊恐虚诈，官讼临门，火烛怪异" });
    }
    if (tian === "丙" && di === "庚") {
      list.push({ name: "荧入白", type: "inauspicious", palace: pKey, desc: "丙加庚：门户破败，内乱盗贼，凡谋受挫" });
    }
    if (tian === "庚" && di === "丙") {
      list.push({ name: "白入荧", type: "inauspicious", palace: pKey, desc: "庚加丙：占贼必来，为客大吉，为主大凶" });
    }
    if (jiXing) {
      list.push({ name: "六仪击刑", type: "inauspicious", palace: pKey, desc: `${tian}仪落${pKey}宫击刑，身心受制，谋事多刑罚伤损` });
    }
    if (ruMu) {
      list.push({ name: "奇仪入墓", type: "inauspicious", palace: pKey, desc: `${tian}仪在${pKey}宫入墓，能量晦暗，吉事不显凶事潜藏` });
    }
    if (menPo) {
      list.push({ name: "门迫宫衰", type: "inauspicious", palace: pKey, desc: `${men}迫${pKey}宫，门克宫位，吉门减吉，凶门更凶` });
    }
  });
  return list;
}
