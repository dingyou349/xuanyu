import { DI_ZI, SI_HUA_MAP } from "./ziweiConstants";
import liuChangQuJson from "../../platform/ziwei/tables/ziweiliuchangqu.json";
import { childLimits as sourceChildLimits } from "../../ai/original/eastern/ziweiVerbatim/ziweiCore";
import {
  FLOW_JIANG_ORDER,
  FLOW_JIANG_START,
  FLOW_SUI_ORDER,
  KUI_YUE_POS,
  LU_CUN_POS,
  YI_MA_POS,
} from "./ziweiLuckTables";
import { asZiWeiChartLike, extractStarName, type ZiWeiHouseLike } from "./ziweiTypes";

interface LiuChangQuTable {
  流昌?: Record<string, string>;
  流曲?: Record<string, string>;
}

interface SourceChildLimitEntry {
  age: number;
  houseName: string;
  houseIndex: number;
}

const LIU_CHANG_QU = liuChangQuJson as unknown as LiuChangQuTable;

export function getLayerSihua(
  rawChart: unknown,
  gan?: string,
  activeSiHuaMap?: Record<string, readonly string[]>,
): { star: string; hua: string; houseIndex: number }[] {
  const res: { star: string; hua: string; houseIndex: number }[] = [];
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !gan) return res;
  const ganhua = activeSiHuaMap?.[gan] ?? SI_HUA_MAP[gan];
  if (!ganhua) return res;
  const huaNames = ["禄", "权", "科", "忌"];
  const houses = chart.houses || [];

  for (let hi = 0; hi < 4; hi++) {
    const starName = ganhua[hi];
    const hua = huaNames[hi];
    if (!starName) continue;
    let foundHouseIdx = -1;
    for (let i = 0; i < 12; i++) {
      const h = houses[i];
      if (!h) continue;
      const all = [...(h.starsMain || []), ...(h.starsAssist || [])];
      if (all.some((s) => extractStarName(s) === starName)) {
        foundHouseIdx = i;
        break;
      }
    }
    if (foundHouseIdx >= 0) {
      res.push({ star: starName, hua, houseIndex: foundHouseIdx });
    }
  }
  return res;
}

export function getFlowStars(gan?: string, zhi?: string): { name: string; zhi: string }[] {
  const out: { name: string; zhi: string }[] = [];
  if (!gan) return out;
  const lu = LU_CUN_POS[gan];
  if (lu) {
    out.push({ name: "流禄", zhi: lu });
    const li = DI_ZI.indexOf(lu);
    if (li >= 0) {
      out.push({ name: "流羊", zhi: DI_ZI[(li + 1) % 12] });
      out.push({ name: "流陀", zhi: DI_ZI[(li + 11) % 12] });
    }
  }
  const ky = KUI_YUE_POS[gan];
  if (ky) {
    out.push({ name: "流魁", zhi: ky.kui });
    out.push({ name: "流钺", zhi: ky.yue });
  }
  const chang = LIU_CHANG_QU["流昌"]?.[gan];
  const qu = LIU_CHANG_QU["流曲"]?.[gan];
  if (chang) out.push({ name: "流昌", zhi: chang });
  if (qu) out.push({ name: "流曲", zhi: qu });
  if (zhi) {
    const ym = YI_MA_POS[zhi];
    if (ym) out.push({ name: "流马", zhi: ym });
    const ziIdx = DI_ZI.indexOf(zhi);
    if (ziIdx >= 0) {
      // 卯起子逆数到流年支安红鸾，对冲为天喜
      const luanIdx = ((3 - ziIdx) % 12 + 12) % 12;
      out.push({ name: "流鸾", zhi: DI_ZI[luanIdx] });
      out.push({ name: "流喜", zhi: DI_ZI[(luanIdx + 6) % 12] });
    }
  }
  return out;
}

export function getFlowJiangSui(zhi?: string): { name: string; zhi: string; group: "jiang" | "sui" }[] {
  const out: { name: string; zhi: string; group: "jiang" | "sui" }[] = [];
  if (!zhi) return out;
  const jStart = DI_ZI.indexOf(FLOW_JIANG_START[zhi] || "");
  if (jStart >= 0) {
    for (let i = 0; i < 12; i++) {
      out.push({ name: "流" + FLOW_JIANG_ORDER[i], zhi: DI_ZI[(jStart + i) % 12], group: "jiang" });
    }
  }
  const ziIdx = DI_ZI.indexOf(zhi);
  if (ziIdx >= 0) {
    for (let i = 0; i < 12; i++) {
      out.push({ name: "流" + FLOW_SUI_ORDER[i], zhi: DI_ZI[(ziIdx + i) % 12], group: "sui" });
    }
  }
  return out;
}

export function collectSanhePalaces(
  rawChart: unknown,
  mingIdx: number,
): { runName: string; palaceName: string; ganZhi: string; houseIndex: number; stars: string[] }[] {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !chart.houses || typeof mingIdx !== "number" || mingIdx < 0) return [];
  const idx = ((mingIdx % 12) + 12) % 12;
  const caiboIdx = (idx + 8) % 12;
  const guanluIdx = (idx + 4) % 12;

  const buildOne = (runName: string, i: number) => {
    const h: ZiWeiHouseLike = chart.houses?.[i] || {};
    const stars = [...(h.starsMain || []), ...(h.starsAssist || [])]
      .map((s) => extractStarName(s))
      .filter(Boolean);
    return {
      runName,
      palaceName: h.name || "",
      ganZhi: h.ganzi || "",
      houseIndex: i,
      stars,
    };
  };

  return [buildOne("运财帛宫", caiboIdx), buildOne("运官禄宫", guanluIdx)];
}

// 童限计算
export function childLimits(
  rawChart: unknown,
): { id: string; top: string; sub: string; houseIndex: number }[] {
  const chart = asZiWeiChartLike(rawChart);
  if (!chart || !Array.isArray(chart.houses)) return [];
  const rawList = sourceChildLimits(
    Number(chart.wuxingJu),
    chart.lifeHouseIndex,
  ) as SourceChildLimitEntry[];
  return rawList.map((item) => {
    const house = chart.houses?.[item.houseIndex];
    return {
      id: `child-${item.age}`,
      top: `${item.age}岁`,
      sub: `${house?.name || item.houseName}(${house?.ganzi || ""})`,
      houseIndex: item.houseIndex,
    };
  });
}
