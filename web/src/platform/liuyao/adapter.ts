/**
 * 六爻（周易纳甲）适配层。
 *
 * 引擎本身是原版星阙 Windows `astrostudyui/src/components/gua/*.js` 的**逐字副本**
 * （仅两处外部依赖路径重写为本地 helper/safeStorage 同构实现），
 * 由 `scripts/generate-liuyao-original-source-oracle.cjs` 直接执行原版文件生成金标。
 *
 * 起卦公式逐字对齐原版：
 * - 时间卦 `GuaZhanMain.js::buildTimeGua`（年支序 + 农历月 + 农历日 [+ 时支序]）
 * - 摇卦   `GuaConst.js::randYao`（三枚铜钱，三背老阳/三字老阴）
 * - 蓍草   `LiuYaoConst.js::yarrowYaoFromRoll`（3/16、5/16、7/16、1/16）
 * - 数字卦 `GuaZhanMain.js::clickNumGua`（前半数之和 %8、后半数之和 %8、总和 %6）
 * - 自定义 `GuaZhanMain.js::clickCustGua`（上下经卦 + 指定动爻）
 */
import { Gua8, Gua64, ZiList, getGua64 } from "./GuaConst.js";
import { littleEndian } from "./helper.js";
import { yarrowYaoFromRoll } from "./LiuYaoConst.js";
import { analyzeLiuyao, guaFromLines } from "./liuyaoFacade.js";
import type { LiuYaoGuFaValue } from "./gufaResult";

export interface LiuyaoNongli {
  /** 年干支（立春口径），如 "乙巳" */
  year: string;
  yearGanZi?: string;
  yearGZByLunar?: string;
  yearJieqi?: string;
  monthGanZi: string;
  dayGanZi: string;
  timeGanZi?: string;
  hourGanZi?: string;
  /** 农历月 1-12（闰月取绝对值） */
  monthInt: number;
  /** 农历日 1-30 */
  dayInt: number;
  /** 时干支，如 "庚午" */
  time: string;
  jieqi?: string;
  jieqiName?: string;
  [key: string]: unknown;
}

export interface CastResult {
  ok: boolean;
  lines: number[];
  moving: number[];
  guaIndex: number | null;
  guaName: string;
  error?: string;
}

export interface LiuyaoCastInput {
  mode: "time" | "coins" | "yarrow" | "number" | "custom" | "manual";
  /** 时间卦所需农历 */
  nongli?: LiuyaoNongli;
  /** 摇卦：6 爻 × 3 枚，true=背面；阴阳由字背口径决定。 */
  coinFaces?: boolean[][];
  /** coin face convention: standard=back is yang, alt=front is yang. */
  coinFace?: "standard" | "alt";
  /** 蓍草：6 次 0-15 余数（必填；缺失/非法一律报错，绝不随机补数） */
  yarrowRolls?: number[];
  /** 数字卦 */
  numberValue?: number | string;
  numberMovingLine?: number;
  numberRandomSeed?: number | null;
  hourZhi?: string;
  /** 自定义：上下经卦下标 0..7，动爻 1..6；0=附加时辰，-3=先天数，-2=随机数。 */
  upTrigram?: number;
  downTrigram?: number;
  movingLine?: number;
  /** 随机取法由用户操作产生并保存，避免重渲染重新摇卦。 */
  customRandomSeed?: number | null;
  /** 手动：直接给六爻线值（初→上）与动爻 */
  lines?: number[];
  moving?: number[];
}

const GUA_NAMES = Gua64 as Array<{ name?: string; value?: number[] }>;

function resultFromLines(lines: number[], moving: number[]): CastResult {
  const normalized = lines.map((v) => (v ? 1 : 0));
  const gua = guaFromLines(normalized);
  if (!gua) {
    return { ok: false, lines: normalized, moving, guaIndex: null, guaName: "", error: "六爻线值无法组成有效卦" };
  }
  const idx = (gua as { index?: number }).index ?? null;
  const name = (gua as { name?: string }).name || GUA_NAMES[idx ?? -1]?.name || "";
  return { ok: true, lines: normalized, moving, guaIndex: idx, guaName: name };
}

