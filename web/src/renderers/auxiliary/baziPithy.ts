/**
 * 辅助菜单 · 八字规则：原版 `BaZiPithyHelper` 的静态断语表。
 *
 * 原版是服务端 `/common/pithy` → `BaZiPithyHelper.getPithy()`，实现就是读
 * `spacex/astrostudy/helper/bazipithy.json` 原样回吐——没有任何计算。移动端把同一份
 * 原版 JSON 逐字节随包（`public/data/auxiliary/bazipithy.json`），此处只做加载与排版，
 * 未移植段落一律不显示，不补造任何断语。
 */
import { resolveAssetUrl } from "../../utils/assetPath";

export interface BaziPithy {
  /** 天干与地支的三字诀（键为甲..癸、子..亥） */
  三字诀: Record<string, string>;
  /** 四字诀（键为甲..癸） */
  四字诀: Record<string, string>;
  /** 日柱纳音见大运地支 */
  纳音断运: Record<string, string>;
  /** 五行颠倒 */
  五行颠倒: Record<string, string[]>;
  /** 从格 */
  从格: Record<string, string[]>;
  /** 其余顶层段落（从儿格/格局/寒暖调侯/顺逆/清浊/…），值均为断语数组 */
  [section: string]: unknown;
}

/** 原版 BaziPithy 中单独渲染的段落（其余顶层段落统一走两行合排的列）。 */
export const PITHY_SPECIAL_SECTIONS = ["三字诀", "四字诀", "纳音断运", "五行颠倒", "从格"];

/** 原版 genCol 中按两行合排的段落。 */
const TWO_LINES_SECTIONS = ["子息", "格局", "顺逆", "清浊"];

export const PITHY_GAN: string[] = Array.from("甲乙丙丁戊己庚辛壬癸");
export const PITHY_ZI: string[] = Array.from("子丑寅卯辰巳午未申酉戌亥");

/**
 * 原版 `utils/helper.twoTextOneLine`：把数组按每行 n 条用「，」连接、行尾加「。」。
 * n 为 1 时原样返回。
 */
export function twoTextOneLine(ary: string[], howmanyLines?: number): string[] {
  const lines = howmanyLines || 2;
  if (lines === 1) return ary;
  const res: string[] = [];
  let txt = "";
  for (let i = 0; i < ary.length; i++) {
    if (i % lines === 0) {
      txt = ary[i];
      if (i === ary.length - 1) res.push(txt);
    } else if (i % lines === lines - 1) {
      txt = `${txt}，${ary[i]}。`;
      res.push(txt);
    } else {
      txt = `${txt}，${ary[i]}`;
    }
  }
  return res;
}

/** 原版 `genCol` 的行合并口径：子息/格局/顺逆/清浊 两行，其余一行。 */
export function pithySectionLines(section: string, value: string[]): string[] {
  return twoTextOneLine(value, TWO_LINES_SECTIONS.includes(section) ? 2 : 1);
}

let cached: BaziPithy | null = null;

export async function loadBaziPithy(): Promise<BaziPithy> {
  if (cached) return cached;
  const res = await fetch(resolveAssetUrl("data/auxiliary/bazipithy.json"));
  if (!res.ok) {
    throw new Error(`八字规则断语表加载失败（HTTP ${res.status}）`);
  }
  const data = (await res.json()) as BaziPithy;
  if (!data || typeof data !== "object" || !data["三字诀"]) {
    throw new Error("八字规则断语表格式不符（缺少三字诀段落）");
  }
  cached = data;
  return data;
}
