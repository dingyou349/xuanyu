import { LUNAR_MONTH_NAMES } from "../../utils/lunarSolarUtils";
import type { ZiWeiEngineOptions } from "./ziweiOptions";
import {
  BOSI_12,
  BRANCHES,
  TAISUI_12,
  YEAR_TIANMA,
  branchIndex,
  ganzhiIndex,
  isYangBranch,
  mod,
  type ZiWeiHouseFull,
  type ZiWeiPatternResult,
  type ZiWeiStarDetail,
} from "./ziweiCalculationTables";

import starsMainJson from "./tables/ziweistarsmain.json";
import yearGanJson from "./tables/ziweiyeargan.json";
import yearZiJson from "./tables/ziweiyearzi.json";
import monthJson from "./tables/ziweimonth.json";
import timeZiJson from "./tables/ziweitimezi.json";
import huoLinJson from "./tables/ziweihuolin.json";
import jiangJson from "./tables/ziweijiang.json";
import xiaoXianJson from "./tables/ziweixiaoxian.json";

export interface PlaceZiweiStarsContext {
  houses: ZiWeiHouseFull[];
  ziweiIdx: number;
  tianfuIdx: number;
  lifeHouseIdx: number;
  bodyHouseIdx: number;
  yearGan: string;
  yearZi: string;
  yearZiIdx: number;
  yearPolarYang: boolean;
  calcMonth: number;
  lunarDay: number;
  timeBranch: string;
  isMale: boolean;
  isClockwise: boolean;
  engineOptions: ZiWeiEngineOptions;
  decorateStar: (name: string, houseBranch: string) => ZiWeiStarDetail;
}

