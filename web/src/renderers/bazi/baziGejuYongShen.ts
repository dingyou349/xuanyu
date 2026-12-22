// 八字「定格 + 取用神」解读层（对齐 PC 端 utils/baziGejuYongShen.js 权威算法）
// 学理：八字大全 §9.2.1 月令定格、§9.5 取用神决策、§6.3 调候、§9.4 杂格

import { EL_LABEL, GEN_BY, type WuxingStrengthResult } from "./baziWuxing";
import {
  getBranchNode,
  getStemNode,
  type BaZiFourColumns,
  type BaZiStemBranchNode,
  type BaZiTiaoHouData,
  type BaZiXiangShen,
  type BaZiZaGeItem,
} from "./baziTypes";

const GEN: Record<string, string> = {
  Wood: "Fire",
  Fire: "Earth",
  Earth: "Metal",
  Metal: "Water",
  Water: "Wood",
};

const KE: Record<string, string> = {
  Wood: "Earth",
  Fire: "Metal",
  Earth: "Water",
  Metal: "Wood",
  Water: "Fire",
};

const KE_BY: Record<string, string> = {
  Wood: "Metal",
  Fire: "Water",
  Earth: "Wood",
  Metal: "Fire",
  Water: "Earth",
};

const GE_NAME: Record<string, string> = {
  官: "正官格",
  杀: "七杀格",
  财: "正财格",
  才: "偏财格",
  印: "正印格",
  枭: "偏印格",
  食: "食神格",
  伤: "伤官格",
};

const TIAOHOU: Record<string, Record<string, string[]>> = {
  甲: { 寅: ["丙", "癸"], 卯: ["庚", "丙", "丁"], 辰: ["庚", "丁", "壬"], 巳: ["癸", "丁", "庚"], 午: ["癸", "丁", "庚"], 未: ["癸", "丁", "庚"], 申: ["庚", "丁", "壬"], 酉: ["庚", "丁", "丙"], 戌: ["庚", "甲", "丁", "壬"], 亥: ["庚", "丁", "丙", "戊"], 子: ["丁", "庚", "丙"], 丑: ["丁", "庚", "丙"] },
  乙: { 寅: ["丙", "癸"], 卯: ["丙", "癸"], 辰: ["癸", "丙", "戊"], 巳: ["癸", "辛"], 午: ["癸", "丙"], 未: ["癸", "丙"], 申: ["丙", "癸", "己"], 酉: ["癸", "丙", "丁"], 戌: ["癸", "辛"], 亥: ["丙", "戊"], 子: ["丙"], 丑: ["丙"] },
  丙: { 寅: ["壬", "庚"], 卯: ["壬", "己"], 辰: ["壬", "甲"], 巳: ["壬", "庚", "癸"], 午: ["壬", "庚"], 未: ["壬", "庚"], 申: ["壬", "戊"], 酉: ["壬", "癸"], 戌: ["甲", "壬"], 亥: ["甲", "戊", "庚", "壬"], 子: ["壬", "己", "戊"], 丑: ["壬", "甲"] },
  丁: { 寅: ["甲", "庚"], 卯: ["庚", "甲"], 辰: ["甲", "庚"], 巳: ["甲", "庚"], 午: ["壬", "庚", "癸"], 未: ["甲", "壬", "庚"], 申: ["甲", "庚", "丙", "戊"], 酉: ["甲", "庚", "丙", "戊"], 戌: ["甲", "庚", "戊"], 亥: ["甲", "庚"], 子: ["甲", "庚"], 丑: ["甲", "庚"] },
  戊: { 寅: ["丙", "甲", "癸"], 卯: ["丙", "甲", "癸"], 辰: ["甲", "丙", "癸"], 巳: ["甲", "丙", "癸"], 午: ["壬", "甲", "丙"], 未: ["癸", "丙", "甲"], 申: ["丙", "癸", "甲"], 酉: ["丙", "癸"], 戌: ["甲", "丙", "癸"], 亥: ["甲", "丙"], 子: ["丙", "甲"], 丑: ["丙", "甲"] },
  己: { 寅: ["丙", "庚", "甲"], 卯: ["甲", "癸", "丙"], 辰: ["丙", "癸", "甲"], 巳: ["癸", "丙"], 午: ["癸", "丙"], 未: ["癸", "丙"], 申: ["丙", "癸"], 酉: ["丙", "癸"], 戌: ["甲", "丙", "癸"], 亥: ["丙", "甲", "戊"], 子: ["丙", "甲", "戊"], 丑: ["丙", "甲", "戊"] },
  庚: { 寅: ["丙", "甲", "壬"], 卯: ["丁", "甲", "丙", "庚"], 辰: ["甲", "丁", "壬", "癸"], 巳: ["壬", "戊", "丙", "丁"], 午: ["壬", "癸"], 未: ["丁", "甲"], 申: ["丁", "甲"], 酉: ["丁", "甲", "丙"], 戌: ["甲", "壬"], 亥: ["丁", "丙"], 子: ["丁", "丙", "甲"], 丑: ["丙", "丁", "甲"] },
  辛: { 寅: ["己", "壬", "庚"], 卯: ["壬", "甲"], 辰: ["壬", "甲"], 巳: ["壬", "甲", "癸"], 午: ["壬", "己", "癸"], 未: ["壬", "庚", "甲"], 申: ["壬", "甲", "戊"], 酉: ["壬", "甲"], 戌: ["壬", "甲"], 亥: ["壬", "丙"], 子: ["丙", "戊", "壬", "甲"], 丑: ["丙", "壬", "戊", "己"] },
  壬: { 寅: ["庚", "丙", "戊"], 卯: ["戊", "辛", "庚"], 辰: ["甲", "庚"], 巳: ["壬", "辛", "庚", "癸"], 午: ["癸", "庚", "辛"], 未: ["辛", "甲"], 申: ["戊", "丁"], 酉: ["甲", "庚"], 戌: ["甲", "丙"], 亥: ["戊", "丙", "庚"], 子: ["戊", "丙"], 丑: ["丙", "丁", "甲"] },
  癸: { 寅: ["辛", "丙"], 卯: ["庚", "辛"], 辰: ["丙", "辛", "甲"], 巳: ["辛"], 午: ["庚", "辛", "壬", "癸"], 未: ["庚", "辛", "壬", "癸"], 申: ["丁"], 酉: ["辛", "丙"], 戌: ["辛", "甲", "壬", "癸"], 亥: ["庚", "辛", "戊", "丁"], 子: ["丙", "辛"], 丑: ["丙", "丁"] },
};

