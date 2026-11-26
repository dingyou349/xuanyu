import { CHANGSHENG_START, CHANGSHENG_START_ALT, DIZHI, GAN_WUXING, TIANGAN, ZHI_YINYANG } from "../../platform/liuyao/LiuYaoConst.js";

const FOUR_STAGES = new Set(["长生", "帝旺", "墓", "绝"]);
const LU: Record<string, string> = { 甲: "寅", 乙: "卯", 丙: "巳", 丁: "午", 戊: "巳", 己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子" };
const YIMA: Record<string, string> = { 寅: "申", 申: "寅", 巳: "亥", 亥: "巳", 子: "寅", 午: "申", 卯: "巳", 酉: "亥", 辰: "寅", 戌: "申", 丑: "亥", 未: "巳" };

/** 长生用法是显示口径：引擎与结构化快照仍保留原始阶段。 */
export function visibleChangsheng(stage: unknown, settings: any): string {
  if (settings?.tuChangsheng === "off" || typeof stage !== "string" || !stage) return "";
  const use = settings?.changshengUse || "full12";
  return use === "full12" || (use === "four" && FOUR_STAGES.has(stage)) ? stage : "";
}

function shengWangMu(wuxing: string, yin: boolean, mode: string, soil: string) {
  if (soil === "off") return null;
  const start = (soil === "fire" ? CHANGSHENG_START_ALT : CHANGSHENG_START)[wuxing];
  const index = DIZHI.indexOf(start);
  if (index < 0) return null;
  const zhi = (offset: number) => DIZHI[((offset % 12) + 12) % 12];
  if (mode !== "ziping" || !yin) return { sheng: zhi(index), wang: zhi(index + 4), mu: zhi(index + 8), start: index };
  const yinStart = index + 7;
  return { sheng: zhi(yinStart), wang: zhi(yinStart - 4), mu: zhi(yinStart - 8), start: index };
}

/** 与参考端断诀开局卡同口径；缺失干支或用神时不拼造。 */
export function liuyaoOpeningInfo(analysis: any, context: Record<string, unknown> | undefined, settings: any) {
  const mode = settings?.changshengYinYang || "ziping";
  const soil = settings?.tuChangsheng || "water";
  const dayGan = typeof context?.dayGan === "string" ? context.dayGan : "";
  const dayZhi = typeof context?.dayZhi === "string" ? context.dayZhi : "";
  const ganIndex = TIANGAN.indexOf(dayGan);
  const daySwm = ganIndex < 0 ? null : shengWangMu(GAN_WUXING[dayGan], ganIndex % 2 === 1, mode, soil);
  const day = daySwm ? `禄${LU[dayGan] || "—"}·马${YIMA[dayZhi] || "—"}·生${daySwm.sheng}·旺${daySwm.wang}·墓${daySwm.mu}` : "";

  const primary = Number(analysis?.yongShen?.located?.yong?.primary);
  const yao = Array.isArray(analysis?.yaos) ? analysis.yaos.find((item: any) => Number(item?.pos) === primary) : null;
  const branchYinYang = yao && ZHI_YINYANG[yao.zhi];
  const yongSwm = branchYinYang ? shengWangMu(yao.wuxing, branchYinYang === "阴", mode, soil) : null;
  const yongLu = yongSwm && (branchYinYang === "阴" ? yongSwm.sheng : DIZHI[(yongSwm.start + 3) % 12]);
  const yong = yongSwm ? `${yao.liuqin || ""}${yao.zhi}:禄${yongLu || "—"}·马${YIMA[yao.zhi] || "—"}·生${yongSwm.sheng}·旺${yongSwm.wang}·墓${yongSwm.mu}` : "";
  return { day, yong, modeLabel: mode === "ziping" ? "分阴阳" : "古法" };
}
