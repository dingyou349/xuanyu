/**
 * Deterministic mapping from classical DianJi book categories (Simplified / Traditional)
 * to our 6 museum-grade antique silk/xuan-paper bookbinding cover textures.
 */

export type DianjiPlateKey =
  | "mingli"
  | "xingxiang"
  | "sanshi"
  | "yichan"
  | "kanyu"
  | "zeji";

export interface DianjiPlateSpec {
  key: DianjiPlateKey;
  src: string;
  label: string;
}

export const DIANJI_CATEGORY_PLATES: Readonly<Record<DianjiPlateKey, DianjiPlateSpec>> = {
  mingli: {
    key: "mingli",
    src: "/assets/editorial/dianji-mingli.webp",
    label: "靛青真丝绫罗",
  },
  xingxiang: {
    key: "xingxiang",
    src: "/assets/editorial/dianji-xingxiang.webp",
    label: "玄夜洒金宣纸",
  },
  sanshi: {
    key: "sanshi",
    src: "/assets/editorial/dianji-sanshi.webp",
    label: "墨青云雷麻布",
  },
  yichan: {
    key: "yichan",
    src: "/assets/editorial/dianji-yichan.webp",
    label: "古檀桑皮宣纸",
  },
  kanyu: {
    key: "kanyu",
    src: "/assets/editorial/dianji-kanyu.webp",
    label: "松石青黛绢帛",
  },
  zeji: {
    key: "zeji",
    src: "/assets/editorial/dianji-zeji.webp",
    label: "暗朱哑金织锦",
  },
};

export function resolveDianjiCategoryPlate(category?: string | null, seal?: string | null): DianjiPlateSpec {
  const hay = `${category || ""} ${seal || ""}`;
  if (/(奇门|奇門|六壬|太乙|三式|遁甲|金口|禽)/.test(hay)) {
    return DIANJI_CATEGORY_PLATES.sanshi;
  }
  if (/(星|紫微|斗数|斗數|七政|果老|天文|历算|曆算|占星|演禽)/.test(hay)) {
    return DIANJI_CATEGORY_PLATES.xingxiang;
  }
  if (/(风水|風水|堪舆|堪輿|地理|葬|相术|相術|宅|罗经|羅經)/.test(hay)) {
    return DIANJI_CATEGORY_PLATES.kanyu;
  }
  if (/(周易|易经|易經|六爻|纳甲|納甲|卜|筮|梅花|灵棋|靈棋|太玄|卦|占)/.test(hay)) {
    return DIANJI_CATEGORY_PLATES.yichan;
  }
  if (/(择吉|擇吉|通书|通書|历法|曆法|日课|日課|协纪|協紀|选择|選擇)/.test(hay)) {
    return DIANJI_CATEGORY_PLATES.zeji;
  }
  if (/(命理|子平|八字|四柱|禄命|祿命|渊海|淵海|滴天|三命)/.test(hay)) {
    return DIANJI_CATEGORY_PLATES.mingli;
  }
  return DIANJI_CATEGORY_PLATES.mingli;
}
