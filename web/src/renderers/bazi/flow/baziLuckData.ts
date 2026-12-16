import { addDisplayYears, displayYearDiff } from "../../../ai/original/eastern/dateStrSafe";
import { julianDayIndex } from "../../shared/julianDay";
import {
  asBaZiResult,
  getBranchCell,
  getBranchNode,
  getStemCell,
  getStemNode,
  isRecord,
  type BaZiDirectionEntry,
  type BaZiFormattedDayRow,
  type BaZiFormattedMonthRow,
  type BaZiLuckListItem,
  type BaZiLuckPillar,
  type BaZiPillarNode,
  type BaZiResultInput,
  type BaZiSmallDirectionEntry,
  type BaZiYearFlowItem,
} from "../baziTypes";

export { julianDayIndex };

const SixtyJiaZi = [
  "甲子", "乙丑", "丙寅", "丁卯", "戊辰", "己巳", "庚午", "辛未", "壬申", "癸酉",
  "甲戌", "乙亥", "丙子", "丁丑", "戊寅", "己卯", "庚辰", "辛巳", "壬午", "癸未",
  "甲申", "乙酉", "丙戌", "丁亥", "戊子", "己丑", "庚寅", "辛卯", "壬辰", "癸巳",
  "甲午", "乙未", "丙申", "丁酉", "戊戌", "己亥", "庚子", "辛丑", "壬寅", "癸卯",
  "甲辰", "乙巳", "丙午", "丁未", "戊申", "己酉", "庚戌", "辛亥", "壬子", "癸丑",
  "甲寅", "乙卯", "丙辰", "丁巳", "戊午", "己未", "庚申", "辛酉", "壬戌", "癸亥",
];

export const NaYin: Record<string, string> = {
  "甲子": "海中金", "乙丑": "海中金", "丙寅": "炉中火", "丁卯": "炉中火", "戊辰": "大林木", "己巳": "大林木", "庚午": "路旁土", "辛未": "路旁土", "壬申": "剑锋金", "癸酉": "剑锋金",
  "甲戌": "山头火", "乙亥": "山头火", "丙子": "涧下水", "丁丑": "涧下水", "戊寅": "城头土", "己卯": "城头土", "庚辰": "白蜡金", "辛巳": "白蜡金", "壬午": "杨柳木", "癸未": "杨柳木",
  "甲申": "井泉水", "乙酉": "井泉水", "丙戌": "屋上土", "丁亥": "屋上土", "戊子": "霹雳火", "己丑": "霹雳火", "庚寅": "松柏木", "辛卯": "松柏木", "壬辰": "长流水", "癸巳": "长流水",
  "甲午": "砂中金", "乙未": "砂中金", "丙申": "山下火", "丁酉": "山下火", "戊戌": "平地木", "己亥": "平地木", "庚子": "壁上土", "辛丑": "壁上土", "壬寅": "金箔金", "癸卯": "金箔金",
  "甲辰": "覆灯火", "乙巳": "覆灯火", "丙午": "天河水", "丁未": "天河水", "戊申": "大驿土", "己酉": "大驿土", "庚戌": "钗钏金", "辛亥": "钗钏金", "壬子": "桑柘木", "癸丑": "桑柘木",
  "甲寅": "大溪水", "乙卯": "大溪水", "丙辰": "砂中土", "丁巳": "砂中土", "戊午": "天上火", "己未": "天上火", "庚申": "石榴木", "辛酉": "石榴木", "壬戌": "大海水", "癸亥": "大海水",
};

export const GAN_ELEMENT: Record<string, string> = {
  甲: "wood", 乙: "wood",
  丙: "fire", 丁: "fire",
  戊: "earth", 己: "earth",
  庚: "metal", 辛: "metal",
  壬: "water", 癸: "water",
};

export const ZHI_MAIN_STEM: Record<string, string> = {
  子: "癸", 丑: "己", 寅: "甲", 卯: "乙",
  辰: "戊", 巳: "丙", 午: "丁", 未: "己",
  申: "庚", 酉: "辛", 戌: "戊", 亥: "壬",
};

const YANG_GANS = new Set(["甲", "丙", "戊", "庚", "壬"]);

const ELEMENT_GENERATES: Record<string, string> = {
  wood: "fire", fire: "earth", earth: "metal", metal: "water", water: "wood",
};

const ELEMENT_CONTROLS: Record<string, string> = {
  wood: "earth", fire: "metal", earth: "water", metal: "wood", water: "fire",
};