/** 步骤 8–21：安十四主星、年干/年支/生月/生时/生日系星、火铃、旬空、博士/将前/岁前十二神、天伤天使与小限。 */
export function placeZiweiStars(ctx: PlaceZiweiStarsContext): Record<string, number> {
  const {
    houses, ziweiIdx, tianfuIdx, lifeHouseIdx, bodyHouseIdx,
    yearGan, yearZi, yearZiIdx, yearPolarYang, calcMonth, lunarDay,
    timeBranch, isMale, isClockwise, engineOptions, decorateStar,
  } = ctx;

  const starIndices: Record<string, number> = {};

  const pushTyped = (bIdx: number, type: number, starObj: ZiWeiStarDetail, starName: string) => {
    if (type === 1) houses[bIdx]!.starsAssist.push(starObj);
    else if (type === 2) houses[bIdx]!.starsEvil.push(starObj);
    else if (type === 4) houses[bIdx]!.starsOthersBad.push(starObj);
    else houses[bIdx]!.starsOthersGood.push(starObj);
    houses[bIdx]!.stars.push(starName);
  };

  // 8. 十四主星安星
  const northMain = starsMainJson.north as Record<string, number>;
  Object.entries(northMain).forEach(([starName, step]) => {
    const hIdx = mod(ziweiIdx + step, 12);
    houses[hIdx]!.starsMain.push(decorateStar(starName, BRANCHES[hIdx]!));
    houses[hIdx]!.stars.push(starName);
    starIndices[starName] = hIdx;
  });

  const southMain = starsMainJson.south as Record<string, number>;
  Object.entries(southMain).forEach(([starName, step]) => {
    const hIdx = mod(tianfuIdx + step, 12);
    houses[hIdx]!.starsMain.push(decorateStar(starName, BRANCHES[hIdx]!));
    houses[hIdx]!.stars.push(starName);
    starIndices[starName] = hIdx;
  });

  // 9. 年干系星
  const yearGanStars = yearGanJson as Record<string, { type: number; pos: Record<string, string> }>;
  Object.entries(yearGanStars).forEach(([starName, def]) => {
    const targetPos = def.pos[yearGan];
    if (!targetPos) return;
    if (targetPos.length === 2) {
      for (let b = 0; b < 2; b++) {
        const bChar = targetPos.charAt(b);
        const bIdx = branchIndex(bChar);
        const isFu = isYangBranch(bIdx) !== yearPolarYang;
        const fullName = isFu ? `副${starName}` : starName;
        pushTyped(bIdx, def.type, decorateStar(fullName, BRANCHES[bIdx]!), fullName);
        if (b === 0) starIndices[starName] = bIdx;
      }
    } else {
      const bIdx = branchIndex(targetPos);
      pushTyped(bIdx, def.type, decorateStar(starName, BRANCHES[bIdx]!), starName);
      starIndices[starName] = bIdx;
    }
  });

  // 10. 天才与天寿
  const tiancaiIdx = mod(lifeHouseIdx + yearZiIdx, 12);
  houses[tiancaiIdx]!.starsOthersGood.push(decorateStar("天才", BRANCHES[tiancaiIdx]!));
  houses[tiancaiIdx]!.stars.push("天才");
  starIndices["天才"] = tiancaiIdx;

  const tianshouIdx = mod(bodyHouseIdx + yearZiIdx, 12);
  houses[tianshouIdx]!.starsOthersGood.push(decorateStar("天寿", BRANCHES[tianshouIdx]!));
  houses[tianshouIdx]!.stars.push("天寿");
  starIndices["天寿"] = tianshouIdx;

  // 11. 年支系星
  const yearZiStars = yearZiJson as Record<string, { type: number; pos: Record<string, string> }>;
  Object.entries(yearZiStars).forEach(([starName, def]) => {
    if (starName === "年马" && engineOptions.tianmaBasis === "year") return;
    const targetPos = def.pos[yearZi];
    if (!targetPos) return;
    const bIdx = branchIndex(targetPos);
    pushTyped(bIdx, def.type, decorateStar(starName, BRANCHES[bIdx]!), starName);
    starIndices[starName] = bIdx;
  });

  // 12. 生月系星
  const monthName = LUNAR_MONTH_NAMES[mod(calcMonth - 1, 12)]!;
  const monthStars = monthJson as Record<string, { type: number; pos: Record<string, string> }>;
  Object.entries(monthStars).forEach(([starName, def]) => {
    if (starName === "天马" && engineOptions.tianmaBasis === "year") return;
    const targetPos = def.pos[monthName];
    if (!targetPos) return;
    const bIdx = branchIndex(targetPos);
    pushTyped(bIdx, def.type, decorateStar(starName, BRANCHES[bIdx]!), starName);
    starIndices[starName] = bIdx;
  });
  if (engineOptions.tianmaBasis === "year") {
    const tianmaBranch = YEAR_TIANMA[yearZi];
    if (tianmaBranch) {
      const bIdx = branchIndex(tianmaBranch);
      houses[bIdx]!.starsAssist.push(decorateStar("天马", BRANCHES[bIdx]!));
      houses[bIdx]!.stars.push("天马");
      starIndices["天马"] = bIdx;
    }
  }

  // 13. 生时系星
  const timeStars = timeZiJson as Record<string, { type: number; pos: Record<string, string> }>;
  Object.entries(timeStars).forEach(([starName, def]) => {
    const targetPos = def.pos[timeBranch];
    if (!targetPos) return;
    const bIdx = branchIndex(targetPos);
    pushTyped(bIdx, def.type, decorateStar(starName, BRANCHES[bIdx]!), starName);
    starIndices[starName] = bIdx;
  });

  // 14. 火星与铃星
  const triadMap: Record<string, string> = {
    寅: "寅午戌", 午: "寅午戌", 戌: "寅午戌",
    申: "申子辰", 子: "申子辰", 辰: "申子辰",
    巳: "巳酉丑", 酉: "巳酉丑", 丑: "巳酉丑",
    亥: "亥卯未", 卯: "亥卯未", 未: "亥卯未",
  };
  const triadKey = triadMap[yearZi] || "寅午戌";
  const hlTriad = (huoLinJson as Record<string, Record<string, Record<string, string>>>)[triadKey];
  if (hlTriad) {
    for (const starName of ["火星", "铃星"]) {
      const pos = hlTriad[starName]?.[timeBranch];
      if (pos) {
        const bIdx = branchIndex(pos);
        houses[bIdx]!.starsEvil.push(decorateStar(starName, BRANCHES[bIdx]!));
        houses[bIdx]!.stars.push(starName);
        starIndices[starName] = bIdx;
      }
    }
  }

  // 15. 生日系星 (三台/八座/恩光/天贵)
  if (starIndices["左辅"] != null) {
    const stIdx = mod(starIndices["左辅"] + lunarDay + 11, 12);
    houses[stIdx]!.starsOthersGood.push(decorateStar("三台", BRANCHES[stIdx]!));
    houses[stIdx]!.stars.push("三台");
  }
  if (starIndices["右弼"] != null) {
    const bzIdx = mod(starIndices["右弼"] - lunarDay + 37, 12);
    houses[bzIdx]!.starsOthersGood.push(decorateStar("八座", BRANCHES[bzIdx]!));
    houses[bzIdx]!.stars.push("八座");
  }
  if (starIndices["文昌"] != null) {
    const egIdx = mod(starIndices["文昌"] + lunarDay + 10, 12);
    houses[egIdx]!.starsOthersGood.push(decorateStar("恩光", BRANCHES[egIdx]!));
    houses[egIdx]!.stars.push("恩光");
  }
  if (starIndices["文曲"] != null) {
    const tgIdx = mod(starIndices["文曲"] + lunarDay + 10, 12);
    houses[tgIdx]!.starsOthersGood.push(decorateStar("天贵", BRANCHES[tgIdx]!));
    houses[tgIdx]!.stars.push("天贵");
  }

  // 16. 旬空
  const yGzIdx = ganzhiIndex(yearGan, yearZiIdx);
  const xunStart = mod(yGzIdx - (yGzIdx % 10), 12);
  const xunBranches = [mod(xunStart + 10, 12), mod(xunStart + 11, 12)];
  for (const bIdx of xunBranches) {
    const isFu = isYangBranch(bIdx) !== yearPolarYang;
    const name = isFu ? "副旬空" : "旬空";
    houses[bIdx]!.starsOthersBad.push(decorateStar(name, BRANCHES[bIdx]!));
    houses[bIdx]!.stars.push(name);
  }

  // 17. 博士十二神
  if (starIndices["禄存"] != null) {
    const lcIdx = starIndices["禄存"];
    BOSI_12.forEach((bName, i) => {
      const bIdx = isClockwise ? mod(lcIdx + i, 12) : mod(lcIdx - i, 12);
      houses[bIdx]!.starsSmall.push(decorateStar(bName, BRANCHES[bIdx]!));
      houses[bIdx]!.stars.push(bName);
    });
  }

  // 18. 将前十二神
  const jiangObj = (jiangJson as Record<string, Record<string, string>>)[triadKey];
  if (jiangObj) {
    Object.entries(jiangObj).forEach(([starName, pos]) => {
      const bIdx = branchIndex(pos);
      houses[bIdx]!.starsSmall.push(decorateStar(starName, BRANCHES[bIdx]!));
      houses[bIdx]!.stars.push(starName);
    });
  }

  // 19. 岁前十二神 (太岁)
  TAISUI_12.forEach((tName, i) => {
    const bIdx = mod(yearZiIdx + i, 12);
    houses[bIdx]!.starsSmall.push(decorateStar(tName, BRANCHES[bIdx]!));
    houses[bIdx]!.stars.push(tName);
  });

  // 20. 天伤与天使
  const tianshangIdx = mod(lifeHouseIdx - 7, 12);
  houses[tianshangIdx]!.starsOthersBad.push(decorateStar("天伤", BRANCHES[tianshangIdx]!));
  houses[tianshangIdx]!.stars.push("天伤");

  const tianshiIdx = mod(lifeHouseIdx - 5, 12);
  houses[tianshiIdx]!.starsOthersBad.push(decorateStar("天使", BRANCHES[tianshiIdx]!));
  houses[tianshiIdx]!.stars.push("天使");

  // 21. 小限 (1..100)
  const xxStartStr = (xiaoXianJson as Record<string, string>)[triadKey];
  if (xxStartStr) {
    const xxStart = branchIndex(xxStartStr);
    for (let age = 1; age <= 100; age++) {
      const k = (age - 1) % 12;
      const idx = isMale ? mod(xxStart + k, 12) : mod(xxStart - k, 12);
      houses[idx]!.smallDirection.push(age);
    }
  }

  return starIndices;
}

