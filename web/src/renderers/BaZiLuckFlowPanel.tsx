import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback, startTransition } from "react";
import {fetchBaziNativeFlow,formatNativeFlowMonths,formatNativeFlowDays,formatNativeFlowHours} from "./baziNativeFlowBridge";
import type {NativeBaziFlowRow} from "./baziNativeFlowBridge";
import {addDisplayYears, displayYearDiff} from "../ai/original/eastern/dateStrSafe";

export const SixtyJiaZi = [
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

// 五行配色与映射（与 PC 版一致）
const GAN_ELEMENT: Record<string, string> = {
  甲: "wood", 乙: "wood",
  丙: "fire", 丁: "fire",
  戊: "earth", 己: "earth",
  庚: "metal", 辛: "metal",
  壬: "water", 癸: "water",
};

const ZHI_MAIN_STEM: Record<string, string> = {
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

// Flow months are loaded from the original-source Rust Jieqi calendar.

function mod(num: number, base: number): number {
  return ((num % base) + base) % base;
}

export function julianDayIndex(year: number, month: number, day: number): number {
  const ay = year < 0 ? year + 1 : year;
  const a = Math.floor((14 - month) / 12);
  const y = ay + 4800 - a;
  const m = month + 12 * a - 3;
  const isGreg = year > 1582 || (year === 1582 && (month > 10 || (month === 10 && day >= 15)));
  if (isGreg) {
    return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  }
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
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

export function getBaZiLuckList(baziResult: any, showXiaoyun = true, ageStyle?: "nominal" | "real"): any[] {
  const ageValue = (age: number) => baziAgeValue(age, ageStyle);
  if (!baziResult) return [];
  const res = baziResult?.bazi || baziResult || {};
  const dayStem =
    res?.fourColumns?.day?.stem?.cell ||
    baziResult?.fourColumns?.day?.stem?.cell ||
    res?.dayMaster?.stem ||
    (typeof res?.dayMaster === "string" ? res.dayMaster : "") ||
    "";
  const nongli = res?.nongli || baziResult?.nongli;
  const str = nongli?.date || nongli?.birth || nongli?.solarTime || nongli?.clockTime || "";
  let birthYear = 1990;
  const m = String(str).match(/^(\d{4})/);
  if (m) {
    const parsed = parseInt(m[1], 10);
    if (!isNaN(parsed)) birthYear = parsed;
  } else if (typeof nongli?.year === "number" && !isNaN(nongli.year)) {
    birthYear = nongli.year;
  }

  let dirs = Array.isArray(baziResult?.direction)
    ? baziResult.direction
    : Array.isArray(res?.direction)
    ? res.direction
    : [];

  // Never synthesize an eight-year fortune or ten-year natal history.
  // Original PC/Rust birth calendar must provide its actual direction.

  const items: any[] = [];

  // 小运: 必须有 smallDirection 且 showXiaoyun !== false (严格对齐 PC 星阙端)
  let smallDirs = Array.isArray(baziResult?.smallDirection)
    ? baziResult.smallDirection
    : Array.isArray(res?.smallDirection)
    ? res.smallDirection
    : [];

  // Missing source smallDirection means no verified child-luck overlay.

  if (dirs.length > 0 && smallDirs.length > 0 && showXiaoyun !== false) {
    const firstStart = Number(dirs[0].startYear) || birthYear;
    const firstAge = Math.max(1, (Number(dirs[0].age) || (firstStart - birthYear + 1)) - 1);
    // 原版 buildSmallYears：小运只覆盖出生年至起运前一年，绝不把整段 smallDirection 铺成流年。
    const count = Math.max(1, displayYearDiff(birthYear, firstStart) || 1);
    const smallItem = {
      id: "small",
      type: "small",
      top: `${birthYear}`,
      sub: `${ageValue(1)}-${ageValue(firstAge || 1)}岁`,
      ganzi: "小运",
      labelOnly: ["小", "运"],
      startYear: birthYear,
      age: 1,
      pillar: null,
      rawDirect: null,
      subYears: Array.from({ length: count }).map((_, idx) => {
        const displayYear = addDisplayYears(birthYear, idx);
        const sd = smallDirs[idx] ?? smallDirs.find((d: any) => Number(d?.year) === displayYear);
        const yr = Number(sd?.year ?? displayYear);
        if (!Number.isInteger(yr) || yr < 1) return null;
        const smallSrc = (sd && sd.direct) ? sd.direct : sd;
        const smallGz = smallSrc?.ganzi || (smallSrc ? `${smallSrc.stem?.cell || ""}${smallSrc.branch?.cell || ""}` : "") || "";
        const smallStem = smallSrc?.stem?.cell || (typeof smallSrc?.stem === "string" ? smallSrc.stem : "") || smallGz.charAt(0);
        const smallBranch = smallSrc?.branch?.cell || (typeof smallSrc?.branch === "string" ? smallSrc.branch : "") || smallGz.charAt(1);

        const trueYearSrc = sd?.yearGanzi;
        const trueYearGz = trueYearSrc?.ganzi || (typeof trueYearSrc === "string" ? trueYearSrc : "") || "";
        // If PC/Rust has no actual child luck or true calendar year pillar,
        // omit the row; never forge two GanZhi strings from year arithmetic.
        if(!smallGz||!trueYearGz)return null;
        const trueYearStem = trueYearSrc?.stem?.cell || (typeof trueYearSrc?.stem === "string" ? trueYearSrc.stem : "") || trueYearGz.charAt(0);
        const trueYearBranch = trueYearSrc?.branch?.cell || (typeof trueYearSrc?.branch === "string" ? trueYearSrc.branch : "") || trueYearGz.charAt(1);

        const smallPillar = {
          ganzi: smallGz,
          stem: smallStem,
          branch: smallBranch,
          stemRel: smallSrc?.stem?.relative || getRelation(dayStem, smallStem),
          branchRel: smallSrc?.branch?.relative || getRelation(dayStem, ZHI_MAIN_STEM[smallBranch]),
          naYin: smallSrc?.naying || NaYin[smallGz] || "",
          rawDirect: smallSrc || {
            ganzi: smallGz,
            stem: { cell: smallStem, relative: getRelation(dayStem, smallStem) },
            branch: { cell: smallBranch, relative: getRelation(dayStem, ZHI_MAIN_STEM[smallBranch]) },
            naying: NaYin[smallGz] || "",
          },
        };

        const liunianPillar = {
          ganzi: trueYearGz,
          stem: trueYearStem,
          branch: trueYearBranch,
          stemRel: trueYearSrc?.stem?.relative || getRelation(dayStem, trueYearStem),
          branchRel: trueYearSrc?.branch?.relative || getRelation(dayStem, ZHI_MAIN_STEM[trueYearBranch]),
          naYin: trueYearSrc?.naying || NaYin[trueYearGz] || "",
          rawDirect: trueYearSrc || {
            ganzi: trueYearGz,
            stem: { cell: trueYearStem, relative: getRelation(dayStem, trueYearStem) },
            branch: { cell: trueYearBranch, relative: getRelation(dayStem, ZHI_MAIN_STEM[trueYearBranch]) },
            naying: NaYin[trueYearGz] || "",
          },
        };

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
          rawDirect: smallSrc,
        };
      }).filter(Boolean),
    };
    if (smallItem.subYears.length > 0) items.push(smallItem);
  }

  dirs.forEach((dir: any, idx: number) => {
    const md = dir.mainDirect || dir;
    const gz = md.ganzi || md.ganZhi || "";
    const s = gz.charAt(0);
    const b = gz.charAt(1);
    const startYear = Number(dir.startYear);
    const age = Number(dir.age);
    if(!gz||!s||!b||!Number.isInteger(startYear)||!Number.isInteger(age)) return;

    const mainPillar = {
      ganzi: gz,
      stem: s,
      branch: b,
      stemRel: md.stem?.relative || getRelation(dayStem, s),
      branchRel: md.branch?.relative || getRelation(dayStem, ZHI_MAIN_STEM[b]),
      naYin: md.naying || NaYin[gz] || "",
      rawDirect: md,
    };

    const rawSubs = Array.isArray(dir.subDirect) ? dir.subDirect : [];
    const subYears = rawSubs.map((raw: any, yIdx: number) => {
      const currY = startYear + yIdx;
      const yGz = raw?.ganzi || "";
      const ys = raw?.stem?.cell || (typeof raw?.stem === "string" ? raw.stem : "") || yGz.charAt(0);
      const yb = raw?.branch?.cell || (typeof raw?.branch === "string" ? raw.branch : "") || yGz.charAt(1);

      const pillar = {
        ganzi: yGz,
        stem: ys,
        branch: yb,
        stemRel: raw?.stem?.relative || getRelation(dayStem, ys),
        branchRel: raw?.branch?.relative || getRelation(dayStem, ZHI_MAIN_STEM[yb]),
        naYin: raw?.naying || NaYin[yGz] || "",
        rawDirect: raw || {
          ganzi: yGz,
          stem: { cell: ys, relative: getRelation(dayStem, ys) },
          branch: { cell: yb, relative: getRelation(dayStem, ZHI_MAIN_STEM[yb]) },
          naying: NaYin[yGz] || "",
        },
      };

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

export interface FlowSelection {
  luckId: string;
  yearId: string;
  monthId: string;
  dayId: string;
  luckType: "small" | "direct" | string;
  luckStartYear: number | null;
  year: number | null;
  luckRaw?: any;
  yearRaw?: any;
  luckPillar: any;
  yearPillar: any;
  monthPillar?: any;
  dayPillar?: any;
}

export interface BaZiLuckFlowPanelProps {
  baziResult: any;
  selectedLuckIdx?: number;
  onSelectLuckIdx?: (idx: number) => void;
  selectedYearIdx?: number;
  onSelectYearIdx?: (idx: number) => void;
  selectedMonthIdx?: number;
  onSelectMonthIdx?: (idx: number) => void;
  selectedDayIdx?: number;
  onSelectDayIdx?: (idx: number) => void;
  onSelectionChange?: (selection: FlowSelection) => void;
  showXiaoyun?: boolean;
  ageStyle?: "nominal" | "real";
}

function initialMonthIndex(months:any[],now=new Date()):number {
  const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  if(!months.some(m=>m.year===now.getFullYear()))return 0;
  const index=months.findIndex((item,i)=>{
    const start=Date.UTC(item.year,(item.month||1)-1,item.day||1);
    const next=months[i+1];
    const end=next?Date.UTC(next.year,(next.month||1)-1,next.day||1):start+30*86400000;
    return today>=start&&today<end;
  });
  return index>=0?index:0;
}

function initialDayIndex(days:any[],now=new Date()):number {
  const index=days.findIndex(d=>d.year===now.getFullYear()&&d.month===now.getMonth()+1&&d.day===now.getDate());
  return index>=0?index:0;
}

function rememberFlowRows(cache: Map<string, NativeBaziFlowRow[]>, key: string, rows: NativeBaziFlowRow[] | null, limit: number) {
  if (!rows?.length) return;
  cache.delete(key);
  cache.set(key, rows);
  if (cache.size > limit) cache.delete(cache.keys().next().value!);
}

function useKeepSelectedFlowInView(
  groupRef: React.RefObject<HTMLElement | null>,
  rows: unknown[],
  selectedIdx: number,
) {
  useLayoutEffect(() => {
    const group = groupRef.current;
    const selected = group?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');
    if (!group || !selected || group.clientWidth <= 0) return;

    const groupRect = group.getBoundingClientRect();
    const selectedRect = selected.getBoundingClientRect();
    const left = groupRect.left + group.clientLeft;
    const right = left + group.clientWidth;
    if (selectedRect.left < left) {
      group.scrollLeft += selectedRect.left - left;
    } else if (selectedRect.right > right) {
      group.scrollLeft += selectedRect.right - right;
    }
  }, [groupRef, rows, selectedIdx]);
}

type FlowRailState = "loading" | "unavailable";

function FlowRailPlaceholder({ level, state, count, mini = false }: {
  level: string;
  state: FlowRailState;
  count: number;
  mini?: boolean;
}) {
  return (
    <div
      className={`flow-cards-scroll flow-rail-placeholder is-${state}`}
      role="status"
      aria-label={`${level}${state === "loading" ? "计算中" : "暂不可用"}`}
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={`flow-card-item flow-card-placeholder${mini ? " flow-card-mini" : ""}`} aria-hidden="true">
          <div className="card-top-info"><span className="flow-skeleton-ink">00/00</span></div>
          {!mini && <div className="card-age-info"><span className="flow-skeleton-ink">00/00</span></div>}
          <div className="card-ganzi-row"><span className="flow-skeleton-ink">甲子</span></div>
          <div className="card-rel-row"><span className="flow-skeleton-ink">甲</span></div>
          {!mini && <div className="card-nayin-foot"><span className="flow-skeleton-ink">甲子甲</span></div>}
        </div>
      ))}
    </div>
  );
}

export const BaZiLuckFlowPanel: React.FC<BaZiLuckFlowPanelProps> = React.memo(({
  baziResult,
  selectedLuckIdx: propSelectedLuckIdx,
  onSelectLuckIdx,
  selectedYearIdx: propSelectedYearIdx,
  onSelectYearIdx,
  selectedMonthIdx: propSelectedMonthIdx,
  onSelectMonthIdx,
  selectedDayIdx: propSelectedDayIdx,
  onSelectDayIdx,
  onSelectionChange,
  showXiaoyun = true,
  ageStyle = "nominal",
}) => {
  const dayStem = baziResult?.fourColumns?.day?.stem?.cell || "";
  const birthYear = useMemo(() => {
    const nongli = baziResult?.nongli;
    const str = nongli?.date || nongli?.birth || nongli?.solarTime || nongli?.clockTime || "";
    const m = String(str).match(/^(\d{4})/);
    if (m) {
      const parsed = parseInt(m[1], 10);
      if (!isNaN(parsed)) return parsed;
    }
    if (typeof nongli?.year === "number" && !isNaN(nongli.year)) return nongli.year;
    return 1990;
  }, [baziResult]);

  // 大运列表
  const luckList = useMemo(() => getBaZiLuckList(baziResult, showXiaoyun, ageStyle), [baziResult, showXiaoyun, ageStyle]);

  // 当前选中的大运 (支持受控与非受控)
  const [localLuckIdx, setLocalLuckIdx] = useState<number>(0);
  const selectedLuckIdx = propSelectedLuckIdx !== undefined ? propSelectedLuckIdx : localLuckIdx;
  const currentLuck = luckList[selectedLuckIdx] || luckList[0];

  // 当前选中的流年 (支持受控与非受控)
  const [localYearIdx, setLocalYearIdx] = useState<number>(0);
  const selectedYearIdx = propSelectedYearIdx !== undefined ? propSelectedYearIdx : localYearIdx;
  const yearList = currentLuck?.subYears || [];
  const currentYear = yearList[selectedYearIdx] || yearList[0];

  // 当前选中的流月 (支持受控与非受控)
  const [localMonthIdx, setLocalMonthIdx] = useState<number>(0);

  // 当前选中的流日 (支持受控与非受控)
  const [localDayIdx, setLocalDayIdx] = useState<number>(0);

  // 当前选中的流时（第五级；纯本地选择）
  const [localHourIdx, setLocalHourIdx] = useState<number>(0);
  const selectedHourIdx = localHourIdx;
  const luckGroupRef = useRef<HTMLDivElement>(null);
  const yearGroupRef = useRef<HTMLDivElement>(null);
  const monthGroupRef = useRef<HTMLDivElement>(null);
  const dayGroupRef = useRef<HTMLDivElement>(null);
  const hourGroupRef = useRef<HTMLDivElement>(null);
  const initialFlowApplied=useRef({chart:baziResult,month:false,day:false});

  const handleSelectLuck = useCallback((idx: number) => {
    if (onSelectLuckIdx) onSelectLuckIdx(idx);
    else setLocalLuckIdx(idx);

    if (onSelectYearIdx) onSelectYearIdx(0);
    else setLocalYearIdx(0);

    if (onSelectMonthIdx) onSelectMonthIdx(0);
    else setLocalMonthIdx(0);

    if (onSelectDayIdx) onSelectDayIdx(0);
    else setLocalDayIdx(0);
  }, [onSelectLuckIdx, onSelectYearIdx, onSelectMonthIdx, onSelectDayIdx]);

  const handleSelectYear = useCallback((idx: number) => {
    if (onSelectYearIdx) onSelectYearIdx(idx);
    else setLocalYearIdx(idx);

    if (onSelectMonthIdx) onSelectMonthIdx(0);
    else setLocalMonthIdx(0);

    if (onSelectDayIdx) onSelectDayIdx(0);
    else setLocalDayIdx(0);
  }, [onSelectYearIdx, onSelectMonthIdx, onSelectDayIdx]);

  const handleSelectMonth = useCallback((idx: number) => {
    if (onSelectMonthIdx) onSelectMonthIdx(idx);
    else setLocalMonthIdx(idx);

    if (onSelectDayIdx) onSelectDayIdx(0);
    else setLocalDayIdx(0);
  }, [onSelectMonthIdx, onSelectDayIdx]);

  const handleSelectDay = useCallback((idx: number) => {
    if (onSelectDayIdx) onSelectDayIdx(idx);
    else setLocalDayIdx(idx);
    setLocalHourIdx(0);
  }, [onSelectDayIdx]);

  // Real source lunar-javascript-derived Rust flows. No fabricated Jieqi
  // dates, assumed eight-year starting age, or synthesized daily Ganzhi.
  const sourceYear=Number(currentYear?.year);
  const sourceMonths:Array<NativeBaziFlowRow>|null=Array.isArray(currentYear?.rawDirect?.flowMonths)
    ?currentYear.rawDirect.flowMonths:null;
  const nativeMonthsKey=sourceYear+":"+dayStem+":"+(baziResult?.nongli?.clockTime||baziResult?.bazi?.nongli?.clockTime||"");
  const [loadedMonths,setLoadedMonths]=useState<{key:string;rows:NativeBaziFlowRow[]|null;error?:string}|null>(null);
  const [loadedDays,setLoadedDays]=useState<{key:string;rows:NativeBaziFlowRow[]|null;error?:string}|null>(null);
  const monthsCache=useRef(new Map<string,NativeBaziFlowRow[]>());
  const daysCache=useRef(new Map<string,NativeBaziFlowRow[]>());
  const hoursCache=useRef(new Map<string,NativeBaziFlowRow[]>());
  const birthClock=String(baziResult?.nongli?.clockTime||baziResult?.bazi?.nongli?.clockTime||"");
  useEffect(()=>{
    if(!currentYear||!Number.isInteger(sourceYear)||!dayStem||sourceMonths!==null||monthsCache.current.has(nativeMonthsKey))return;
    const matched=/^(\d{4})-(\d\d)-(\d\d)/.exec(birthClock);
    const birthParts=matched&&sourceYear===Number(matched[1])
      ?{year:Number(matched[1]),month:Number(matched[2]),day:Number(matched[3]),hour:0,minute:0,second:0}
      :undefined;
    let active=true;
    void fetchBaziNativeFlow("months",{year:sourceYear,dayGan:dayStem,birthParts})
      .then(rows=>{if(active){rememberFlowRows(monthsCache.current,nativeMonthsKey,rows,24);startTransition(()=>setLoadedMonths({key:nativeMonthsKey,rows}))}})
      .catch(e=>{if(active)setLoadedMonths({key:nativeMonthsKey,rows:null,error:String(e)})});
    return ()=>{active=false};
  },[sourceYear,dayStem,nativeMonthsKey,sourceMonths!==null,birthClock]);

  const monthList=useMemo(()=>{
    const rows=sourceMonths??monthsCache.current.get(nativeMonthsKey)??(loadedMonths?.key===nativeMonthsKey?loadedMonths.rows:null);
    return rows?formatNativeFlowMonths(rows):[];
  },[sourceMonths,loadedMonths,nativeMonthsKey]);
  // Resolve today's default before dependent day/hour calculations start.
  // Controlled selections remain authoritative.
  const selectingInitialMonth=initialFlowApplied.current.chart!==baziResult||!initialFlowApplied.current.month;
  const selectedMonthIdx=propSelectedMonthIdx!==undefined?propSelectedMonthIdx:
    selectingInitialMonth&&monthList.length?initialMonthIndex(monthList):localMonthIdx;
  const currentMonth=monthList[selectedMonthIdx]||monthList[0];

  const dayKey=currentMonth
    ?[currentMonth.year,currentMonth.month,currentMonth.day,dayStem].join("-"):"";
  useEffect(()=>{
    if(!currentMonth||!dayStem||!dayKey||daysCache.current.has(dayKey))return;
    const year=Number(currentMonth.year),month=Number(currentMonth.month);
    if(!Number.isInteger(year)||!Number.isInteger(month))return;
    // The Windows local month flow spans the following term. Load two
    // actual native Gregorian months to display 30 consecutive source days.
    const next=new Date(0);
    next.setUTCFullYear(year,month,1);
    next.setUTCHours(0,0,0,0);
    let active=true;
    void Promise.all([
      fetchBaziNativeFlow("days",{year,month,dayGan:dayStem}),
      next.getUTCFullYear()<=9999?fetchBaziNativeFlow("days",{
        year:next.getUTCFullYear(),month:next.getUTCMonth()+1,dayGan:dayStem
      }):Promise.resolve(null)
    ]).then(([first,second])=>{
      if(!active)return;
      if(!first){setLoadedDays({key:dayKey,rows:null});return;}
      const key=(r:NativeBaziFlowRow)=>r.year*10000+(r.month||0)*100+(r.day||0);
      const start=key(currentMonth);
      const ordered=[...first,...(second||[])].filter(row=>key(row)>=start).slice(0,30);
      rememberFlowRows(daysCache.current,dayKey,ordered,48);
      startTransition(()=>setLoadedDays({key:dayKey,rows:ordered}));
    }).catch(e=>{if(active)setLoadedDays({key:dayKey,rows:null,error:String(e)})});
    return ()=>{active=false};
  },[dayKey,dayStem]);
  const dayList=useMemo(()=>{
    const rows=daysCache.current.get(dayKey)??(loadedDays?.key===dayKey?loadedDays.rows:null);
    return rows?formatNativeFlowDays(rows):[];
  },[loadedDays,dayKey]);
  const selectingInitialDay=initialFlowApplied.current.chart!==baziResult||!initialFlowApplied.current.day;
  const selectedDayIdx=propSelectedDayIdx!==undefined?propSelectedDayIdx:
    selectingInitialDay&&dayList.length?initialDayIndex(dayList):localDayIdx;

  // 联动广播四级流盘选中状态 (严格对齐 PC 星阙端 BaZiLuckFlowPanel.js)
  useEffect(() => {
    if (!onSelectionChange) return;
    const isSmall = currentLuck?.type === "small";
    const luckPillar = (currentLuck && currentLuck.pillar)
      ? currentLuck.pillar
      : (isSmall && currentYear ? (currentYear.smallPillar || currentYear.pillar) : null);
    const yearPillar = currentYear
      ? ((isSmall && currentYear.liunianPillar) ? currentYear.liunianPillar : currentYear.pillar)
      : null;
    const dayItem = dayList[selectedDayIdx] || dayList[0];

    onSelectionChange({
      luckId: currentLuck?.id || "",
      yearId: currentYear?.id || "",
      monthId: currentMonth?.id || "",
      dayId: dayItem?.id || "",
      luckType: currentLuck?.type || "direct",
      luckStartYear: currentLuck?.startYear ?? null,
      year: currentYear?.year ?? null,
      luckRaw: currentLuck?.rawDirect,
      yearRaw: (isSmall || !(currentYear && currentYear.rawDirect)) ? null : currentYear.rawDirect,
      luckPillar,
      yearPillar,
      monthPillar: currentMonth,
      dayPillar: dayItem,
    });
  }, [onSelectionChange, currentLuck, currentYear, currentMonth, dayList, selectedDayIdx]);

  // 第五级：流时。选中流日后按真实时干支加载 12 时辰（浏览器源或 Rust 真源）。
  const currentDay = dayList[selectedDayIdx] || dayList[0];
  const hourKey = currentDay ? [currentDay.year, currentDay.month, currentDay.day, dayStem].join("-") : "";
  const [loadedHours, setLoadedHours] = useState<{ key: string; rows: NativeBaziFlowRow[] | null; error?: string } | null>(null);
  useEffect(() => {
    if (!currentDay || !dayStem || !hourKey || hoursCache.current.has(hourKey)) return;
    const year = Number(currentDay.year), month = Number(currentDay.month), day = Number(currentDay.day);
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return;
    let active = true;
    void fetchBaziNativeFlow("hours", { year, month, day, dayGan: dayStem })
      .then((rows) => { if (active) { rememberFlowRows(hoursCache.current, hourKey, rows, 64); startTransition(() => setLoadedHours({ key: hourKey, rows })); } })
      .catch((e) => { if (active) setLoadedHours({ key: hourKey, rows: null, error: String(e) }); });
    return () => { active = false; };
  }, [hourKey, dayStem, currentDay?.year, currentDay?.month, currentDay?.day]);
  const hourList = useMemo(() => {
    const rows = hoursCache.current.get(hourKey) ?? (loadedHours?.key === hourKey ? loadedHours.rows : null);
    return rows ? formatNativeFlowHours(rows) : [];
  }, [loadedHours, hourKey]);
  const currentHour = hourList[selectedHourIdx] || hourList[0];

  // Keep dependent rails in place while their real calendar data is pending.
  const monthState = monthList.length ? "ready" :
    sourceMonths !== null || !dayStem || loadedMonths?.key === nativeMonthsKey ? "unavailable" : "loading";
  const dayState = dayList.length ? "ready" : monthState === "loading" ? "loading" :
    !currentMonth || !dayStem || loadedDays?.key === dayKey ? "unavailable" : "loading";
  const hourState = hourList.length ? "ready" : dayState === "loading" ? "loading" :
    !currentDay || !dayStem || loadedHours?.key === hourKey ? "unavailable" : "loading";

  useKeepSelectedFlowInView(luckGroupRef, luckList, selectedLuckIdx);
  useKeepSelectedFlowInView(yearGroupRef, yearList, selectedYearIdx);
  useKeepSelectedFlowInView(monthGroupRef, monthList, selectedMonthIdx);
  useKeepSelectedFlowInView(dayGroupRef, dayList, selectedDayIdx);
  useKeepSelectedFlowInView(hourGroupRef, hourList, selectedHourIdx);

  // 原版 resetSelection：首次取到真实流月/流日后，选中「今天」所在流月与流日。
  // 用户之后切换大运/流年/流月时仍从首项起（与原版点击回调一致）。
  useEffect(() => {
    initialFlowApplied.current = { chart:baziResult,month:false,day:false };
  }, [baziResult]);
  useEffect(() => {
    if (!monthList.length || initialFlowApplied.current.month) return;
    initialFlowApplied.current.month = true;
    setLocalMonthIdx(initialMonthIndex(monthList));
  }, [monthList,baziResult]);
  useEffect(() => {
    if (!dayList.length || initialFlowApplied.current.day) return;
    initialFlowApplied.current.day = true;
    setLocalDayIdx(initialDayIndex(dayList));
  }, [dayList,baziResult]);


  // Keep unchanged option groups stable while the other flow levels update.
  const luckStrip = useMemo(() => (
    <>
      {/* Level 1: 大运 (DaYun) */}
      <div className="flow-level-strip level-dayun">
        <div className="level-label">
          <span>大运</span>
          <small>起运</small>
        </div>
        <RadioGroup ref={luckGroupRef} aria-label="大运" className="flow-cards-scroll" value={selectedLuckIdx} onValueChange={handleSelectLuck}>
          {luckList.map((item, idx) => {
            const isSelected = selectedLuckIdx === idx;
            const stemCol = item.stem ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[item.stem]] : undefined;
            const branchCol = item.branch ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[ZHI_MAIN_STEM[item.branch]]] : undefined;

            return (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value={idx}
                key={item.id}
                className={`flow-card-item ${isSelected ? "is-selected" : ""} ${item.labelOnly ? "is-label-only" : ""}`}
                onClick={() => { if (isSelected) handleSelectLuck(idx); }}
              >
                <div className="card-top-info">{item.top}</div>
                <div className="card-age-info">{item.sub}</div>
                {item.labelOnly ? (
                  <div className="card-label-only">
                    {item.labelOnly.map((line: string) => (
                      <b key={line}>{line}</b>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="card-ganzi-row">
                      <span className="card-stem" style={{ color: stemCol }}>{item.stem}</span>
                      <span className="card-branch" style={{ color: branchCol }}>{item.branch}</span>
                    </div>
                    <div className="card-rel-row">
                      <span>{item.stemRel}</span>
                      <span>{item.branchRel}</span>
                    </div>
                    <div className="card-nayin-foot">{item.naYin}</div>
                  </>
                )}
              </RadioGroupItem>
            );
          })}
        </RadioGroup>
      </div>

    </>
  ), [luckList, selectedLuckIdx, handleSelectLuck]);

  const yearStrip = useMemo(() => (
    <>
      {/* Level 2: 流年 (LiuNian) */}
      {yearList.length > 0 && (
        <div className="flow-level-strip level-liunian">
          <div className="level-label">
            <span>流年</span>
            <small>{currentLuck?.labelOnly ? currentLuck.labelOnly.join("") : currentLuck?.ganzi}所辖</small>
          </div>
          <RadioGroup ref={yearGroupRef} aria-label="流年" className="flow-cards-scroll" value={selectedYearIdx} onValueChange={handleSelectYear}>
            {yearList.map((item: any, idx: number) => {
              const isSelected = selectedYearIdx === idx;
              const stemCol = item.stem ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[item.stem]] : undefined;
              const branchCol = item.branch ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[ZHI_MAIN_STEM[item.branch]]] : undefined;

              return (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value={idx}
                  key={idx}
                  className={`flow-card-item ${isSelected ? "is-selected" : ""}`}
                  onClick={() => { if (isSelected) handleSelectYear(idx); }}
                >
                  <div className="card-top-info">{item.year}</div>
                  <div className="card-age-info">{baziAgeValue(item.age, ageStyle)}岁</div>
                  <div className="card-ganzi-row">
                    <span className="card-stem" style={{ color: stemCol }}>{item.stem}</span>
                    <span className="card-branch" style={{ color: branchCol }}>{item.branch}</span>
                  </div>
                  <div className="card-rel-row">
                    <span>{item.stemRel}</span>
                    <span>{item.branchRel}</span>
                  </div>
                  <div className="card-nayin-foot">{item.naYin}</div>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>
        </div>
      )}

    </>
  ), [yearList, currentLuck, selectedYearIdx, handleSelectYear, ageStyle]);

  const monthStrip = useMemo(() => (
    <>
      {/* Level 3: 流月 (LiuYue) */}
      {currentYear && (
        <div className="flow-level-strip level-liuyue">
          <div className="level-label">
            <span>流月</span>
            <small>{monthState === "loading" ? "计算中" : monthState === "unavailable" ? "暂不可用" : `${currentYear.year}节气`}</small>
          </div>
          {monthState === "ready" ? (
          <RadioGroup ref={monthGroupRef} aria-label="流月" className="flow-cards-scroll" value={selectedMonthIdx} onValueChange={handleSelectMonth}>
            {monthList.map((item: any, idx: number) => {
              const isSelected = selectedMonthIdx === idx;
              const stemCol = item.stem ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[item.stem]] : undefined;
              const branchCol = item.branch ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[ZHI_MAIN_STEM[item.branch]]] : undefined;

              return (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value={idx}
                  key={idx}
                  className={`flow-card-item ${isSelected ? "is-selected" : ""}`}
                  onClick={() => { if (isSelected) handleSelectMonth(idx); }}
                >
                  <div className="card-top-info">{item.term}</div>
                  <div className="card-age-info">{item.dateLabel}</div>
                  <div className="card-ganzi-row">
                    <span className="card-stem" style={{ color: stemCol }}>{item.stem}</span>
                    <span className="card-branch" style={{ color: branchCol }}>{item.branch}</span>
                  </div>
                  <div className="card-rel-row">
                    <span>{item.stemRel}</span>
                    <span>{item.branchRel}</span>
                  </div>
                  <div className="card-nayin-foot">{item.naYin}</div>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>
          ) : <FlowRailPlaceholder level="流月" state={monthState} count={12} />}
        </div>
      )}

    </>
  ), [monthList, currentYear, selectedMonthIdx, handleSelectMonth, monthState]);

  const dayStrip = useMemo(() => (
    <>
      {/* Level 4: 流日 (LiuRi) */}
      {currentYear && (
        <div className="flow-level-strip level-liuri">
          <div className="level-label">
            <span>流日</span>
            <small>{dayState === "loading" ? "计算中" : dayState === "unavailable" ? "暂不可用" : `${currentMonth?.term}日起`}</small>
          </div>
          {dayState === "ready" ? (
          <RadioGroup ref={dayGroupRef} aria-label="流日" className="flow-cards-scroll" value={selectedDayIdx} onValueChange={handleSelectDay}>
            {dayList.map((item: any, idx: number) => {
              const isSelected = selectedDayIdx === idx;
              const stemCol = item.stem ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[item.stem]] : undefined;
              const branchCol = item.branch ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[ZHI_MAIN_STEM[item.branch]]] : undefined;

              return (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value={idx}
                  key={idx}
                  className={`flow-card-item flow-card-mini ${isSelected ? "is-selected" : ""}`}
                  onClick={() => { if (isSelected) handleSelectDay(idx); }}
                >
                  <div className="card-top-info">{item.label}</div>
                  <div className="card-ganzi-row">
                    <span className="card-stem" style={{ color: stemCol }}>{item.stem}</span>
                    <span className="card-branch" style={{ color: branchCol }}>{item.branch}</span>
                  </div>
                  <div className="card-rel-row">
                    <span>{item.stemRel}</span>
                  </div>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>
          ) : <FlowRailPlaceholder level="流日" state={dayState} count={30} mini />}
        </div>
      )}

    </>
  ), [dayList, currentMonth, currentYear, selectedDayIdx, handleSelectDay, dayState]);

  const hourStrip = useMemo(() => (
    <>
      {/* Level 5: 流时 (LiuShi) */}
      {currentYear && (
        <div className="flow-level-strip level-liushi">
          <div className="level-label">
            <span>流时</span>
            <small>{hourState === "loading" ? "计算中" : hourState === "unavailable" ? "暂不可用" : `${currentDay?.label} 日`}</small>
          </div>
          {hourState === "ready" ? (
          <RadioGroup ref={hourGroupRef} aria-label="流时" className="flow-cards-scroll" value={selectedHourIdx} onValueChange={setLocalHourIdx}>
            {hourList.map((item: any, idx: number) => {
              const isSelected = selectedHourIdx === idx;
              const stemCol = item.stem ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[item.stem]] : undefined;
              const branchCol = item.branch ? BAZI_ELEMENT_COLORS[GAN_ELEMENT[ZHI_MAIN_STEM[item.branch]]] : undefined;
              return (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value={idx}
                  key={idx}
                  className={`flow-card-item flow-card-mini ${isSelected ? "is-selected" : ""}`}
                >
                  <div className="card-top-info">{item.label}</div>
                  <div className="card-ganzi-row">
                    <span className="card-stem" style={{ color: stemCol }}>{item.stem}</span>
                    <span className="card-branch" style={{ color: branchCol }}>{item.branch}</span>
                  </div>
                  <div className="card-rel-row">
                    <span>{item.stemRel}</span>
                  </div>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>
          ) : <FlowRailPlaceholder level="流时" state={hourState} count={12} mini />}
        </div>
      )}
    </>
  ), [hourList, currentDay, currentYear, selectedHourIdx, hourState]);

  if (!luckList.length) {
    return baziResult ? <section role="status" aria-label="八字流运真源状态">
      尚未取得原生大运与流年数据，不能按假设的八岁起运生成流盘。
    </section> : null;
  }

  return (
    <section className="bazi-luck-flow-interactive-panel" aria-label="八字五级流盘">
      <div className="flow-panel-header">
        <div className="flow-title-row">
          <h4>五级流盘 · 大运 × 流年 × 流月 × 流日 × 流时</h4>
        </div>
        <div className="flow-selection-summary" role="group" aria-label="当前流盘路径">
          <span>当前：</span>
          <span className="summary-pill luck-pill">
            {currentLuck ? (currentLuck.labelOnly ? `${currentLuck.top} ${currentLuck.labelOnly.join("")}` : `${currentLuck.top} ${currentLuck.ganzi}`) : ""}
          </span>
          <span className="summary-arrow">›</span>
          <span className="summary-pill year-pill">{currentYear ? `${currentYear.year}年 ${currentYear.ganzi}` : ""}</span>
          <span className="summary-arrow">›</span>
          <span className="summary-pill month-pill">{currentMonth ? `${currentMonth.term} ${currentMonth.ganzi}` : <span className="flow-summary-placeholder" aria-hidden="true" />}</span>
          <span className="summary-arrow">›</span>
          <span className="summary-pill day-pill">{currentDay ? `${currentDay.label} ${currentDay.ganzi}` : <span className="flow-summary-placeholder" aria-hidden="true" />}</span>
          {currentHour && <><span className="summary-arrow" aria-hidden="true">›</span>
            <span className="summary-pill hour-pill">{currentHour.label} {currentHour.ganzi}</span></>}
        </div>
      </div>

      {luckStrip}

      {yearStrip}

      {monthStrip}

      {dayStrip}

      {hourStrip}

    </section>
  );
});

export default BaZiLuckFlowPanel;