export const BAZI_ELEMENT_COLORS: Record<string, string> = {
  wood: "var(--horosa-bazi-wood)",
  fire: "var(--horosa-bazi-fire)",
  earth: "var(--horosa-bazi-earth)",
  metal: "var(--horosa-bazi-metal)",
  water: "var(--horosa-bazi-water)",
};

export const EL_EN_TO_ZH: Record<string, string> = {
  wood: "木", fire: "火", earth: "土", metal: "金", water: "水",
};

function mod(num: number, base: number): number {
  return ((num % base) + base) % base;
}

const DAY_REF_INDEX = SixtyJiaZi.indexOf("壬辰");
const DAY_OFFSET = mod(DAY_REF_INDEX - julianDayIndex(2026, 5, 18), 60);

export function getDayGanzi(year: number, month: number, day: number): string {
  if (isNaN(year) || isNaN(month) || isNaN(day)) return "甲子";
  const jdn = julianDayIndex(year, month, day);
  const idx = mod(jdn + DAY_OFFSET, 60);
  return SixtyJiaZi[idx] || "甲子";
}

export function getRelation(dayStem: string, targetStem: string): string {
  if (!dayStem || !targetStem) return "";
  const me = GAN_ELEMENT[dayStem];
  const other = GAN_ELEMENT[targetStem];
  if (!me || !other) return "";
  const samePolarity = YANG_GANS.has(dayStem) === YANG_GANS.has(targetStem);
  if (me === other) return samePolarity ? "比" : "劫";
  if (ELEMENT_GENERATES[me] === other) return samePolarity ? "食" : "伤";
  if (ELEMENT_GENERATES[other] === me) return samePolarity ? "枭" : "印";
  if (ELEMENT_CONTROLS[me] === other) return samePolarity ? "才" : "财";
  if (ELEMENT_CONTROLS[other] === me) return samePolarity ? "杀" : "官";
  return "";
}

export const ZHI_CANG_GAN: Record<string, string[]> = {
  子: ["癸"],
  丑: ["己", "癸", "辛"],
  寅: ["甲", "丙", "戊"],
  卯: ["乙"],
  辰: ["戊", "乙", "癸"],
  巳: ["丙", "戊", "庚"],
  午: ["丁", "己"],
  未: ["己", "丁", "乙"],
  申: ["庚", "壬", "戊"],
  酉: ["辛"],
  戌: ["戊", "辛", "丁"],
  亥: ["壬", "甲"],
};

const ZHI_ORDER = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const STEM_ORDER = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

export function getXunEmpty(stem: string, branch: string): string {
  const sIdx = STEM_ORDER.indexOf(stem);
  const bIdx = ZHI_ORDER.indexOf(branch);
  if (sIdx === -1 || bIdx === -1) return "";
  const diff = ((bIdx - sIdx) % 12 + 12) % 12;
  const emptyMap: Record<number, string> = {
    0: "戌亥",
    10: "申酉",
    8: "午未",
    6: "辰巳",
    4: "寅卯",
    2: "子丑",
  };
  return emptyMap[diff] || "";
}

const CHANG_SHENG_START: Record<string, { start: number; forward: boolean }> = {
  甲: { start: 11, forward: true },
  丙: { start: 2, forward: true },
  戊: { start: 2, forward: true },
  庚: { start: 5, forward: true },
  壬: { start: 8, forward: true },
  乙: { start: 6, forward: false },
  丁: { start: 9, forward: false },
  己: { start: 9, forward: false },
  辛: { start: 0, forward: false },
  癸: { start: 3, forward: false },
};

const CHANG_SHENG_NAMES = [
  "长生", "沐浴", "冠带", "临官", "帝旺", "衰", "病", "死", "墓", "绝", "胎", "养",
];

/** Original Windows baziLunarLocal.js changShengOf/getSelfZuo.
 * 0=火土同(阴阳同序); 1=水土同(阴阳同序); 2/absent=阳顺阴逆.
 */
