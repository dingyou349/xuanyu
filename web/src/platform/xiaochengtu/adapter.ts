/**
 * 小成图 · 适配层（移动端）。
 *
 * 内核为原版星阙 Windows `astrostudyui/src/components/xiaochengtu/core/*.js` 的**逐字节副本**
 * （仅 import 路径归一化；文件头注明原版路径与 sha256），由
 * `scripts/generate-xiaochengtu-original-source-oracle.cjs` 直接执行未改动的原版内核冻结金标：
 * `web/tests/fixtures/xiaochengtu-original-source-oracle.json`（1752 例，含六起卦法 × 多组输入
 * + 每盘八用宫的推演全链）。
 *
 * 本层只做三件事：① 按原版 `XiaoChengTuMain.doQiGua` 的口径派发起卦；② 把原版右栏/中栏
 * 所需的判读结果整理成一个视图模型；③ 把常量层按类型重导出。**不含任何自造算法**；
 * 原版无据可得之处一律返回 null，由 UI 显式「未取数」。
 */
import * as Qi from "./xiaochengtuQiGua.js";
import { randomBit, randomInt } from "../castRandom";
import * as Pan from "./xiaochengtuPan.js";
import * as Const from "./xiaochengtuConst.js";

// ── 常量（原样透出常量层真值） ──────────────────────────
export const DI_PAN: Record<number, string> = Const.DI_PAN;
export const GUA_GONG: Record<string, number> = Const.GUA_GONG;
export const PANG_GONG: Record<number, number> = Const.PANG_GONG;
/** 落宫映射单一真值源（宫号 → 本卦/之卦的上下卦与互卦槽）。 */
export const BU_JU_SLOTS: Record<number, string> = Const.BU_JU_SLOTS;
export const GONG_ZHU: Record<number, string> = Const.GONG_ZHU;
export const GONG_INFO: Record<number, { gua: string; fangwei: string; yue: string; zhu: string }> = Const.GONG_INFO;
export const BU_JU_TEXT: string = Const.BU_JU_TEXT;
export const ZHONG_GONG_NOTE: string = Const.ZHONG_GONG_NOTE;
export const PANG_TUI_TEXT: string = Const.PANG_TUI_TEXT;
export const PANG_TUI_ZONG_TEXT: string = Const.PANG_TUI_ZONG_TEXT;
export const ZHENG_TUI_TEXT: string = Const.ZHENG_TUI_TEXT;
export const TUI_XUN_TEXT: string = Const.TUI_XUN_TEXT;
export const SI_XIANG_DEF_TEXT: string = Const.SI_XIANG_DEF_TEXT;
export const SI_XIANG_MATRIX_TEXT: string = Const.SI_XIANG_MATRIX_TEXT;
export const SI_XIANG_BASE: Record<string, string> = Const.SI_XIANG_BASE;
export const QING_WEI_TEXT: string = Const.QING_WEI_TEXT;
export const HUI_LIN_TEXT: string = Const.HUI_LIN_TEXT;
export const QU_BI_TEXT: string = Const.QU_BI_TEXT;
export const PI_KOUJING_LABEL: Record<string, string> = Const.PI_KOUJING_LABEL;
export const SHENG_JIANG_TEXT: string = Const.SHENG_JIANG_TEXT;
export const ZHU_YAO_TEXT: string = Const.ZHU_YAO_TEXT;
export const WU_DONG_YAO_TEXT: string = Const.WU_DONG_YAO_TEXT;
export const QI_GUA_TIANDI_TEXT: string = Const.QI_GUA_TIANDI_TEXT;
export const TIAN_DI_SHU_GAN: string[] = Const.TIAN_DI_SHU_GAN;
export const TIAN_DI_SHU_GUA: string[] = Const.TIAN_DI_SHU_GUA;
export const XIAN_TIAN_GUA: string[] = Const.XIAN_TIAN_GUA;
export const STOCK_QI_GUA_TEXT: string = Const.STOCK_QI_GUA_TEXT;
export const YAN_PAN_RULES: string[] = Const.YAN_PAN_RULES;
export const ZHANG_DIE_NOTE: string = Const.ZHANG_DIE_NOTE;
export const KLINE_YONG_GONG_TEXT: string = Const.KLINE_YONG_GONG_TEXT;
export const YING_QI_RI_TEXT: string = Const.YING_QI_RI_TEXT;
export const YING_QI_YUE_TEXT: string = Const.YING_QI_YUE_TEXT;
export const MING_MING_TEXT: string = Const.MING_MING_TEXT;
export const FA_WU_DING_FA_TEXT: string = Const.FA_WU_DING_FA_TEXT;
export const BU_WU_XING_TEXT: string = Const.BU_WU_XING_TEXT;
export const TIAN_DI_PAN_TEXT: string = Const.TIAN_DI_PAN_TEXT;
export const ZHONG_GONG_TEXT: string = Const.ZHONG_GONG_TEXT;