const CLIMATE: Record<string, string> = {
  亥: "寒", 子: "寒", 丑: "寒（湿土）",
  寅: "温", 卯: "温", 辰: "温（湿土）",
  巳: "暖", 午: "燥热", 未: "燥热（燥土）",
  申: "凉", 酉: "凉", 戌: "凉（燥土）",
};

const WU_HE: Record<string, string> = {
  甲己: "Earth", 己甲: "Earth",
  乙庚: "Metal", 庚乙: "Metal",
  丙辛: "Water", 辛丙: "Water",
  丁壬: "Wood", 壬丁: "Wood",
  戊癸: "Fire", 癸戊: "Fire",
};

const ZHUAN_WANG: Record<string, string> = {
  Wood: "曲直格",
  Fire: "炎上格",
  Earth: "稼穑格",
  Metal: "从革格",
  Water: "润下格",
};

const ZHI_CHONG: Record<string, string> = {
  子: "午", 午: "子", 丑: "未", 未: "丑",
  寅: "申", 申: "寅", 卯: "酉", 酉: "卯",
  辰: "戌", 戌: "辰", 巳: "亥", 亥: "巳",
};

const ZHI_XING: Record<string, string[]> = {
  寅: ["巳", "申"], 巳: ["寅", "申"], 申: ["寅", "巳"],
  丑: ["戌", "未"], 戌: ["丑", "未"], 未: ["丑", "戌"],
  子: ["卯"], 卯: ["子"], 辰: ["辰"], 午: ["午"], 酉: ["酉"], 亥: ["亥"],
};