/** 步骤 23：格局自动识别。 */
export function detectZiweiPatterns(
  lifeHouseIdx: number,
  starIndices: Record<string, number>,
): ZiWeiPatternResult[] {
  const trineSet = new Set([
    lifeHouseIdx,
    mod(lifeHouseIdx + 4, 12),
    mod(lifeHouseIdx - 4, 12),
    mod(lifeHouseIdx + 6, 12),
  ]);

  const hasInMing = (s: string) => starIndices[s] === lifeHouseIdx;
  const hasInTrine = (s: string) => starIndices[s] != null && trineSet.has(starIndices[s]!);

  const patterns: ZiWeiPatternResult[] = [];
  if (hasInMing("紫微") && hasInMing("天府")) {
    patterns.push({
      name: "紫府同宫格",
      category: "吉格",
      duanyi: "紫微天府同临命垣，帝座得库，主一生富贵双全、福禄绵长。",
    });
  }
  if (hasInTrine("天府") && hasInTrine("天相")) {
    patterns.push({
      name: "府相朝垣格",
      category: "吉格",
      duanyi: "天府天相于三方来朝命垣，仓廪充盈，衣食丰足，一生平稳得贵。",
    });
  }
  if (hasInTrine("天机") && hasInTrine("太阴") && hasInTrine("天同") && hasInTrine("天梁")) {
    patterns.push({
      name: "机月同梁格",
      category: "吉格",
      duanyi: "天机太阴天同天梁会聚命垣三方，宜公门文教、计谋策划，安稳致贵。",
    });
  }
  if (
    (hasInMing("七杀") || hasInMing("破军") || hasInMing("贪狼")) &&
    hasInTrine("七杀") && hasInTrine("破军") && hasInTrine("贪狼")
  ) {
    patterns.push({
      name: "杀破狼格",
      category: "变动",
      duanyi: "七杀破军贪狼于三方会聚，主开创进取、敢为人先、大起大落之象。",
    });
  }
  if (hasInMing("太阳") && hasInMing("巨门")) {
    patterns.push({
      name: "巨日同宫格",
      category: "吉格",
      duanyi: "太阳巨门同临寅申宫守命，光芒破暗，主名扬四海、利于博达。",
    });
  }
  if (hasInTrine("禄存") && hasInTrine("天马")) {
    patterns.push({
      name: "禄马交驰格",
      category: "吉格",
      duanyi: "禄存天马同宫或三方拱照，主远方发财、经商遂意、动中得财。",
    });
  }
  return patterns;
}