/** 时间起卦：原版 buildTimeGua（梅花/时间确定式法）。 */
export function castTimeGua(nongli: LiuyaoNongli): CastResult {
  if (!nongli || !nongli.year || !nongli.time || nongli.monthInt === undefined || nongli.dayInt === undefined) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "时间起卦需要农历年干支、月、日与时干支" };
  }
  const y = ZiList.indexOf(String(nongli.year).substr(1)) + 1;
  const m = Number(nongli.monthInt);
  const d = Number(nongli.dayInt);
  const t = ZiList.indexOf(String(nongli.time).substr(1)) + 1;
  let up = ((y + m + d) % 8) - 1;
  up = up < 0 ? 7 : up;
  let down = ((y + m + d + t) % 8) - 1;
  down = down < 0 ? 7 : down;
  let cyao = ((y + m + d + t) % 6) - 1;
  cyao = cyao < 0 ? 5 : cyao;
  const upGua = Gua8[up];
  const downGua = Gua8[down];
  if (!upGua || !downGua) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "时间起卦得不到有效经卦" };
  }
  const lines = [...downGua.value, ...upGua.value] as number[];
  return resultFromLines(lines, [cyao + 1]);
}

/** 摇卦：标准口径三背为老阳、三字为老阴、一背为少阳、两背为少阴；另一口径镜像。 */
export function castByCoins(coinFaces: boolean[][], coinFace: "standard" | "alt" = "standard"): CastResult {
  if (coinFace !== "standard" && coinFace !== "alt") {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "未知的铜钱字背口径" };
  }
  if (!Array.isArray(coinFaces) || coinFaces.length !== 6 || Array.from(coinFaces).some((row) => !Array.isArray(row) || row.length !== 3 || Array.from(row).some(coin => typeof coin !== "boolean"))) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "摇卦需要 6 爻，每爻 3 枚铜钱" };
  }
  const lines: number[] = [];
  const moving: number[] = [];
  coinFaces.forEach((row, index) => {
    const rawBacks = row.filter(Boolean).length;
    const backs = coinFace === "alt" ? 3 - rawBacks : rawBacks;
    if (backs === 3) {
      lines.push(1);
      moving.push(index + 1);
    } else if (backs === 0) {
      lines.push(0);
      moving.push(index + 1);
    } else {
      lines.push(backs === 1 ? 1 : 0);
    }
  });
  return resultFromLines(lines, moving);
}

/** 蓍草：每次掷出 0-15 余数，按原版概率 3/16 老阳、5/16 少阳、7/16 少阴、1/16 老阴。 */
export function castByYarrowRolls(rolls: number[]): CastResult {
  if (!Array.isArray(rolls) || rolls.length !== 6 || rolls.some((r) => !Number.isFinite(Number(r)))) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "蓍草六次余数必须为 6 个有效数值" };
  }
  const lines: number[] = [];
  const moving: number[] = [];
  rolls.forEach((roll, index) => {
    const yao = yarrowYaoFromRoll(Number(roll));
    lines.push(yao.value);
    if (yao.change) moving.push(index + 1);
  });
  return resultFromLines(lines, moving);
}

/**
 * 数字起卦：原版 clickNumGua（前半和 %8 为上卦、后半和 %8 为下卦）。
 * 动爻按指定爻、数字总和、附加当地时辰或已记录随机数计算。
 */
