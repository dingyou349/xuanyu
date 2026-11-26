/**
 * 辅助菜单 · 八卦类象：原版数据与爻变口径的本地实现。
 *
 * 原版链路：前端 `components/gua/DoubleMeiyiGuaSym.js` 由上下两个三爻卦推出 16 个六爻串，
 * 向服务端 `astrostudycn` 的 `/gua/desc`（64 卦）与 `/gua/meiyi`（8 美易卦）取名取对象；
 * 而 `GuaHelper.getGua/getMeiyiGua` 只是对 `resources/gua/*.json`、`resources/meihuayi/*.json`
 * 建索引后取值——没有任何计算。移动端把这两批原版文件逐字节随包（`public/data/auxiliary/`），
 * 并在本地复刻同一套索引与爻变推导；数据里没有的段落不会出现，也不会生成任何类象。
 */
import { resolveAssetUrl } from "../../utils/assetPath";

export interface Gua64 {
  ord: number;
  name: string;
  guaname?: string;
  abrname: string;
  desc: string;
  /** 六爻，初爻在前 */
  yao: number[];
  卦辞?: string;
  爻辞?: string[];
  爻象?: string[];
  彖?: string;
  象?: string;
  文言?: string;
  url?: string;
  symbolize?: string[];
}

export interface MeiyiGua {
  ord: number;
  name: string;
  abrname: string;
  desc: string;
  /** 三爻，初爻在前 */
  yao: number[];
  /** 梅花易数分类类象（人物/身体/动物/物品/场所/天象/时间/数字/方位/干支/味/色） */
  梅易?: Record<string, string[]>;
  symbolize?: string[];
}

/** 原版 `GuaConst.Gua8`（名/别称/三爻，初爻在前）。 */
export const GUA8 = [
  { name: "乾", abrname: "天", value: [1, 1, 1] },
  { name: "兑", abrname: "泽", value: [1, 1, 0] },
  { name: "离", abrname: "火", value: [1, 0, 1] },
  { name: "震", abrname: "雷", value: [1, 0, 0] },
  { name: "巽", abrname: "风", value: [0, 1, 1] },
  { name: "坎", abrname: "水", value: [0, 1, 0] },
  { name: "艮", abrname: "山", value: [0, 0, 1] },
  { name: "坤", abrname: "地", value: [0, 0, 0] },
] as const;

/** 原版 `DoubleMeiyiGuaSym` 的卦型下拉：0 本卦 / 1 互卦 / 2-5 单卦配互卦 / 6 旁通卦 / 7 覆卦。 */
export const GUA_TYPES = [
  { value: 0, key: "gua64", label: (_up: string, _down: string) => "本卦" },
  { value: 1, key: "huGua", label: (_up: string, _down: string) => "互卦" },
  { value: 2, key: "up1Gua", label: (up: string, _down: string) => `${up}与上互卦` },
  { value: 3, key: "up2Gua", label: (up: string, _down: string) => `${up}与下互卦` },
  { value: 4, key: "down1Gua", label: (_up: string, down: string) => `${down}与上互卦` },
  { value: 5, key: "down2Gua", label: (_up: string, down: string) => `${down}与下互卦` },
  { value: 6, key: "tongGua", label: (_up: string, _down: string) => "旁通卦" },
  { value: 7, key: "fuGua", label: (_up: string, _down: string) => "覆卦" },
] as const;

/** 卦型 → 反卦字段名（原版 GuaSymDesc 按同一卦型取 Inverse 列）。 */
export const GUA_TYPE_INVERSE_KEY: Record<number, string> = {
  0: "gua64Inverse",
  1: "huGuaInverse",
  2: "up1GuaInverse",
  3: "up2GuaInverse",
  4: "down1GuaInverse",
  5: "down2GuaInverse",
  6: "tongGuaInverse",
  7: "fuGuaInverse",
};

export interface GuaYaoSet {
  gua64: number[];
  huGua: number[];
  up1Gua: number[];
  up2Gua: number[];
  down1Gua: number[];
  down2Gua: number[];
  tongGua: number[];
  fuGua: number[];
  gua64Inverse: number[];
  huGuaInverse: number[];
  up1GuaInverse: number[];
  up2GuaInverse: number[];
  down1GuaInverse: number[];
  down2GuaInverse: number[];
  tongGuaInverse: number[];
  fuGuaInverse: number[];
}

/**
 * 原版 `DoubleMeiyiGuaSym.requestGuaDesc` 的爻变推导（逐行同序）：
 * 由下卦、上卦的三爻推出本卦/互卦/上1/上2/下1/下2/旁通/覆卦及其反卦。
 */
