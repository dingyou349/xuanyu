import {
  DI_ZI,
  SI_HUA_NAMES,
  type ZiWeiChartData,
  type ZiWeiHouseData,
} from "./ziweiConstants";
import type { SiHuaTable } from "./ziweiDisplayOverrides";
import { getZiWeiStarInfo } from "./ziweiStarInfo";
import { getLayerSihua, houseName, type LuckSelection } from "./ziweiLuck";
import {
  MAIN_STAR_ARCHETYPE,
  PALACE_PLAIN_GUIDE,
  SIHUA_PLAIN_DESC,
} from "./ziweiPlainGuideData";

export {
  HIGH_FREQ_PLAIN_PALACES,
  PALACE_PLAIN_GUIDE,
  ZIWEI_MINI_GLOSSARY,
  ZIWEI_PLAIN_ASK_TOPICS,
  type PlainAskTopic,
} from "./ziweiPlainGuideData";

export interface LifePortraitSummary {
  lifeHouse: ZiWeiHouseData | null;
  bodyHouse: ZiWeiHouseData | null;
  borrowedFromOpposite: boolean;
  effectiveStars: { name: string; starlight?: string; keyword: string; plain: string }[];
  headline: string;
  bodyNote: string;
  wuxingJuText: string;
  lifeMaster: string;
  bodyMaster: string;
  natalSihuaCards: {
    hua: (typeof SI_HUA_NAMES)[number];
    star: string;
    palaceName: string;
    palaceDomain: string;
    ziIndex: number;
    title: string;
    tone: string;
    hint: string;
    summary: string;
  }[];
}

export function buildLifePortrait(
  chart: ZiWeiChartData,
  houseByZi: Map<number, ZiWeiHouseData>,
  birthYearGan: string,
  sihuaTable: SiHuaTable,
): LifePortraitSummary {
  let lifeZi = 0;
  let lifeHouse: ZiWeiHouseData | null = null;
  let bodyHouse: ZiWeiHouseData | null = null;

  for (const [zi, house] of houseByZi.entries()) {
    if (house.isLife) {
      lifeZi = zi;
      lifeHouse = house;
    }
    if (house.isBody) {
      bodyHouse = house;
    }
  }
  if (!lifeHouse) {
    lifeHouse = houseByZi.get(0) ?? chart.houses?.[0] ?? null;
  }

  let mainStars = lifeHouse?.starsMain || [];
  let borrowedFromOpposite = false;
  if (mainStars.length === 0) {
    const opp = houseByZi.get((lifeZi + 6) % 12);
    if (opp?.starsMain && opp.starsMain.length > 0) {
      mainStars = opp.starsMain;
      borrowedFromOpposite = true;
    }
  }

  const effectiveStars = mainStars.map((s) => {
    const arch = MAIN_STAR_ARCHETYPE[s.name] || {
      keyword: "核心星曜",
      plain: getZiWeiStarInfo(s.name, lifeHouse?.name || "命宫", s.starlight).nature,
    };
    return {
      name: s.name,
      starlight: s.starlight,
      keyword: arch.keyword,
      plain: arch.plain,
    };
  });

  const starTitle = effectiveStars.map((s) => s.name).join("·");
  const headline = effectiveStars.length > 0
    ? borrowedFromOpposite
      ? `命宫空宫借对宫【${starTitle}】坐照：外柔内韧，环境适配力强`
      : `【${starTitle}】坐命：${effectiveStars.map((s) => s.keyword).join(" × ")}`
    : "命宫清净自在，重三方辅曜合力";

  const bodyNote = bodyHouse
    ? bodyHouse.isLife
      ? "命身同宫：主见明确、言行一致，后天人生重心与先天本性高度合一。"
      : `身宫落【${bodyHouse.name}】：约 30 岁后人生精力与成就重心会明显向「${PALACE_PLAIN_GUIDE[bodyHouse.name]?.domain || bodyHouse.name}」倾斜。`
    : "结合大限行运观察后天发力重心。";

  const row = sihuaTable[birthYearGan] || [];
  const natalSihuaCards: LifePortraitSummary["natalSihuaCards"] = [];
  SI_HUA_NAMES.forEach((hua, idx) => {
    const starName = row[idx];
    if (!starName) return;
    let foundZi = -1;
    let foundPalace = "命盘";
    for (const [zi, house] of houseByZi.entries()) {
      const all = [...(house.starsMain || []), ...(house.starsAssist || [])];
      if (all.some((st) => st.name === starName)) {
        foundZi = zi;
        foundPalace = house.name;
        break;
      }
    }
    const meta = SIHUA_PLAIN_DESC[hua];
    const palaceDomain = PALACE_PLAIN_GUIDE[foundPalace]?.domain || foundPalace;
    natalSihuaCards.push({
      hua,
      star: starName,
      palaceName: foundPalace,
      palaceDomain,
      ziIndex: foundZi >= 0 ? foundZi : lifeZi,
      title: meta.title,
      tone: meta.tone,
      hint: meta.hint,
      summary: `${starName}化${hua}落【${foundPalace}】（${palaceDomain}）：${meta.hint}`,
    });
  });

  return {
    lifeHouse,
    bodyHouse,
    borrowedFromOpposite,
    effectiveStars,
    headline,
    bodyNote,
    wuxingJuText: chart.wuxingJuText || "五行局",
    lifeMaster: chart.lifeMaster || "—",
    bodyMaster: chart.bodyMaster || "—",
    natalSihuaCards,
  };
}