export function castByNumber(value: number | string, hourZhi?: string, movingLine?: number, randomSeed?: number | null): CastResult {
  const rawText = String(value ?? "").trim();
  if (!Number.isNaN(Number(rawText)) && Number(rawText) < 0) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "数字起卦需要非负整数" };
  }
  const nstr = rawText.replace(/[^0-9]/g, "");
  if (!nstr) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "数字起卦需要非负整数" };
  }
  const pos = Math.floor(nstr.length / 2);
  let upcnt = 0;
  let downcnt = 0;
  for (let i = 0; i < pos; i++) upcnt += Number(nstr.charAt(i));
  for (let i = pos; i < nstr.length; i++) downcnt += Number(nstr.charAt(i));
  let up = (upcnt % 8) - 1;
  up = up < 0 ? 7 : up;
  let down = (downcnt % 8) - 1;
  down = down < 0 ? 7 : down;
  let idx = ((upcnt + downcnt) % 6) - 1;
  idx = idx < 0 ? 5 : idx;
  if (Number.isFinite(movingLine) && (movingLine as number) >= 1 && (movingLine as number) <= 6) {
    idx = (movingLine as number) - 1;
  } else if (movingLine === -2) {
    if (randomSeed == null || !Number.isInteger(randomSeed) || randomSeed < 0 || randomSeed > 9999) {
      return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "请重新取随机数后起卦" };
    }
    idx = ((upcnt + downcnt + randomSeed) % 6 || 6) - 1;
  } else if (movingLine !== -3 && hourZhi) {
    // 原版「附加时辰动爻」：动爻 = (总和 + 时支序) % 6
    const zi = ZiList.indexOf(hourZhi);
    if (zi >= 0) {
      let withHour = ((upcnt + downcnt + zi + 1) % 6) - 1;
      withHour = withHour < 0 ? 5 : withHour;
      idx = withHour;
    }
  }
  const upGua = Gua8[up];
  const downGua = Gua8[down];
  if (!upGua || !downGua) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "数字起卦得不到有效经卦" };
  }
  const lines = [...downGua.value, ...upGua.value] as number[];
  return resultFromLines(lines, [idx + 1]);
}

/**
 * 自定义：上下经卦（0..7，原版 Gua8 顺序：乾兑离震巽坎艮坤）+ 动爻。
 * 动爻三态同原版 custGuaDongYao：显式 1..6 > 附加时辰 > 上下卦数和 %6。
 */
export function castByCustom(upTrigram: number, downTrigram: number, movingLine: number, hourZhi?: string, customRandomSeed?: number | null): CastResult {
  const upGua = Gua8[upTrigram];
  const downGua = Gua8[downTrigram];
  if (!upGua || !downGua) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "自定义起卦需要有效上下经卦" };
  }
  const lines = [...downGua.value, ...upGua.value] as number[];
  let moving: number[];
  if (movingLine >= 1 && movingLine <= 6) {
    moving = [movingLine];
  } else {
    if (movingLine === -2 && (!Number.isInteger(customRandomSeed) || customRandomSeed! < 0 || customRandomSeed! > 9999)) {
      return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "请重新取随机数后起卦" };
    }
    if (![0, -1, -2, -3].includes(movingLine)) {
      return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "自定义动爻取法无效" };
    }
    const zi = hourZhi ? ZiList.indexOf(hourZhi) : -1;
    const extra = movingLine === -3 ? 0 : movingLine === -2 ? customRandomSeed! : zi >= 0 ? zi + 1 : 0;
    let idx = (upTrigram + 1 + downTrigram + 1 + extra) % 6 - 1;
    idx = idx < 0 ? 5 : idx;
    moving = [idx + 1];
  }
  return resultFromLines(lines, moving);
}

/** 手动/直选：六爻线值与动爻。 */
export function castByManual(lines: number[], moving: number[]): CastResult {
  if (!Array.isArray(lines) || lines.length !== 6 || lines.some((v) => v !== 0 && v !== 1)) {
    return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "手动起卦需要 6 个 0/1 线值" };
  }
  return resultFromLines(lines, (moving || []).filter((p) => p >= 1 && p <= 6));
}