const GAN_HE_PAIR: Record<string, string> = {
  甲: "己", 己: "甲", 乙: "庚", 庚: "乙", 丙: "辛",
  辛: "丙", 丁: "壬", 壬: "丁", 戊: "癸", 癸: "戊",
};

const GE_JI: Record<string, { rels: string[]; why: string }> = {
  官: { rels: ["伤"], why: "伤官见官" },
  财: { rels: ["比", "劫"], why: "比劫夺财" },
  才: { rels: ["比", "劫"], why: "比劫夺财" },
  印: { rels: ["财", "才"], why: "财星坏印" },
  食: { rels: ["枭"], why: "枭神夺食" },
  伤: { rels: ["官"], why: "伤官见官" },
  枭: { rels: ["食"], why: "枭夺食伤局" },
};

export interface GejuItem {
  name: string;
  tenGod: string;
  gan: string;
  via: string;
  lujie?: boolean;
}

export interface YongShenSchool {
  school: string;
  verdict?: string;
  xi: string[];
  ji: string[];
  note: string;
}

export interface ChengBaiResult {
  verdict: "成格" | "破格" | "败中复成" | "待复核";
  reason: string;
  breaks: string[];
  rescues: string[];
  xiang: BaZiXiangShen | null;
  note: string;
}

export interface BianGeItem {
  type: string;
  name: string;
  cond: string;
  yong: string;
  bei: string;
  note: string;
}

export interface GejuYongShenResult {
  geju: GejuItem | null;
  chengBai: ChengBaiResult | null;
  yongshen: YongShenSchool | null;
  tiaohou: BaZiTiaoHouData | null;
  bianGe: BianGeItem[] | null;
  zaGe: BaZiZaGeItem[] | null;
  bingyao: YongShenSchool | null;
  tongguan: YongShenSchool | null;
  gejuYong: YongShenSchool | null;
  schools: YongShenSchool[];
}

function stemCellsExceptDay(four: BaZiFourColumns): string[] {
  return (["year", "month", "time"] as const)
    .map((k) => getStemNode(four[k])?.cell || "")
    .filter(Boolean);
}

const REL_SHORT: Record<string, string> = {
  正官: "官",
  七杀: "杀",
  偏官: "杀",
  正财: "财",
  偏财: "才",
  正印: "印",
  偏印: "枭",
  食神: "食",
  伤官: "伤",
  比肩: "比",
  劫财: "劫",
};

