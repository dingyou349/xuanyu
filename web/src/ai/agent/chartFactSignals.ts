import { baziGenderLabel, baziRealResult } from "../../renderers/bazi/baziOriginalContext";
import type { Chart } from "../../types";
import { extractAstroSignal, extractGenericSignal } from "./chartFactSignalsExtra";

export { extractAstroSignal, extractGenericSignal };

export type WuXingKey = "wood" | "fire" | "earth" | "metal" | "water";
export type AstroElementKey = "fire" | "earth" | "air" | "water";

export interface BaziPillarMini {
  label: string;
  ganzi: string;
  stem: string;
  branch: string;
  stemEl: WuXingKey;
  branchEl: WuXingKey;
  relative?: string;
  naying?: string;
}

export interface ElementScoreBar {
  key: string;
  label: string;
  percent: number;
  tone: WuXingKey | AstroElementKey;
}

export interface BaziSignal {
  gender: string;
  pillars: BaziPillarMini[];
  dayMaster: string;
  dayMasterElement: string;
  strengthVerdict?: string;
  gejuName?: string;
  xiYong?: string;
  wuxingBars: ElementScoreBar[];
  currentDayun?: { ganzi: string; ageRange: string; relative?: string };
  currentYearGz?: string;
  dayunTimeline: Array<{ ganzi: string; ageLabel: string; isCurrent: boolean }>;
  summaryLine: string;
  dayunSummaryLine: string;
}

export interface ZiweiSihuaMini {
  hua: "禄" | "权" | "科" | "忌";
  star: string;
  palace: string;
}

export interface ZiweiSignal {
  juText: string;
  trueSolar?: string;
  lifePalaceName: string;
  lifeGanzi: string;
  lifeStars: string[];
  bodyPalaceName?: string;
  lifeMaster?: string;
  bodyMaster?: string;
  sihua: ZiweiSihuaMini[];
  patterns: string[];
  summaryLine: string;
}

export interface AstroBigThreeItem {
  role: "太阳" | "月亮" | "上升" | "中天";
  glyph: string;
  sign: string;
  degree: string;
  house?: string;
}

export interface AstroSignal {
  bigThree: AstroBigThreeItem[];
  elementBars: ElementScoreBar[];
  tightAspects: string[];
  summaryLine: string;
}

export interface GenericChip {
  label: string;
  value: string;
}

export interface GenericSignal {
  chips: GenericChip[];
  summaryLine: string;
}

const STEM_EL: Record<string, WuXingKey> = {
  甲: "wood", 乙: "wood", 丙: "fire", 丁: "fire", 戊: "earth",
  己: "earth", 庚: "metal", 辛: "metal", 壬: "water", 癸: "water",
};
const BRANCH_EL: Record<string, WuXingKey> = {
  寅: "wood", 卯: "wood", 巳: "fire", 午: "fire", 辰: "earth", 戌: "earth",
  丑: "earth", 未: "earth", 申: "metal", 酉: "metal", 亥: "water", 子: "water",
};
const EL_LABEL: Record<WuXingKey, string> = {
  wood: "木", fire: "火", earth: "土", metal: "金", water: "水",
};
const LABEL_TO_EL: Record<string, WuXingKey> = {
  木: "wood", 火: "fire", 土: "earth", 金: "metal", 水: "water",
};

const SIHUA_BY_YEAR_GAN: Record<string, [string, string, string, string]> = {
  甲: ["廉贞", "破军", "武曲", "太阳"], 乙: ["天机", "天梁", "紫微", "太阴"],
  丙: ["天同", "天机", "文昌", "廉贞"], 丁: ["太阴", "天同", "天机", "巨门"],
  戊: ["贪狼", "太阴", "右弼", "天机"], 己: ["武曲", "贪狼", "天梁", "文曲"],
  庚: ["太阳", "武曲", "太阴", "天同"], 辛: ["巨门", "太阳", "文曲", "文昌"],
  壬: ["天梁", "紫微", "左辅", "武曲"], 癸: ["破军", "巨门", "太阴", "贪狼"],
};

type JsonRecord = Record<string, unknown>;

function asRec(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : {};
}

function pillarGz(p: unknown): string {
  if (!p) return "";
  if (typeof p === "string") return p;
  const rec = asRec(p);
  const stem = typeof rec.stem === "string" ? rec.stem : String(asRec(rec.stem).cell || "");
  const branch = typeof rec.branch === "string" ? rec.branch : String(asRec(rec.branch).cell || "");
  return String(rec.ganzi || rec.ganZhi || `${stem}${branch}`).trim();
}