/** 游书九宫排布（原版中栏 `LUOSHU_ROWS`，5 为中宫无卦）。 */
export const LUOSHU_ROWS: number[][] = [[4, 9, 2], [3, 5, 7], [8, 1, 6]];
/** 八经卦名（原版 `GUA8`，先天卦数序）。 */
export const GUA8: string[] = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"];
/** 可用用宫（无中五）。 */
export const GONG_LIST: number[] = [1, 2, 3, 4, 6, 7, 8, 9];

export const QIGUA_FA_OPTIONS = [
  { value: "manual", label: "手动本卦" },
  { value: "dayan", label: "大衍蓍草" },
  { value: "yaoqian", label: "摇钱三变" },
  { value: "number", label: "两数配卦" },
  { value: "stock", label: "股价起卦" },
] as const;

export type QiguaFa = (typeof QIGUA_FA_OPTIONS)[number]["value"];
export type Koujing = "zheng" | "yiwen";

export interface HexInfo {
  lines: number[];
  name: string;
  lo: string;
  up: string;
  xiaHu: string;
  shangHu: string;
}
export interface QiStep {
  label: string;
  detail: string;
  value: unknown;
}
export interface XiaoChengTuQi {
  mode: "manual" | "dayan" | "yaoqian" | "number" | "stock";
  qiguaShu?: "tiandi" | "xiantian";
  counts?: number[];
  ben: HexInfo;
  zhi: HexInfo;
  /** 股价起卦原版不产动爻字段（`qiGuaByStock` 原文如此），消费方按 `|| []` 取。 */
  dongYaos?: number[];
  steps?: QiStep[];
}
export interface XiaoChengTuInput {
  up: string;
  lo: string;
  dongYaos: number[];
  upNum: number | null;
  loNum: number | null;
  qiguaShu: "tiandi" | "xiantian";
  open: string;
  close: string;
  seed: string;
  counts: Array<number | null>;
}
export interface KlineForm {
  body: "" | "阳" | "阴" | "doji";
  upper: boolean;
  lower: boolean;
}

export const DEFAULT_INPUT: XiaoChengTuInput = {
  up: "乾",
  lo: "兑",
  dongYaos: [],
  upNum: null,
  loNum: null,
  qiguaShu: "tiandi",
  open: "",
  close: "",
  seed: "",
  counts: [null, null, null, null, null, null],
};

/** 手录六爻文本 → 6/7/8/9 数组（不足六位或非法值 → 空，回落种子派生，同原版口径）。 */
export function parseCounts(counts: Array<number | null>): number[] | null {
  const list = counts.map((v) => Number(v)).filter((v) => [6, 7, 8, 9].indexOf(v) >= 0);
  return list.length === 6 ? list : null;
}

export interface CastResult {
  ok: boolean;
  qi: XiaoChengTuQi | null;
  error: string;
}

/**
 * 起卦派发：口径逐字对齐原版 `XiaoChengTuMain.doQiGua`（含各法报错文案）。
 * 大衍和摇钱留空时从系统取数，所得六爻数随盘冻结。
 */