const LU_ZHI: Record<string, string> = { 甲: "寅", 乙: "卯", 丙: "巳", 丁: "午", 戊: "巳", 己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子" };
const REN_ZHI: Record<string, string> = { 甲: "卯", 丙: "午", 戊: "午", 庚: "酉", 壬: "子" };
const SIKU: Record<string, number> = { 辰: 1, 戌: 1, 丑: 1, 未: 1 };
const YANG_REN_GAN: Record<string, string> = { 甲: "乙", 丙: "丁", 戊: "己", 庚: "辛", 壬: "癸" };

export type LuRenGeMode = "luren" | "benqi";

function computeGejuByTou(
  four: BaZiFourColumns,
  monthCang: BaZiStemBranchNode[],
  benqi: BaZiStemBranchNode | undefined,
): GejuItem {
  const touStems = stemCellsExceptDay(four);
  const benqiTou = Boolean(benqi?.cell && touStems.includes(benqi.cell));
  let source = benqi;
  let via = benqiTou ? "本气透干" : "本气暗藏";
  if (benqi && !benqiTou) {
    const touIdx = monthCang.findIndex(
      (c: BaZiStemBranchNode, i: number) => i > 0 && Boolean(c.cell && touStems.includes(c.cell)),
    );
    if (touIdx > 0) {
      source = monthCang[touIdx];
      via = touIdx === monthCang.length - 1 ? "余气透干" : "中气透干";
    }
  }
  const relRaw = source?.relative || "";
  const rel = REL_SHORT[relRaw] || relRaw;
  const name = GE_NAME[rel] || (rel ? `${rel}格` : "未定");
  return { name, tenGod: rel, gan: source?.cell || "", via };
}

function computeGeju(four: BaZiFourColumns, opts?: { luRenGe?: LuRenGeMode }): GejuItem | null {
  const monthCang = four.month?.stemInBranch || [];
  if (!monthCang.length) return null;
  const benqi = monthCang[0];
  const dayGan = getStemNode(four.day)?.cell || "";
  const monZhi = getBranchNode(four.month)?.cell || "";
  const shortRel = (node?: BaZiStemBranchNode) => {
    const r = node?.relative || "";
    return REL_SHORT[r] || r;
  };

  if (opts?.luRenGe === "benqi") {
    const benqiRel = shortRel(benqi);
    if (benqiRel === "比") return { name: "建禄格", tenGod: "比", gan: benqi?.cell || "", via: "月令本气比肩" };
    if (benqiRel === "劫") return { name: "阳刃格", tenGod: "劫", gan: benqi?.cell || "", via: "月令本气劫财" };
    return computeGejuByTou(four, monthCang, benqi);
  }

  if (dayGan && monZhi && LU_ZHI[dayGan] === monZhi) {
    return { name: "建禄格", tenGod: "比", gan: dayGan, via: "月令禄位" };
  }
  if (dayGan && monZhi && REN_ZHI[dayGan] === monZhi) {
    return { name: "阳刃格", tenGod: "劫", gan: YANG_REN_GAN[dayGan] || "", via: "月令刃位" };
  }

  const touStems = stemCellsExceptDay(four);
  const isBiJie = (node?: BaZiStemBranchNode) => {
    const r = shortRel(node);
    return r === "比" || r === "劫";
  };
  if (isBiJie(benqi)) {
    if (!SIKU[monZhi]) {
      return { name: "月劫格", tenGod: "劫", gan: benqi?.cell || "", via: "月令本气劫财(阴干无刃)", lujie: true };
    }
    const rest = monthCang.map((c, i) => ({ c, i })).filter((o) => o.i > 0 && !isBiJie(o.c));
    const tou = rest.find((o) => Boolean(o.c.cell && touStems.includes(o.c.cell)));
    const pick = tou || rest[0];
    if (pick) {
      const rel = shortRel(pick.c);
      return { name: GE_NAME[rel] || (rel ? `${rel}格` : "未定"), tenGod: rel, gan: pick.c.cell || "", via: tou ? "杂气透干" : "杂气暗藏" };
    }
  }

  return computeGejuByTou(four, monthCang, benqi);
}

function computeFuyiYongShen(
  four: BaZiFourColumns,
  wuxingStat: WuxingStrengthResult | null | undefined,
): YongShenSchool | null {
  const dayEl = getStemNode(four.day)?.element || "";
  if (!dayEl || !wuxingStat?.dayMaster) return null;
  const verdict = wuxingStat.dayMaster.verdict;
  const yin = GEN_BY[dayEl], bi = dayEl, shi = GEN[dayEl], cai = KE[dayEl], guan = KE_BY[dayEl];
  const uniq = (arr: string[]) => Array.from(new Set(arr)).map((e) => EL_LABEL[e] || e);
  let xi: string[] = [], ji: string[] = [], note = "";

  if (verdict === "身强") {
    xi = uniq([shi, cai, guan]);
    ji = uniq([yin, bi]);
    note = "身强宜泄耗克：喜食伤泄、财耗、官杀克；忌印生、比劫助。";
  } else if (verdict === "身弱") {
    xi = uniq([yin, bi]);
    ji = uniq([shi, cai, guan]);
    note = "身弱宜生扶：喜印生、比劫助；忌食伤泄、财耗、官杀克。";
  } else {
    xi = uniq([shi]);
    ji = [];
    note = "中和近衡：宜流通（食伤泄秀／通关），或从格局、调候定用。";
  }
  return { school: "扶抑派", verdict, xi, ji, note };
}

function computeTiaoHou(four: BaZiFourColumns): BaZiTiaoHouData | null {
  const dayGan = getStemNode(four.day)?.cell || "";
  const monthZhi = getBranchNode(four.month)?.cell || "";
  const row = TIAOHOU[dayGan];
  const yong = row?.[monthZhi];
  if (!yong) return null;
  return {
    school: "调候派",
    version: "速查版",
    climate: CLIMATE[monthZhi] || "",
    monthZhi,
    yong: yong.slice(),
    primary: yong[0],
  };
}

function computeGejuYong(four: BaZiFourColumns, geju: GejuItem | null): YongShenSchool | null {
  const dayEl = getStemNode(four.day)?.element || "";
  if (!geju?.tenGod || !dayEl) return null;
  const yin = GEN_BY[dayEl], bi = dayEl, shi = GEN[dayEl], cai = KE[dayEl], guan = KE_BY[dayEl];
  const MAP: Record<string, { xi: string[]; ji: string[]; note: string }> = {
    官: { xi: [cai, yin], ji: [shi], note: "正官格顺用：财生官、印护身；忌伤官见官、刑冲。" },
    杀: { xi: [shi, yin], ji: [cai], note: "七杀格逆用：食神制杀、印化杀；忌财党生杀攻身。" },
    财: { xi: [shi, guan], ji: [bi], note: "财格顺用：食伤生财、官护财；忌比劫夺财。" },
    才: { xi: [shi, guan], ji: [bi], note: "偏财格顺用：食伤生财、官护财；忌比劫夺财。" },
    印: { xi: [guan], ji: [cai], note: "正印格顺用：官杀生印；忌财坏印。" },
    枭: { xi: [cai], ji: [yin], note: "偏印格逆用：财制枭；忌枭夺食。" },
    食: { xi: [cai], ji: [yin], note: "食神格顺用：财泄食、身旺有气；忌枭印夺食。" },
    伤: { xi: [yin, cai], ji: [guan], note: "伤官格逆用：伤官配印、伤官生财；忌伤官见官。" },
    比: { xi: [guan, shi, cai], ji: [bi], note: "建禄格无格：另取官杀/食伤/财为用；忌比劫再成群。" },
    劫: { xi: [guan, shi], ji: [bi], note: "阳刃格逆用：官杀制刃、食伤泄秀；忌群刃无制。" },
  };
  const m = MAP[geju.tenGod];
  if (!m) return null;
  const xi = Array.from(new Set(m.xi)).map((e) => EL_LABEL[e] || e);
  const ji = Array.from(new Set(m.ji || [])).map((e) => EL_LABEL[e] || e).filter((l) => !xi.includes(l));
  return { school: "格局派", xi, ji, note: `${geju.name}·相神 ${xi.join("·")}。${m.note}` };
}

function computeChengBai(
  four: BaZiFourColumns,
  geju: GejuItem | null,
  gejuYong: YongShenSchool | null,
): ChengBaiResult | null {
  if (!geju?.tenGod) return null;
  const tou = (["year", "month", "time"] as const)
    .map((k) => getStemNode(four[k]) ?? null)
    .filter((s): s is BaZiStemBranchNode => Boolean(s && s.cell));
  const benqiEls = (["year", "month", "day", "time"] as const)
    .map((k) => four[k]?.stemInBranch?.[0]?.element || "")
    .filter(Boolean);
  const relOf = (s: BaZiStemBranchNode | null | undefined) => s?.relative || "";
  const CN2EL: Record<string, string> = { 木: "Wood", 火: "Fire", 土: "Earth", 金: "Metal", 水: "Water" };

  const breaks: { gan: string; el: string; why: string }[] = [];
  const g = GE_JI[geju.tenGod];
  if (g) {
    tou.forEach((s) => {
      if (g.rels.includes(relOf(s))) breaks.push({ gan: s.cell || "", el: s.element || "", why: g.why });
    });
  }
  if (geju.tenGod === "杀") {
    const caiTou = tou.filter((s) => relOf(s) === "财" || relOf(s) === "才");
    const hasShi = tou.some((s) => relOf(s) === "食" || relOf(s) === "伤");
    if (caiTou.length && !hasShi) {
      caiTou.forEach((s) =>
        breaks.push({ gan: s.cell || "", el: s.element || "", why: "财党生杀攻身（无食制）" }),
      );
    }
  }

  const monZhi = getBranchNode(four.month)?.cell || "";
  const others = (["year", "day", "time"] as const)
    .map((k) => getBranchNode(four[k])?.cell || "")
    .filter(Boolean);
  if (monZhi) {
    if (others.includes(ZHI_CHONG[monZhi])) {
      breaks.push({ gan: "", el: "", why: `月令${monZhi}逢冲` });
    } else if ((ZHI_XING[monZhi] || []).some((x) => others.includes(x))) {
      breaks.push({ gan: "", el: "", why: `月令${monZhi}逢刑` });
    }
  }

  const xiEls = (gejuYong?.xi || []).map((cn) => CN2EL[cn]).filter(Boolean);
  let xiang: BaZiXiangShen | null = null;
  tou.forEach((s) => {
    const el = s.element || "";
    if (!xiang && el && xiEls.includes(el)) xiang = { how: "透干", gan: s.cell || "", el: EL_LABEL[el] };
  });
  if (!xiang) {
    const hitEl = xiEls.find((e) => benqiEls.includes(e));
    if (hitEl) xiang = { how: "本气藏支", gan: "", el: EL_LABEL[hitEl] };
  }

  const allGans = (["year", "month", "day", "time"] as const)
    .map((k) => getStemNode(four[k])?.cell || "")
    .filter(Boolean);
  const rescues: string[] = [];
  breaks.forEach((b) => {
    if (!b.gan) return;
    if (allGans.some((x) => x !== b.gan && GAN_HE_PAIR[b.gan] === x)) {
      rescues.push(`${b.gan}被${GAN_HE_PAIR[b.gan]}合去`);
      return;
    }
    const keSrc = tou.find((s) => s.element && b.el && KE[s.element] === b.el && s.cell !== b.gan);
    if (keSrc && keSrc.element) rescues.push(`${keSrc.cell}(${EL_LABEL[keSrc.element]})克制${b.gan}`);
  });

  let verdict: "成格" | "破格" | "败中复成" | "待复核";
  let reason: string;
  if (breaks.length) {
    const whys = breaks.map((b) => b.why).join("、");
    if (rescues.length) {
      verdict = "败中复成";
      reason = `${whys}；幸 ${rescues.join("、")}，破而有救。`;
    } else {
      verdict = "破格";
      reason = `${whys}，忌神坏格无救。`;
    }
  } else if (xiang) {
    verdict = "成格";
    reason = `相神${xiang.el}${xiang.how}${xiang.gan ? `(${xiang.gan})` : ""}得力，格局有成。`;
  } else {
    verdict = "待复核";
    reason = "无明显破格忌神，然相神不透不藏、得力与否待参旺衰。";
  }

  return {
    verdict, reason, breaks: breaks.map((b) => b.why), rescues, xiang,
    note: "按透干十神/月令刑冲机械判定，会合牵制之细致变化请人工复核。",
  };
}

export function computeGejuYongShen(
  four: BaZiFourColumns | null | undefined,
  wuxingStat?: WuxingStrengthResult | null,
  opts?: { luRenGe?: LuRenGeMode },
): GejuYongShenResult | null {
  if (!four) return null;
  const geju = computeGeju(four, opts);
  const fuyi = computeFuyiYongShen(four, wuxingStat);
  const tiaohou = computeTiaoHou(four);
  const gejuYong = computeGejuYong(four, geju);
  const chengBai = computeChengBai(four, geju, gejuYong);
  const schools: YongShenSchool[] = [];
  if (fuyi) schools.push(fuyi);
  if (gejuYong) schools.push(gejuYong);
  if (tiaohou) {
    schools.push({
      school: "调候派", xi: tiaohou.yong, ji: [],
      note: `${tiaohou.climate}；${tiaohou.school}·${tiaohou.version}调候用神。调候以寒暖燥湿论急缓，本派不单列忌神。`,
    });
  }
  return { geju, chengBai, yongshen: fuyi, tiaohou, bianGe: null, zaGe: null, bingyao: null, tongguan: null, gejuYong, schools };
}