/** 统一入口。 */
export function castLiuyao(input: LiuyaoCastInput): CastResult {
  switch (input.mode) {
    case "time":
      return input.nongli ? castTimeGua(input.nongli) : { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "时间起卦缺少农历数据" };
    case "coins":
      return castByCoins(input.coinFaces || [], input.coinFace ?? "standard");
    case "yarrow":
      // 蓍草余数必须由输入给出：缺失/非法时 castByYarrowRolls 明确报错，
      // 由起卦控件冻结六爻余数，计算时按保存的余数复现。
      return castByYarrowRolls(input.yarrowRolls as number[]);
    case "number":
      return castByNumber(input.numberValue ?? "", input.hourZhi,
        input.numberMovingLine ?? (input.movingLine && input.movingLine > 0 ? input.movingLine : undefined), input.numberRandomSeed);
    case "custom":
      return castByCustom(Number(input.upTrigram ?? -1), Number(input.downTrigram ?? -1), Number(input.movingLine ?? 0), input.hourZhi, input.customRandomSeed);
    case "manual":
      return castByManual(input.lines || [], input.moving || []);
    default:
      return { ok: false, lines: [], moving: [], guaIndex: null, guaName: "", error: "未知起卦方式" };
  }
}

export interface LiuyaoAnalysisContext {
  dayGan?: string | null;
  dayZhi?: string | null;
  monthGan?: string | null;
  monthZhi?: string | null;
  monthNum?: number | null;
  yearGan?: string | null;
  yearZhi?: string | null;
  hourZhi?: string | null;
  jieqiName?: string | null;
  kongPair?: string;
}

/** 由农历对象构造分析上下文（与 GuaZhanMain.getLiuyaoAnalysis 同口径）。 */
export function liuyaoYearGanZhi(nongli: Partial<LiuyaoNongli> | undefined, boundary: unknown): string {
  if (!nongli) return "";
  return String(
    (boundary === "lunar"
      ? nongli.yearGZByLunar || nongli.yearGanZi || nongli.yearJieqi
      : nongli.yearJieqi || nongli.yearGanZi || nongli.yearGZByLunar) || nongli.year || "",
  ).trim();
}

export function buildAnalysisContext(
  nongli: LiuyaoNongli,
  settings: Record<string, unknown> | null | undefined,
): LiuyaoAnalysisContext {
  const yearGz = liuyaoYearGanZhi(nongli, settings?.yearBoundary);
  const monthGz = String(nongli.monthGanZi || "").trim();
  const dayGz = String(nongli.dayGanZi || "").trim();
  const hourGz = String(nongli.timeGanZi || nongli.hourGanZi || "").trim();
  const jieqiName = String(nongli.jieqi || nongli.jieqiName || "").trim();
  return {
    dayGan: dayGz.length >= 2 ? dayGz[0] : null,
    dayZhi: dayGz.length >= 2 ? dayGz[1] : null,
    monthGan: monthGz.length >= 2 ? monthGz[0] : null,
    monthZhi: monthGz.length >= 2 ? monthGz[1] : null,
    monthNum: (["寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥", "子", "丑"].indexOf(monthGz.length >= 2 ? monthGz[1] : "") + 1) || null,
    yearGan: yearGz.length >= 2 ? yearGz[0] : null,
    yearZhi: yearGz.length >= 2 ? yearGz[1] : null,
    hourZhi: hourGz.length >= 2 ? hourGz[1] : null,
    jieqiName: jieqiName || null,
  };
}