export function castXiaoChengTu(
  fa: QiguaFa,
  input: XiaoChengTuInput,
): CastResult {
  const dongYaos = input.dongYaos.filter((n) => n >= 1 && n <= 6).sort((a, b) => a - b);
  if (fa === "manual") {
    const qi = Qi.qiGuaManual({ up: input.up, lo: input.lo, dongYaos }) as XiaoChengTuQi | null;
    return qi ? { ok: true, qi, error: "" } : { ok: false, qi: null, error: "本卦上下卦非法" };
  }
  if (fa === "dayan" || fa === "yaoqian") {
    const seed = input.seed.trim() ? Number(input.seed) : undefined;
    let manualCounts = parseCounts(input.counts);
    if (!manualCounts && seed === undefined) {
      try {
        const castLine = fa === "dayan"
          ? () => Qi.yaoFromRoll16(randomInt(16))
          : () => 6 + randomBit() + randomBit() + randomBit();
        manualCounts = Array.from({ length: 6 }, castLine);
      } catch (cause) {
        return { ok: false, qi: null, error: cause instanceof Error ? cause.message : String(cause) };
      }
    }
    const qi = (fa === "dayan"
      ? Qi.qiGuaByDaYan({ seed, manualCounts: manualCounts || undefined })
      : Qi.qiGuaByYaoQian({ seed, manualCounts: manualCounts || undefined })) as XiaoChengTuQi | null;
    return qi ? { ok: true, qi, error: "" } : { ok: false, qi: null, error: fa === "dayan" ? "大衍起卦失败" : "摇钱起卦失败" };
  }
  if (fa === "number") {
    if (!input.upNum || !input.loNum) return { ok: false, qi: null, error: "请录上下两数(≥1)" };
    const qi = Qi.qiGuaByNumbers({
      upNum: input.upNum, loNum: input.loNum, qiguaShu: input.qiguaShu, dongYaos,
    }) as XiaoChengTuQi | null;
    return qi ? { ok: true, qi, error: "" } : { ok: false, qi: null, error: "两数非法,不可配卦" };
  }
  const qi = Qi.qiGuaByStock({ open: input.open, close: input.close }) as XiaoChengTuQi | null;
  return qi ? { ok: true, qi, error: "" } : { ok: false, qi: null, error: "开收盘价非法(需含数字,如 1563.62)" };
}

/** K线形态 → klineYongGong 入参（原版 `klineOpt`：body 未选 = 不用；十字星阴阳莫辨）。 */
export function klineOpt(form: KlineForm): Record<string, unknown> | null {
  if (!form.body) return null;
  if (form.body === "doji") return { body: "阳", doji: true };
  return { body: form.body, upper: !!form.upper, lower: !!form.lower, doji: false };
}

export interface TuiStep {
  gong: number;
  diGua: string;
  tianGua: string;
  shu: number;
}
export interface TuiResult {
  start: number;
  fuWei: boolean;
  steps: TuiStep[];
  stopReason: string;
  pang?: { start: number; pangGong: number; pangGongGua: string; gua: string } | null;
}
export interface SiXiangResult {
  up: string;
  lo: string;
  type: string;
  yi: string;
  dePei: boolean;
  qingWei: string;
  sheng: { up: string; lo: string };
  ci: string;
  baseCi: string;
  koujing: string;
}
export interface YingQiStep {
  label: string;
  text: string;
}
export interface YingQiResult {
  start: number;
  fuWei: boolean;
  steps: YingQiStep[];
  summary: string;
  startGong?: number;
  startGua?: string;
  riGua?: string;
  riShu?: number;
  riCandidates?: string[];
  xunGua?: string;
  xun?: string;
  ri?: string;
  yueGua?: string;
  zuoZhi?: string[];
  zuoZhiInferred?: boolean;
  dingZhiGua?: string;
  dingZhiYY?: string;
  zhi?: string;
  yue?: string;
}
export interface KlineHit {
  gua: string;
  inferred: boolean;
  gong: number;
  key: string;
}
export interface SuggestHit {
  gong: number;
  gua: string;
  zhu: string;
  word: string;
}

/** 一个已冻结之卦的完整判读视图（原版中栏 + 右栏五目 + 股市目）。 */
export interface XiaoChengTuView {
  qi: XiaoChengTuQi;
  pan: { tianPan: Record<number, string>; diPan: Record<number, string> };
  yongGong: number;
  gongInfo: { gua: string; fangwei: string; yue: string; zhu: string } | null;
  tui: TuiResult;
  /** 伏位则返回 null（原版中栏「伏位 · 旁推」另一式呈现）。 */
  tuiText: string | null;
  pang: TuiResult["pang"];
  shuZhan: { sum: number | null; fuWei: boolean; steps: TuiStep[] } | null;
  siXiang: { ben: SiXiangResult | null; zhi: SiXiangResult | null; koujing: Koujing };
  yingQi: YingQiResult | null;
  /** 用宫天盘卦（应期三法取用）。 */
  yongGua: string | null;
  sanFen: { gua: string; xun: string } | null;
  liangFen: { gua: string; ban: string; yy: string } | null;
  liangFenZhi: { gua: string; yy: string } | null;
  kline: KlineHit | null;
  suggest: SuggestHit | null;
  stock: {
    openGua: string | null;
    openZhangDie: string | null;
    openFuDu: string | null;
    closeGua: string | null;
    closeZhangDie: string | null;
    closeFuDu: string | null;
    benUpFuDu: { gua: string; zhuYao: string; fudu: string } | null;
    benUpZhangDie: string | null;
  } | null;
}