function currentYearGanzhi(year: number): string {
  const stems = "甲乙丙丁戊己庚辛壬癸";
  const branches = "子丑寅卯辰巳午未申酉戌亥";
  const idx = ((year - 4) % 60 + 60) % 60;
  return `${year}${stems[idx % 10]}${branches[idx % 12]}`;
}

export function extractBaziSignal(chart: Chart | null | undefined): BaziSignal | null {
  if (!chart || chart.kind !== "bazi") return null;
  const res = asRec(chart.result);
  const b = asRec(baziRealResult(res) || res);
  const four = asRec(b.fourColumns || b.fourPillars || b.pillars);
  const specs: Array<[string, string]> = [["year", "年柱"], ["month", "月柱"], ["day", "日柱"], ["time", "时柱"]];
  const pillars: BaziPillarMini[] = [];
  for (const [k, label] of specs) {
    const p = four[k];
    const pRec = asRec(p);
    const gz = pillarGz(p);
    if (gz.length < 2) continue;
    const stem = gz.charAt(0);
    const branch = gz.charAt(1);
    pillars.push({
      label,
      ganzi: gz,
      stem,
      branch,
      stemEl: STEM_EL[stem] || "earth",
      branchEl: BRANCH_EL[branch] || "earth",
      relative: k === "day" ? "日元" : String(asRec(pRec.stem).relative || pRec.relative || ""),
      naying: pRec.naying ? String(pRec.naying) : undefined,
    });
  }
  if (pillars.length === 0) return null;

  const dayPillar = pillars.find((p) => p.label === "日柱") || pillars[0]!;
  const dayElKey = STEM_EL[dayPillar.stem] || "earth";
  const dayMasterElement = EL_LABEL[dayElKey];
  const gender = baziGenderLabel((b.gender ?? res.gender) as string | number | undefined);

  const wuxingBars: ElementScoreBar[] = [];
  const wuxingStat = asRec(b.wuxingStat);
  const scores = Array.isArray(wuxingStat.scores) ? wuxingStat.scores : [];
  if (scores.length > 0) {
    for (const rawScore of scores) {
      const s = asRec(rawScore);
      const elKey = LABEL_TO_EL[String(s.label || "").charAt(0)] || "earth";
      wuxingBars.push({
        key: elKey,
        label: EL_LABEL[elKey],
        percent: Math.max(0, Math.min(100, Math.round(Number(s.percent) || 0))),
        tone: elKey,
      });
    }
  } else {
    const counts: Record<WuXingKey, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    for (const p of pillars) {
      counts[p.stemEl] += 1;
      counts[p.branchEl] += 1;
    }
    const total = Math.max(1, pillars.length * 2);
    (["wood", "fire", "earth", "metal", "water"] as WuXingKey[]).forEach((k) => {
      wuxingBars.push({ key: k, label: EL_LABEL[k], percent: Math.round((counts[k] / total) * 100), tone: k });
    });
  }

  const dayMasterNode = asRec(wuxingStat.dayMaster);
  const strengthVerdict = dayMasterNode.verdict ? String(dayMasterNode.verdict) : undefined;
  const gejuYongShen = asRec(b.gejuYongShen);
  const gejuName = asRec(gejuYongShen.geju).name ? String(asRec(gejuYongShen.geju).name) : undefined;
  const firstSchool = Array.isArray(gejuYongShen.schools) ? asRec(gejuYongShen.schools[0]) : null;
  const xiList = firstSchool && Array.isArray(firstSchool.xi) && firstSchool.xi.length ? firstSchool.xi.join("、") : "";
  const tiaohou = asRec(gejuYongShen.tiaohou).primary ? String(asRec(gejuYongShen.tiaohou).primary) : "";
  const xiYong = xiList ? `喜${xiList}` : tiaohou ? `调候${tiaohou}` : undefined;

  const nowYear = new Date().getFullYear();
  const dirs = Array.isArray(b.direction) ? b.direction : Array.isArray(b.dayun) ? b.dayun : [];
  let currentDayun: BaziSignal["currentDayun"];
  const dayunTimeline: BaziSignal["dayunTimeline"] = [];
  for (const rawDir of dirs.slice(0, 8)) {
    const d = asRec(rawDir);
    const gz = pillarGz(d.mainDirect) || pillarGz(d);
    if (!gz) continue;
    const startYear = Number.isInteger(d.startYear) ? Number(d.startYear) : null;
    const endYear = Number.isInteger(d.endYear) ? Number(d.endYear) : startYear !== null ? startYear + 9 : null;
    const isCur = startYear !== null && endYear !== null && nowYear >= startYear && nowYear <= endYear;
    const ageLabel = Number.isFinite(d.age) ? `${d.age}岁` : startYear !== null ? `${startYear}` : "";
    dayunTimeline.push({ ganzi: gz, ageLabel, isCurrent: isCur });
    if (isCur) {
      currentDayun = {
        ganzi: gz,
        ageRange: startYear !== null && endYear !== null ? `${startYear}–${endYear}` : ageLabel,
        relative: asRec(asRec(d.mainDirect).stem).relative ? String(asRec(asRec(d.mainDirect).stem).relative) : undefined,
      };
    }
  }
  if (!currentDayun && dayunTimeline.length > 0) {
    const first = dayunTimeline[0]!;
    currentDayun = { ganzi: first.ganzi, ageRange: first.ageLabel };
    first.isCurrent = true;
  }

  const gzLine = pillars.map((p) => p.ganzi).join(" · ");
  const currentYearGz = currentYearGanzhi(nowYear);
  const summaryParts = [
    `四柱 ${gzLine}`,
    `${dayPillar.stem}${dayMasterElement}日主${strengthVerdict ? `（${strengthVerdict}）` : ""}`,
    gejuName ? `${gejuName}` : "",
    xiYong || "",
  ].filter(Boolean);

  const dayunParts = [
    currentDayun ? `当前大运 ${currentDayun.ganzi}${currentDayun.relative ? `（${currentDayun.relative}）` : ""}${currentDayun.ageRange ? ` ${currentDayun.ageRange}` : ""}` : "",
    `今年流年 ${currentYearGz}`,
    b.directInfo ? String(b.directInfo) : "",
  ].filter(Boolean);

  return {
    gender,
    pillars,
    dayMaster: `${dayPillar.stem}${dayMasterElement}`,
    dayMasterElement,
    strengthVerdict,
    gejuName,
    xiYong,
    wuxingBars,
    currentDayun,
    currentYearGz,
    dayunTimeline: dayunTimeline.slice(0, 6),
    summaryLine: summaryParts.join(" · "),
    dayunSummaryLine: dayunParts.join(" · ") || `流年 ${currentYearGz} · 四柱 ${gzLine}`,
  };
}