export interface LiuyaoYaoItem {
  pos: number; yin?: boolean | number | null; zhi?: string; wuxing?: string; liuqin?: string;
  shiYing?: string; moving?: boolean; wangShuai?: string; xunKong?: boolean; voidKind?: string;
  yuePo?: boolean; ruMu?: boolean; changsheng?: string; anDong?: string; sanCeng?: string[];
  yuqiStrong?: boolean; fushen?: { pos?: number; zhi?: string; wuxing?: string; liuqin?: string } | null;
}
export interface LiuyaoYongShenSlotResult {
  target?: string; primary?: number | null;
  candidates?: Array<{ pos: number; score?: number | string; flags?: string[] }>; multiple?: boolean;
}
export interface LiuyaoRiYueResult {
  dayGan?: string; dayZhi?: string; monthGan?: string; monthZhi?: string;
  perYao: Array<{
    pos: number; gan?: string; zhi?: string; liuqin?: string;
    day?: { tags: Array<{ t: string; tone?: string; why?: string }> };
    month?: { tags: Array<{ t: string; tone?: string; why?: string }> };
  }>;
}
export interface LiuyaoRelatedGuaResult {
  name?: string; index?: number; settings?: Record<string, unknown>;
  palaceType?: { palace?: string; type?: string; shi?: number; ying?: number };
  yaos?: LiuyaoYaoItem[]; gans?: string[]; riYue?: LiuyaoRiYueResult | null;
  guaShen?: { body?: string; onChart?: boolean } | null;
  liuShen?: Array<{ pos?: number; liushen?: string }> | null;
  shenSha?: { shaMap?: Record<string, string[]>; perYao?: Array<{ pos: number; zhi?: string; shensha: string[] }> } | null;
  fushenAll?: Array<{ pos?: number; zhi?: string; wuxing?: string; liuqin?: string }> | null;
  shiShen?: { pos?: number; zhi?: string; wuxing?: string; liuqin?: string; mode?: string } | null;
}
export interface LiuyaoAnalysisResult {
  settings?: Record<string, unknown>;
  gua?: { name?: string; index?: number; value?: number[] };
  palaceType?: { palace?: string; type?: string; shi?: number; ying?: number } | null;
  guaXing?: { ben?: string; bian?: string };
  heHui?: Array<{ type?: string; zhis?: string; wuxing?: string; hasMoving?: boolean }>;
  yaos?: LiuyaoYaoItem[];
  guaShen?: { body?: string; onChart?: boolean; holders?: number[] } | null;
  yongShen?: {
    key?: string; label?: string; yong?: string; secondary?: string | null; note?: string;
    roles?: { yuan?: string; ji?: string; chou?: string } | null;
    located?: Partial<Record<"yong" | "secondary" | "yuan" | "ji" | "chou", LiuyaoYongShenSlotResult | null>>;
  } | null;
  dongBian?: {
    movingCount?: number; bianGua?: { name?: string; index?: number; value?: number[] } | null;
    moves?: Array<{ pos: number; [key: string]: unknown }>; guaFuYin?: boolean; guaFanYin?: boolean;
    blindEffects?: Array<{ from: number; to: number; rel: string; toLiuqin: string }>;
  } | null;
  shenSha?: { shaMap?: Record<string, string[]>; perYao?: Array<{ pos: number; zhi?: string; shensha: string[] }> } | null;
  liuShen?: Array<{ pos?: number; liushen?: string }> | null;
  fushenAll?: Array<{ pos?: number; zhi?: string; wuxing?: string; liuqin?: string }> | null;
  related?: Partial<Record<"bian" | "hu" | "fu" | "zong" | "cuo", LiuyaoRelatedGuaResult | null>> | null;
  kongPair?: string; monthKong?: string; env?: Record<string, string>; gans?: string[] | null;
  riYue?: LiuyaoRiYueResult | null; nayinDay?: { name: string; wuxing: string } | null;
  shiShen?: { pos?: number; zhi?: string; wuxing?: string; liuqin?: string; mode?: string } | null;
  yueLiuShenAnn?: Record<string, unknown> | null;
  shenShaEx?: { perYao?: Array<{ pos: number; zhi?: string; shensha: string[] }> } | null;
  duanJue?: {
    anDong?: number[]; chongSan?: number[]; chengGang?: number[]; xinpaiYongLiuqin?: string;
    jueSheng?: Array<{ pos: number; liuqin?: string; savers: unknown[] }>;
    heChong?: Array<{ pos: number; liuqin?: string; by?: string; duan?: string }>;
    suiGuan?: { hits: Array<{ kind: string; pos?: number }>; duan?: string; shaMu?: boolean } | null;
    zhuGui?: { duan?: string } | null; wuGui?: { duan?: string } | null;
    mieMo?: { kind?: string; duan?: string; season?: string } | null;
    xieQi?: Array<{ pos: number; duan?: string }>;
    suiJinFu?: Array<{ kind: string; from: number; liuqin?: string; notes: string[] }>;
    feiFu?: Array<{ pos: number; rel?: string; duan?: string; usable?: { usable?: boolean; reasons: string[] } | null }>;
    jinSuoShi?: Array<{ k: string; on?: boolean }> | null;
    xinpaiShi?: { score: number | string; grade: string; parts: string[]; note?: string } | null;
    xinpaiYong?: { score: number | string; grade: string; parts: string[]; note?: string } | null;
  } | null;
  gufa?: LiuYaoGuFaValue | null;
  yingqi?: {
    rules?: Array<{ rule?: string; targets?: string[]; scope?: string; source?: string; hint?: string }>;
    byAsk?: Array<{ rule?: string; targets?: string[]; scope?: string; source?: string; hint?: string }>;
    yongPos?: number;
  } | null;
  shiYingRel?: {
    shiPos: number; yingPos: number; rel: string; bothVoid?: boolean; note: string;
    shiYao: { zhi: string; wuxing: string; liuqin: string }; yingYao: { zhi: string; wuxing: string; liuqin: string };
  } | null;
  guaBianDuan?: { ben: string; bian: string; duan: string } | null;
  dongTai?: { count: number; tai: string; note: string };
  jianYao?: Array<{ pos: number; zhi: string; wuxing: string; liuqin: string; moving: boolean; tags: string[] }>;
  tianshi?: Record<string, unknown> | null;
  [key: string]: unknown;
}
interface LunarLike {
  getPrevJieQi?: (wholeDay?: boolean) => { getName?: () => string } | null;
  getPrevJie?: () => { getName?: () => string } | null;
  getYearInGanZhi: () => string; getYearInGanZhiByLiChun?: () => string;
  getMonthInGanZhi: () => string; getDayInGanZhi: () => string; getTimeInGanZhi: () => string;
  getMonth?: () => number; getDay?: () => number;
}