export function getChangSheng(dayStem: string, branch: string, phaseType?: number): string {
  const bIdx = ZHI_ORDER.indexOf(branch);
  if (bIdx === -1) return "";
  let stem = dayStem;
  if (phaseType === 0 || phaseType === 1) {
    const yinYangPair: Record<string, string> = {
      乙: "甲", 丁: "丙", 己: "戊", 辛: "庚", 癸: "壬",
    };
    stem = yinYangPair[dayStem] || dayStem;
  }
  const cfg = CHANG_SHENG_START[stem];
  if (!cfg) return "";
  // 水土同戊己的长生在申，顺行；其他干依原版三档。
  const start = phaseType === 1 && stem === "戊" ? 8 : cfg.start;
  const forward = phaseType === 0 || phaseType === 1 || cfg.forward;
  const step = forward
    ? ((bIdx - start) % 12 + 12) % 12
    : ((start - bIdx) % 12 + 12) % 12;
  return CHANG_SHENG_NAMES[step] || "";
}

export function baziAgeValue(age: unknown, style?: "nominal" | "real"): number {
  const n = Number(age);
  return style === "real" ? Math.max(0, n - 1) : n;
}

function buildLuckPillar(
  src: BaZiPillarNode | undefined,
  gz: string,
  stem: string,
  branch: string,
  dayStem: string,
): BaZiLuckPillar {
  const stemRel = getStemNode(src)?.relative || getRelation(dayStem, stem);
  const branchRel = getBranchNode(src)?.relative || getRelation(dayStem, ZHI_MAIN_STEM[branch]);
  const naYin = src?.naying || NaYin[gz] || "";
  return {
    ganzi: gz,
    stem,
    branch,
    stemRel,
    branchRel,
    naYin,
    rawDirect: src || {
      ganzi: gz,
      stem: { cell: stem, relative: stemRel },
      branch: { cell: branch, relative: branchRel },
      naying: naYin,
    },
  };
}