export function extractZiweiSignal(chart: Chart | null | undefined): ZiweiSignal | null {
  if (!chart || chart.kind !== "ziwei") return null;
  const res = asRec(chart.result);
  const zw = asRec(res.chart || res.ziwei || res);
  const housesRaw = Array.isArray(zw.houses) ? zw.houses : Array.isArray(res.houses) ? res.houses : [];
  const houses = housesRaw.map(asRec);
  if (houses.length === 0) return null;

  const lifeIdx = typeof zw.lifeHouseIndex === "number" ? zw.lifeHouseIndex : houses.findIndex((h) => String(h.name || "").includes("命宫"));
  const lifeHouse = houses[lifeIdx >= 0 ? lifeIdx : 0] || asRec(res.lifePalace) || houses[0]!;
  const bodyIdx = typeof zw.bodyHouseIndex === "number" ? zw.bodyHouseIndex : houses.findIndex((h) => Boolean(h.isBody) || String(h.name || "").includes("身"));
  const bodyHouse = bodyIdx >= 0 ? houses[bodyIdx] : asRec(res.bodyPalace);

  const pickStars = (h: JsonRecord): string[] => {
    const raw = Array.isArray(h.majorStars) ? h.majorStars : Array.isArray(h.starsMain) ? h.starsMain : [];
    return raw
      .map((s: unknown) => {
        if (typeof s === "string") return s;
        const rec = asRec(s);
        const name = String(rec.name || rec.label || "").trim();
        const light = rec.brightness || rec.light || "";
        return name ? `${name}${light ? `(${light})` : ""}` : "";
      })
      .filter(Boolean);
  };

  const lifeStars = pickStars(lifeHouse);
  const yearField = asRec(zw.fourPillars).year;
  const yearGan = String(zw.yearGan || (typeof yearField === "string" ? yearField.charAt(0) : "") || "").trim();
  const sihuaStars = SIHUA_BY_YEAR_GAN[yearGan];
  const sihua: ZiweiSihuaMini[] = [];
  if (sihuaStars) {
    const huaLabels: Array<"禄" | "权" | "科" | "忌"> = ["禄", "权", "科", "忌"];
    sihuaStars.forEach((starName, idx) => {
      const hitHouse = houses.find((h) => {
        const all = [
          ...(Array.isArray(h.majorStars) ? h.majorStars : []),
          ...(Array.isArray(h.starsMain) ? h.starsMain : []),
          ...(Array.isArray(h.minorStars) ? h.minorStars : []),
          ...(Array.isArray(h.starsAssist) ? h.starsAssist : []),
          ...(Array.isArray(h.stars) ? h.stars : []),
        ];
        return all.some((s: unknown) => (typeof s === "string" ? s : String(asRec(s).name || asRec(s).label || "")) === starName);
      });
      sihua.push({
        hua: huaLabels[idx]!,
        star: starName,
        palace: String(hitHouse?.name || hitHouse?.label || "—").replace(/宫$/, ""),
      });
    });
  }

  const juText = String(zw.wuxingJuText || res.wuxingJuText || "").trim() || "紫微命局";
  const lifeMaster = zw.lifeMaster || res.lifeLord ? String(zw.lifeMaster || res.lifeLord) : undefined;
  const bodyMaster = zw.bodyMaster || res.bodyLord ? String(zw.bodyMaster || res.bodyLord) : undefined;
  const patterns = Array.isArray(zw.patterns)
    ? zw.patterns.map((p: unknown) => (typeof p === "string" ? p : String(asRec(p).name || asRec(p).title || ""))).filter(Boolean).slice(0, 3)
    : [];

  const sihuaStr = sihua.map((item) => `${item.hua}${item.star}(${item.palace})`).join(" ");
  const summaryParts = [
    juText,
    `命宫[${lifeHouse?.ganzi || ""}] ${lifeStars.length ? lifeStars.join("、") : "借对宫主星"}`,
    sihuaStr ? `四化 ${sihuaStr}` : "",
    lifeMaster ? `命主${lifeMaster}` : "",
  ].filter(Boolean);

  return {
    juText,
    trueSolar: zw.birth ? String(zw.birth) : undefined,
    lifePalaceName: String(lifeHouse?.name || "命宫"),
    lifeGanzi: String(lifeHouse?.ganzi || ""),
    lifeStars,
    bodyPalaceName: bodyHouse?.name ? String(bodyHouse.name) : undefined,
    lifeMaster,
    bodyMaster,
    sihua,
    patterns,
    summaryLine: summaryParts.join(" · "),
  };
}

