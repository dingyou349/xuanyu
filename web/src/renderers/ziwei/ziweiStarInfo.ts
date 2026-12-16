/**
 * HOROSA · 紫微斗数星曜大典与悬浮视窗元数据
 * 汇聚十四正曜、八吉辅曜、六煞凶曜、吉煞杂曜及神煞诸星之五行、斗属、化气、司职、性情及落宫赋解。
 */

import { SI_HUA_COLORS } from "./ziweiConstants";
import { GODS_STAR_DICTIONARY } from "./ziweiStarInfoGods";
import { MAIN_STAR_DICTIONARY } from "./ziweiStarInfoMain";
import { MINOR_STAR_DICTIONARY } from "./ziweiStarInfoMinor";

export interface ZiWeiStarMeta {
  name: string;
  category: "main" | "assist" | "evil" | "minor_good" | "minor_bad" | "god";
  categoryZh: string;
  wuxing: string;
  dou: string;
  huaqi: string;
  zhu: string;
  nature: string;
  classicQuote?: string;
  brightnessNotes?: Record<string, string>;
  palaceImpact?: Record<string, string>;
}

const ZIWEI_STAR_DICTIONARY: Record<string, ZiWeiStarMeta> = {
  ...MAIN_STAR_DICTIONARY,
  ...MINOR_STAR_DICTIONARY,
  ...GODS_STAR_DICTIONARY,
};

/** 四化专业解说 */
const SIHUA_EXPLANATIONS: Record<
  string,
  { name: string; title: string; desc: string; toneColor: string }
> = {
  禄: {
    name: "化禄",
    title: "天赐财禄 · 缘起圆满",
    desc: "象征春季生发，主人缘佳和、求财顺畅、心宽体胖，拓展全新机遇。",
    toneColor: SI_HUA_COLORS["禄"].bg,
  },
  权: {
    name: "化权",
    title: "掌控威权 · 竞争开创",
    desc: "象征夏季壮大，主意志坚强、执掌实权、开创进取、技术精进与掌控力。",
    toneColor: SI_HUA_COLORS["权"].bg,
  },
  科: {
    name: "化科",
    title: "声名科甲 · 贵人解厄",
    desc: "象征秋季收成，主名望文誉、考学顺遂、温文有礼，善化解凶险危机。",
    toneColor: SI_HUA_COLORS["科"].bg,
  },
  忌: {
    name: "化忌",
    title: "执念牵挂 · 考验修省",
    desc: "象征冬季深藏，主责任沉重、操心牵挂、阻隔变动，宜守成修心以渡劫。",
    toneColor: SI_HUA_COLORS["忌"].bg,
  },
};

/**
 * 智能获取星曜完整悬浮元数据
 */
export function getZiWeiStarInfo(
  starName: string,
  houseName?: string,
  starlight?: string,
  sihuaBadges?: { type: string; isSelf?: boolean }[],
  luckHua?: { hua: string },
) {
  const base = ZIWEI_STAR_DICTIONARY[starName] || {
    name: starName,
    category: "god" as const,
    categoryZh: "紫微神煞曜",
    wuxing: "五行所属",
    dou: "中天神煞",
    huaqi: "化气司职",
    zhu: "吉凶主掌",
    nature: `【${starName}】为紫微斗数行运或生年神煞星曜，随宫位吉凶星曜组合协同引动吉凶能量。`,
  };

  // 庙旺说明
  let brightnessDesc = "";
  if (starlight && base.brightnessNotes?.[starlight]) {
    brightnessDesc = base.brightnessNotes[starlight];
  } else if (starlight) {
    if (starlight === "庙" || starlight === "旺") {
      brightnessDesc = "星曜光芒璀璨，吉力倍增，瑕疵自然消弭。";
    } else if (starlight === "得" || starlight === "利" || starlight === "平") {
      brightnessDesc = "星力中平，吉凶参半，随同宫吉凶辅曜转化。";
    } else if (starlight === "闲" || starlight === "陷") {
      brightnessDesc = "星曜失辉无力，容易显现负面情绪或辛劳波折。";
    }
  }

  // 宫位互动简评
  let palaceNote = "";
  if (houseName && base.palaceImpact?.[houseName]) {
    palaceNote = base.palaceImpact[houseName];
  } else if (houseName) {
    palaceNote = `入【${houseName}】，其${base.huaqi || "能量"}与该宫人事吉凶紧密呼应。`;
  }

  // 四化解说列表
  const sihuaList: { label: string; desc: string; isSelf?: boolean; isLuck?: boolean; color: string }[] = [];

  if (sihuaBadges && sihuaBadges.length > 0) {
    sihuaBadges.forEach((b) => {
      const exp = SIHUA_EXPLANATIONS[b.type];
      sihuaList.push({
        label: `${b.isSelf ? "自化" : "生年化"}${b.type}${b.isSelf ? " ↷" : ""}`,
        desc: `${exp?.desc || ""}${b.isSelf ? " 能量离心外泄，自我消释。" : " 天生禀赋，贯穿一生基调。"}`,
        isSelf: b.isSelf,
        color: exp?.toneColor || "var(--xy-gold)",
      });
    });
  }

  if (luckHua) {
    const exp = SIHUA_EXPLANATIONS[luckHua.hua];
    sihuaList.push({
      label: `运限化${luckHua.hua}`,
      desc: `当前行运限期内催化引动：${exp?.desc || ""}`,
      isLuck: true,
      color: exp?.toneColor || "var(--xy-warning)",
    });
  }

  return {
    ...base,
    currentStarlight: starlight,
    brightnessDesc,
    palaceNote,
    sihuaList,
  };
}