export function getBaZiLuckList(
  baziResult: BaZiResultInput,
  showXiaoyun = true,
  ageStyle?: "nominal" | "real",
): BaZiLuckListItem[] {
  const ageValue = (age: number) => baziAgeValue(age, ageStyle);
  if (!baziResult) return [];
  const rawObj = asBaZiResult(baziResult);
  const res = rawObj.bazi || rawObj;
  const dayMasterStem = typeof res.dayMaster === "string" ? res.dayMaster : res.dayMaster?.stem || "";
  const dayStem =
    getStemCell(res.fourColumns?.day) ||
    getStemCell(rawObj.fourColumns?.day) ||
    dayMasterStem ||
    "";
  const nongli = res.nongli || rawObj.nongli;
  const str = nongli?.date || nongli?.birth || nongli?.solarTime || nongli?.clockTime || "";
  let birthYear = 1990;
  const m = String(str).match(/^(\d{4})/);
  if (m) {
    const parsed = parseInt(m[1], 10);
    if (!isNaN(parsed)) birthYear = parsed;
  } else if (typeof nongli?.year === "number" && !isNaN(nongli.year)) {
    birthYear = nongli.year;
  }

  const dirs: BaZiDirectionEntry[] = Array.isArray(rawObj.direction)
    ? rawObj.direction
    : Array.isArray(res.direction)
    ? res.direction
    : [];

  const items: BaZiLuckListItem[] = [];

  const smallDirs: BaZiSmallDirectionEntry[] = Array.isArray(rawObj.smallDirection)
    ? rawObj.smallDirection
    : Array.isArray(res.smallDirection)
    ? res.smallDirection
    : [];

  if (dirs.length > 0 && smallDirs.length > 0 && showXiaoyun !== false) {
    const firstStart = Number(dirs[0].startYear) || birthYear;
    const firstAge = Math.max(1, (Number(dirs[0].age) || (firstStart - birthYear + 1)) - 1);
    const count = Math.max(1, displayYearDiff(birthYear, firstStart) || 1);
    const subYears = Array.from({ length: count })
      .map((_, idx): BaZiYearFlowItem | null => {
        const displayYear = addDisplayYears(birthYear, idx);
        const sd = smallDirs[idx] ?? smallDirs.find((d) => Number(d?.year) === displayYear);
        const yr = Number(sd?.year ?? displayYear);
        if (!Number.isInteger(yr) || yr < 1) return null;
        const smallSrc: BaZiPillarNode | undefined = sd?.direct ? sd.direct : (sd as BaZiPillarNode | undefined);
        const smallGz = smallSrc?.ganzi || `${getStemCell(smallSrc)}${getBranchCell(smallSrc)}`;
        const smallStem = getStemCell(smallSrc) || smallGz.charAt(0);
        const smallBranch = getBranchCell(smallSrc) || smallGz.charAt(1);

        const trueYearRaw = sd?.yearGanzi;
        const trueYearSrc = isRecord(trueYearRaw) ? (trueYearRaw as BaZiPillarNode) : undefined;
        const trueYearGz = trueYearSrc?.ganzi || (typeof trueYearRaw === "string" ? trueYearRaw : "");
        if (!smallGz || !trueYearGz) return null;
        const trueYearStem = getStemCell(trueYearSrc) || trueYearGz.charAt(0);
        const trueYearBranch = getBranchCell(trueYearSrc) || trueYearGz.charAt(1);

        const smallPillar = buildLuckPillar(smallSrc, smallGz, smallStem, smallBranch, dayStem);
        const liunianPillar = buildLuckPillar(trueYearSrc, trueYearGz, trueYearStem, trueYearBranch, dayStem);

        return {
          id: `small-year-${yr}`,
          year: yr,
          age: idx + 1,
          ganzi: smallGz,
          stem: smallStem,
          branch: smallBranch,
          stemRel: smallPillar.stemRel,
          branchRel: smallPillar.branchRel,
          naYin: smallPillar.naYin,
          pillar: smallPillar,
          smallPillar,
          liunianPillar,
          rawDirect: smallSrc || smallPillar.rawDirect,
        };
      })
      .filter((item): item is BaZiYearFlowItem => item !== null);

    if (subYears.length > 0) {
      items.push({
        id: "small",
        type: "small",
        top: `${birthYear}`,
        sub: `${ageValue(1)}-${ageValue(firstAge || 1)}岁`,
        ganzi: "小运",
        labelOnly: ["小", "运"],
        startYear: birthYear,
        age: 1,
        pillar: null,
        rawDirect: {},
        subYears,
      });
    }
  }

  dirs.forEach((dir, idx) => {
    const md: BaZiPillarNode = dir.mainDirect || (dir as BaZiPillarNode);
    const gz = md.ganzi || md.ganZhi || "";
    const s = gz.charAt(0);
    const b = gz.charAt(1);
    const startYear = Number(dir.startYear);
    const age = Number(dir.age);
    if (!gz || !s || !b || !Number.isInteger(startYear) || !Number.isInteger(age)) return;

    const mainPillar = buildLuckPillar(md, gz, s, b, dayStem);
    const rawSubs = Array.isArray(dir.subDirect) ? dir.subDirect : [];
    const subYears: BaZiYearFlowItem[] = rawSubs.map((raw, yIdx) => {
      const currY = startYear + yIdx;
      const yGz = raw?.ganzi || "";
      const ys = getStemCell(raw) || yGz.charAt(0);
      const yb = getBranchCell(raw) || yGz.charAt(1);
      const pillar = buildLuckPillar(raw, yGz, ys, yb, dayStem);

      return {
        id: `year-${currY}`,
        year: currY,
        age: age + yIdx,
        ganzi: yGz,
        stem: ys,
        branch: yb,
        stemRel: pillar.stemRel,
        branchRel: pillar.branchRel,
        naYin: pillar.naYin,
        pillar,
        smallPillar: pillar,
        liunianPillar: pillar,
        rawDirect: pillar.rawDirect,
      };
    });

    items.push({
      id: `direct-${idx}`,
      type: "direct",
      top: `${startYear}`,
      sub: `${ageValue(age)}岁`,
      ganzi: gz,
      stem: s,
      branch: b,
      stemRel: mainPillar.stemRel,
      branchRel: mainPillar.branchRel,
      naYin: mainPillar.naYin,
      startYear,
      age,
      pillar: mainPillar,
      rawDirect: md,
      subYears,
    });
  });

  return items;
}

export function initialMonthIndex(months: BaZiFormattedMonthRow[], now = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  if (!months.some((m) => m.year === now.getFullYear())) return 0;
  const index = months.findIndex((item, i) => {
    const start = Date.UTC(item.year, (item.month || 1) - 1, item.day || 1);
    const next = months[i + 1];
    const end = next ? Date.UTC(next.year, (next.month || 1) - 1, next.day || 1) : start + 30 * 86400000;
    return today >= start && today < end;
  });
  return index >= 0 ? index : 0;
}

export function initialDayIndex(days: BaZiFormattedDayRow[], now = new Date()): number {
  const index = days.findIndex(
    (d) => d.year === now.getFullYear() && d.month === now.getMonth() + 1 && d.day === now.getDate(),
  );
  return index >= 0 ? index : 0;
}