export function formatRichFactSummary(chart: Chart | null | undefined, techniqueKey: string): string | null {
  if (!chart) return null;
  if (techniqueKey === "dayun" && chart.kind === "bazi") {
    return extractBaziSignal(chart)?.dayunSummaryLine ?? null;
  }
  if (chart.kind === "bazi") return extractBaziSignal(chart)?.summaryLine ?? null;
  if (chart.kind === "ziwei") return extractZiweiSignal(chart)?.summaryLine ?? null;
  if (chart.kind === "astrology" || chart.kind === "hellenastro") {
    return extractAstroSignal(chart)?.summaryLine ?? null;
  }
  return extractGenericSignal(chart, techniqueKey)?.summaryLine ?? null;
}

export function buildCrossSystemResonance(input: {
  bazi: BaziSignal | null;
  ziwei: ZiweiSignal | null;
  astro: AstroSignal | null;
}): string[] {
  const insights: string[] = [];
  const { bazi, ziwei, astro } = input;
  if (bazi && ziwei) {
    const topEl = [...bazi.wuxingBars].sort((a, b) => b.percent - a.percent)[0];
    const lifeStarText = ziwei.lifeStars.length ? ziwei.lifeStars.join("、") : "借对宫主星";
    insights.push(
      `东派双盘互参：八字${bazi.dayMaster}日主${bazi.strengthVerdict ? `（${bazi.strengthVerdict}）` : ""}${topEl ? `、五行${topEl.label}气最旺(${topEl.percent}%)` : ""}，呼应紫微${ziwei.juText}命宫「${lifeStarText}」。`,
    );
  }
  if (ziwei && ziwei.sihua.length >= 4) {
    const lu = ziwei.sihua[0]!;
    const ji = ziwei.sihua[3]!;
    insights.push(
      `四化能量坐标：化禄落「${lu.palace}宫(${lu.star})」为顺势增益点，化忌落「${ji.palace}宫(${ji.star})」为重点修炼宫位。`,
    );
  }
  if (astro && astro.bigThree.length >= 2) {
    const topAstroEl = [...astro.elementBars].sort((a, b) => b.percent - a.percent)[0];
    const big3 = astro.bigThree.slice(0, 3).map((i) => `${i.role}${i.sign}`).join(" / ");
    insights.push(
      `东西星历对照：西洋本命 ${big3}${topAstroEl && topAstroEl.percent > 0 ? `，星体偏重${topAstroEl.label}(${topAstroEl.percent}%)` : ""}${bazi?.xiYong ? `，可结合八字${bazi.xiYong}取象平衡` : ""}。`,
    );
  } else if (bazi?.currentDayun) {
    insights.push(
      `当下岁运节点：行「${bazi.currentDayun.ganzi}」大运${bazi.currentDayun.ageRange ? `（${bazi.currentDayun.ageRange}）` : ""}，逢「${bazi.currentYearGz}」流年，建议结合右盘大运流年细看动静。`,
    );
  }
  return insights.slice(0, 3);
}