/** 完整排盘：起卦结果 + 原版分析（装卦/六亲/六神/世应/神煞/动变/断诀/古法/应期/天时）。 */
export function analyzeLiuyaoCase(
  lines: number[],
  moving: number[],
  nongli: LiuyaoNongli,
  settings?: Record<string, unknown> | null,
): { ok: boolean; result?: LiuyaoAnalysisResult; context?: LiuyaoAnalysisContext; error?: string } {
  const gua = guaFromLines(lines.map((v) => (v ? 1 : 0)));
  if (!gua) return { ok: false, error: "六爻线值无法组成有效卦" };
  const context = buildAnalysisContext(nongli, settings);
  const result = analyzeLiuyao(gua, moving || [], context, settings ?? undefined) as LiuyaoAnalysisResult | null;
  if (!result || !Array.isArray(result.yaos) || result.yaos.length !== 6) {
    return { ok: false, context, error: "六爻引擎未返回完整六爻装卦" };
  }
  return { ok: true, result, context };
}

/** 由 lunar-javascript 的 Lunar 对象构造 nongli（供时间起卦/分析使用）。 */
function buildNongliFromLunar(lunar: LunarLike): LiuyaoNongli {
  const prev = lunar?.getPrevJieQi ? lunar.getPrevJieQi(false) : lunar?.getPrevJie ? lunar.getPrevJie() : null;
  return {
    year: lunar.getYearInGanZhi(),
    yearGanZi: lunar.getYearInGanZhi(),
    yearGZByLunar: lunar.getYearInGanZhiByLiChun ? lunar.getYearInGanZhiByLiChun() : lunar.getYearInGanZhi(),
    yearJieqi: lunar.getYearInGanZhiByLiChun ? lunar.getYearInGanZhiByLiChun() : lunar.getYearInGanZhi(),
    monthGanZi: lunar.getMonthInGanZhi(),
    dayGanZi: lunar.getDayInGanZhi(),
    timeGanZi: lunar.getTimeInGanZhi(),
    hourGanZi: lunar.getTimeInGanZhi(),
    monthInt: Math.abs(Number(lunar.getMonth ? lunar.getMonth() : 1)),
    dayInt: Number(lunar.getDay ? lunar.getDay() : 1),
    time: lunar.getTimeInGanZhi(),
    jieqi: prev?.getName ? prev.getName() : "",
  };
}