export interface PlainLuckHighlight {
  hua: string;
  star: string;
  palaceName: string;
  ziIndex: number;
  layer: string;
  kind: "opportunity" | "caution";
  tip: string;
}

export interface PlainLuckOverview {
  daxianTitle: string;
  daxianDesc: string;
  liunianTitle: string;
  liunianDesc: string;
  highlights: PlainLuckHighlight[];
  hasActiveLuck: boolean;
}

function resolveZiIndexFromHouseIdx(chart: ZiWeiChartData, houseIndex: number): number {
  const h = chart?.houses?.[houseIndex];
  const ziChar = h?.ganzi?.slice(-1);
  const zIdx = ziChar ? DI_ZI.indexOf(ziChar) : -1;
  return zIdx >= 0 ? zIdx : Math.max(0, houseIndex % 12);
}

export function buildPlainLuckOverview(
  chart: ZiWeiChartData,
  luckSel: LuckSelection,
  sihuaTable?: Record<string, readonly string[]>,
): PlainLuckOverview {
  const dx = luckSel.daxian;
  const ln = luckSel.liunian;

  if (!dx && !ln) {
    return {
      daxianTitle: "尚未选中大限",
      daxianDesc: "点击下方「一键对齐今年流年」按钮，即可定位你当前所处的十年大限与今年流年。",
      liunianTitle: "等待定位今年流年",
      liunianDesc: "定位后将自动为你拆解今年「顺势机会位」与「稳妥留心位」，点击即可直跳盘面宫位。",
      highlights: [],
      hasActiveLuck: false,
    };
  }

  const dxPalace = dx ? houseName(chart, dx.mingIndex, true) : "";
  const dxDomain = PALACE_PLAIN_GUIDE[dxPalace]?.domain || dxPalace;
  const daxianTitle = dx
    ? `${dx.start}~${dx.end}岁 · ${dx.ganzi}大限（大命落${dxPalace}）`
    : "未选大限";
  const daxianDesc = dx
    ? `这十年人生主舞台落在你的本命【${dxPalace}】（${dxDomain}），相关事务会成为十年内的核心主线。`
    : "请先选择十年大限。";

  const lnPalace = ln ? houseName(chart, ln.mingIndex, true) : "";
  const lnDomain = PALACE_PLAIN_GUIDE[lnPalace]?.domain || lnPalace;
  const liunianTitle = ln
    ? `${ln.year}年（${ln.age}虚岁）· ${ln.ganzi}流年（流命落${lnPalace}）`
    : "点击流年即可聚焦年度重点";
  const liunianDesc = ln
    ? `今年年度焦点叠加在本命【${lnPalace}】（${lnDomain}），适合顺应这一宫位议题做好节奏安排。`
    : "在盘下运限条或「专业运限」中选择具体年份查看当年四化引动。";

  const highlights: PlainLuckHighlight[] = [];
  const pushLayer = (layerLabel: string, gan?: string) => {
    if (!gan) return;
    const list = getLayerSihua(chart, gan, sihuaTable) || [];
    for (const item of list) {
      const pName = houseName(chart, item.houseIndex, true);
      const ziIndex = resolveZiIndexFromHouseIdx(chart, item.houseIndex);
      const kind: "opportunity" | "caution" = item.hua === "忌" ? "caution" : "opportunity";
      const tip =
        item.hua === "禄"
          ? `机会增益位：利于在【${pName}】相关事务上积极拓展、争取资源。`
          : item.hua === "权"
            ? `主动突破位：适合在【${pName}】主动发力、确立话语权与实绩。`
            : item.hua === "科"
              ? `贵人缓冲位：【${pName}】易得口碑、考运或长辈贵人襄助。`
              : `稳妥留心位：【${pName}】事务宜求稳留余地、提前做好风控与沟通。`;
      highlights.push({
        hua: item.hua,
        star: item.star,
        palaceName: pName,
        ziIndex,
        layer: layerLabel,
        kind,
        tip,
      });
    }
  };

  if (ln) pushLayer("今年流年", ln.gan);
  else if (dx) pushLayer("当前大限", dx.gan);

  return {
    daxianTitle,
    daxianDesc,
    liunianTitle,
    liunianDesc,
    highlights,
    hasActiveLuck: true,
  };
}