export interface BuildViewOptions {
  qi: XiaoChengTuQi;
  yongGong: number;
  piKoujing: Koujing;
  askEvent: string;
  kline: KlineForm;
}

/** 由冻结之卦构建判读视图；一切数值均出自原版内核，缺即 null（UI 显「未取数」）。 */
export function buildXiaoChengTuView(options: BuildViewOptions): XiaoChengTuView | null {
  const { qi, yongGong, piKoujing, askEvent, kline } = options;
  const pan = Pan.buildPan(qi) as XiaoChengTuView["pan"] | null;
  if (!pan) return null;
  const kj: Koujing = piKoujing === "yiwen" ? "yiwen" : "zheng";
  const g0 = GONG_LIST.indexOf(yongGong) >= 0 ? yongGong : 1;
  const tui = Pan.tuiDao(pan, g0) as TuiResult | null;
  if (!tui) return null;
  const shu = Pan.shuZhan(pan, g0) as { sum: number | null; fuWei: boolean; steps: TuiStep[] } | null;
  const yongGua: string | null = pan.tianPan[g0] || null;
  const klineForm = klineOpt(kline);
  const tuiSteps: TuiStep[] = tui.steps || [];
  const openGua = yongGua;
  const closeGua = tui && !tui.fuWei && tuiSteps.length
    ? tuiSteps[tuiSteps.length - 1].tianGua
    : (tui && tui.pang ? tui.pang.gua : openGua);
  return {
    qi,
    pan,
    yongGong: g0,
    gongInfo: GONG_INFO[g0] || null,
    tui,
    tuiText: tui.fuWei ? null : (Pan.zhengTuiText(tui) as string),
    pang: tui.pang || null,
    shuZhan: shu,
    siXiang: {
      ben: Pan.siXiangOfHex(qi.ben, kj) as SiXiangResult | null,
      zhi: Pan.siXiangOfHex(qi.zhi, kj) as SiXiangResult | null,
      koujing: kj,
    },
    yingQi: Pan.yingQiTui(pan, g0) as YingQiResult | null,
    yongGua,
    sanFen: yongGua ? (Pan.sanFen(yongGua) as { gua: string; xun: string } | null) : null,
    liangFen: yongGua ? (Pan.liangFen(yongGua) as { gua: string; ban: string; yy: string } | null) : null,
    liangFenZhi: yongGua ? (Pan.liangFenZhi(yongGua) as { gua: string; yy: string } | null) : null,
    kline: klineForm ? (Pan.klineYongGong(klineForm) as KlineHit | null) : null,
    suggest: (Pan.suggestGong(askEvent) as SuggestHit | null) || null,
    stock: qi.mode === "stock"
      ? {
          openGua,
          openZhangDie: openGua ? (Pan.zhangDie(openGua) as string) : null,
          openFuDu: openGua ? ((Pan.fuDu(openGua) as { fudu: string } | null)?.fudu ?? null) : null,
          closeGua,
          closeZhangDie: closeGua ? (Pan.zhangDie(closeGua) as string) : null,
          closeFuDu: closeGua ? ((Pan.fuDu(closeGua) as { fudu: string } | null)?.fudu ?? null) : null,
          benUpFuDu: (Pan.fuDu(qi.ben.up) as { gua: string; zhuYao: string; fudu: string } | null) || null,
          benUpZhangDie: Pan.zhangDie(qi.ben.up) as string | null,
        }
      : null,
  };
}

/** 四象细判（六十四式总表逐格；口径随设置）。 */
export function siXiangOf(up: string, lo: string, koujing: Koujing): SiXiangResult | null {
  return Pan.siXiang(up, lo, koujing) as SiXiangResult | null;
}

/** 正推链逐字文本（亦认旁推产物，同原版 `zhengTuiText`）。 */
export function zhengTuiText(result: unknown): string {
  return Pan.zhengTuiText(result) as string;
}

/** 卦画三爻（自下而上 0/1）；非法卦名 → null。 */
export function trigramLines(name: string): number[] | null {
  const hit = Qi.trigramByName(name) as { value: number[] } | null;
  return hit ? hit.value : null;
}

/** 八分支 K 线定用宫（十字星/未选 → null）。 */
export function klineYongGong(form: KlineForm): KlineHit | null {
  const opt = klineOpt(form);
  return opt ? (Pan.klineYongGong(opt) as KlineHit | null) : null;
}

/** 荐宫（原版 `suggestGong`，仅提示不改算）。 */
export function suggestGong(askEvent: string): SuggestHit | null {
  return (Pan.suggestGong(askEvent) as SuggestHit | null) || null;
}
