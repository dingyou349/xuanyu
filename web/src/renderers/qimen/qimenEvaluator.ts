import { PalaceMeta, PALACES_LUOSHU, STEM_INTERACTIONS, NORMALIZE_PALACE } from "./qimenConstants";
import { literal } from "../../utils/resultValue";
import type { QimenCellOverlayData } from "../../platform/qimen/qimenOverlays";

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
  interaction: { title: string; auspicious: boolean; text: string } | null;
  cell?: QimenBoardCell;
}

interface QimenBoardCell extends QimenCellOverlayData {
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
  } = params;
  const sourceCells = Array.isArray(cells) ? cells as QimenBoardCell[] : [];

  return PALACES_LUOSHU.map((pm) => {
    const pKey = pm.key;
    const cell = sourceCells.find(entry => entry && NORMALIZE_PALACE[entry.palaceName] === pKey);
    const tian = literal(tianMap[pKey]);
    const di = literal(diMap[pKey]);
    const men = literal(menMap[pKey]);
    const xing = literal(xingMap[pKey]);
    const shen = literal(shenMap[pKey]);

    const isZF = pKey === zhiFuPalace;
    const isZS = pKey === zhiShiPalace;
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
    if (pKey === "震" && tian.includes("戊")) jiXing = true; // 子刑卯
    if (pKey === "坤" && tian.includes("己")) jiXing = true; // 戌刑未
    if (pKey === "艮" && tian.includes("庚")) jiXing = true; // 申刑寅
    if (pKey === "離" && tian.includes("辛")) jiXing = true; // 午午自刑
    if (pKey === "巽" && (tian.includes("壬") || tian.includes("癸"))) jiXing = true; // 辰辰自刑 / 寅刑巳

    // 入墓检测
    let ruMu = false;
    if (pKey === "坤" && (tian.includes("乙") || tian.includes("癸"))) ruMu = true;
    if (pKey === "乾" && (tian.includes("丙") || tian.includes("戊"))) ruMu = true;
    if (pKey === "艮" && (tian.includes("丁") || tian.includes("己") || tian.includes("庚"))) ruMu = true;
    if (pKey === "巽" && (tian.includes("辛") || tian.includes("壬"))) ruMu = true;

    // 门迫检测 (门克宫)
    let menPo = false;
    if ((men.includes("伤") || men.includes("杜")) && (pKey === "艮" || pKey === "坤")) menPo = true; // 木克土
    if ((men.includes("生") || men.includes("死")) && pKey === "坎") menPo = true; // 土克水
    if ((men.includes("惊") || men.includes("开")) && (pKey === "震" || pKey === "巽")) menPo = true; // 金克木
    if (men.includes("休") && pKey === "離") menPo = true; // 水克火
    if (men.includes("景") && (pKey === "乾" || pKey === "兌")) menPo = true; // 火克金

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