export function deriveGuaYao(upyao: number[], downyao: number[]): GuaYaoSet {
  const huUpYao = [downyao[2], upyao[0], upyao[1]];
  const huDownYao = [downyao[1], downyao[2], upyao[0]];

  const orgyao = [downyao[0], downyao[1], downyao[2], upyao[0], upyao[1], upyao[2]];
  const huYao = [downyao[1], downyao[2], upyao[0], downyao[2], upyao[0], upyao[1]];
  const up1Yao = [downyao[2], upyao[0], upyao[1], upyao[0], upyao[1], upyao[2]];
  const up2Yao = [downyao[1], downyao[2], upyao[0], upyao[0], upyao[1], upyao[2]];
  const down1Yao = [downyao[0], downyao[1], downyao[2], downyao[2], upyao[0], upyao[1]];
  const down2Yao = [downyao[0], downyao[1], downyao[2], downyao[1], downyao[2], upyao[0]];
  const fuyao = [upyao[2], upyao[1], upyao[0], downyao[2], downyao[1], downyao[0]];
  const tongYao = orgyao.map((item) => (item === 1 ? 0 : 1));

  const orgyaoInverse = [upyao[0], upyao[1], upyao[2], downyao[0], downyao[1], downyao[2]];
  const huYaoInverse = [downyao[2], upyao[0], upyao[1], downyao[1], downyao[2], upyao[0]];
  const up1YaoInverse = [upyao[0], upyao[1], upyao[2], downyao[2], upyao[0], upyao[1]];
  const up2YaoInverse = [upyao[0], upyao[1], upyao[2], downyao[1], downyao[2], upyao[0]];
  const down1YaoInverse = [downyao[2], upyao[0], upyao[1], downyao[0], downyao[1], downyao[2]];
  const down2YaoInverse = [downyao[1], downyao[2], upyao[0], downyao[0], downyao[1], downyao[2]];
  const tongYaoInverse = [tongYao[3], tongYao[4], tongYao[5], tongYao[0], tongYao[1], tongYao[2]];
  const fuyaoInverse = [downyao[2], downyao[1], downyao[0], upyao[2], upyao[1], upyao[0]];

  return {
    gua64: orgyao,
    huGua: huYao,
    up1Gua: up1Yao,
    up2Gua: up2Yao,
    down1Gua: down1Yao,
    down2Gua: down2Yao,
    tongGua: tongYao,
    fuGua: fuyao,
    gua64Inverse: orgyaoInverse,
    huGuaInverse: huYaoInverse,
    up1GuaInverse: up1YaoInverse,
    up2GuaInverse: up2YaoInverse,
    down1GuaInverse: down1YaoInverse,
    down2GuaInverse: down2YaoInverse,
    tongGuaInverse: tongYaoInverse,
    fuGuaInverse: fuyaoInverse,
  };
}

/** 原版互卦的两个三爻串（走 `/gua/meiyi` 取美易卦）。 */
export function deriveHuTrigrams(upyao: number[], downyao: number[]): { huUp: string; huDown: string } {
  return {
    huUp: [downyao[2], upyao[0], upyao[1]].join(""),
    huDown: [downyao[1], downyao[2], upyao[0]].join(""),
  };
}

export interface GuaCatalog {
  /** 六爻串（如 "000000"）→ 卦 */
  byYao: Record<string, Gua64>;
  /** 卦名 / 别称 / 卦别称 → 卦（原版 GuaHelper 的四个键位） */
  byName: Record<string, Gua64>;
  /** 按 ord 排序 */
  list: Gua64[];
}

export interface MeiyiCatalog {
  byYao: Record<string, MeiyiGua>;
  byName: Record<string, MeiyiGua>;
  list: MeiyiGua[];
}

const GUA_FILES = Array.from({ length: 64 }, (_, i) => i.toString(2).padStart(6, "0"));
const MEIYI_FILES = Array.from({ length: 8 }, (_, i) => i.toString(2).padStart(3, "0"));

async function loadJson(path: string): Promise<any> {
  const res = await fetch(resolveAssetUrl(path));
  if (!res.ok) throw new Error(`卦象数据加载失败（${path}，HTTP ${res.status}）`);
  return res.json();
}

let guaCatalog: GuaCatalog | null = null;
let meiyiCatalog: MeiyiCatalog | null = null;

export async function loadGuaCatalog(): Promise<GuaCatalog> {
  if (guaCatalog) return guaCatalog;
  const entries = await Promise.all(
    GUA_FILES.map(async (key) => [key, (await loadJson(`data/auxiliary/gua/${key}.json`)) as Gua64] as const)
  );
  const byYao: Record<string, Gua64> = {};
  const byName: Record<string, Gua64> = {};
  for (const [key, gua] of entries) {
    if (!gua || typeof gua !== "object" || !Array.isArray(gua.yao)) {
      throw new Error(`卦象数据缺字段：gua/${key}.json`);
    }
    byYao[key] = gua;
    byName[gua.name] = gua;
    if (gua.abrname) byName[gua.abrname] = gua;
    if (gua.guaname) byName[gua.guaname] = gua;
  }
  guaCatalog = { byYao, byName, list: entries.map(([, gua]) => gua).sort((a, b) => a.ord - b.ord) };
  return guaCatalog;
}

export async function loadMeiyiCatalog(): Promise<MeiyiCatalog> {
  if (meiyiCatalog) return meiyiCatalog;
  const entries = await Promise.all(
    MEIYI_FILES.map(async (key) => [key, (await loadJson(`data/auxiliary/meihuayi/${key}.json`)) as MeiyiGua] as const)
  );
  const byYao: Record<string, MeiyiGua> = {};
  const byName: Record<string, MeiyiGua> = {};
  for (const [key, gua] of entries) {
    if (!gua || typeof gua !== "object" || !Array.isArray(gua.yao)) {
      throw new Error(`美易卦数据缺字段：meihuayi/${key}.json`);
    }
    byYao[key] = gua;
    byName[gua.name] = gua;
    if (gua.abrname) byName[gua.abrname] = gua;
  }
  meiyiCatalog = { byYao, byName, list: entries.map(([, gua]) => gua).sort((a, b) => a.ord - b.ord) };
  return meiyiCatalog;
}

/** 测试用：清空模块级缓存。 */
export function resetGuaCatalogs(): void {
  guaCatalog = null;
  meiyiCatalog = null;
}
