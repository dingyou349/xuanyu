/* [ported-misc] 星阙原版逐字移植 · 合盘 AI 快照（task-18）
 * 原版路径: components/astro/AstroRelative.js（buildRelativeSnapshotText + 段工具，第 30–250 行区间）
 * 原版 sha256: 01aadc9815391e784941ddeb9e34f91919e78c586963d3e86097e04597487775
 * 归一化：① `msg` 复用本仓逐字同源的 platform/dice/diceCore.js（原版 utils/helper 同族 msg）；
 *   ② `buildAstroSnapshotContent` 依赖原版 utils/astroAiSnapshot.js（本仓尚未随包，仅平台层有
 *      fail-closed shim）→ 以参数注入，缺省为本仓既有 shim（与原版无该链时「不产子盘段」同形）；
 *   ③ 子盘正文段（比较盘/合成图/影响图 的 A/B 盘）在注入 builder 抛错时跳过该段并留一行如实说明
 *      （buildRelativeSnapshotTextSafe；原版无此链时该段本就不可得），其余各段逐字一致。
 * 落库键: saveTechniqueSnapshot('relative', text, { tab: currentTab })
 */
import { msg } from "../../../platform/dice/diceCore.js";
import { buildAstroSnapshotContent as defaultAstroSnapshotContent } from "../../../platform/zeri/shims/astroAiSnapshot.js";

function round3(val: any) {
  if (val === undefined || val === null || Number.isNaN(Number(val))) {
    return "";
  }
  return `${Math.round(Number(val) * 1000) / 1000}`;
}

function aspectText(asp: any) {
  const n = Number(asp);
  if (Number.isNaN(n)) {
    return `${asp || ""}`;
  }
  return `${n}˚`;
}

function relationNameByKey(key: string) {
  if (key === "Comp") { return "比较盘"; }
  if (key === "Composite") { return "组合盘"; }
  if (key === "Synastry") { return "影响盘"; }
  if (key === "TimeSpace") { return "时空中点盘"; }
  if (key === "Marks") { return "马克斯盘"; }
  return key || "合盘";
}

function pushAspectArray(lines: string[], title: string, list: any[]) {
  if (!list || list.length === 0) { return; }
  lines.push("");
  lines.push(`[${title}]`);
  lines.push("| 星A | 星B | 相位 | 误差 |");
  lines.push("| --- | --- | --- | --- |");
  list.forEach((obj: any) => {
    const objId = obj.id !== undefined ? obj.id : obj.directId;
    const objs = obj.objects || [];
    if (objs.length === 0) {
      lines.push(`| ${msg(objId)} | 无 | — | — |`);
      return;
    }
    objs.forEach((natalObj: any, k: number) => {
      const natalId = natalObj.id !== undefined ? natalObj.id : natalObj.natalId;
      lines.push(`| ${k === 0 ? msg(objId) : "—"} | ${msg(natalId)} | ${aspectText(natalObj.aspect)} | ${round3(natalObj.delta)} |`);
    });
  });
}

function pushMidpointMap(lines: string[], title: string, mapObj: any) {
  if (!mapObj) { return; }
  const keys = Object.keys(mapObj);
  if (keys.length === 0) { return; }
  lines.push("");
  lines.push(`[${title}]`);
  lines.push("| 星A | 中点 | 相位 | 误差 |");
  lines.push("| --- | --- | --- | --- |");
  keys.forEach((key) => {
    const arr = mapObj[key] || [];
    if (arr.length === 0) {
      lines.push(`| ${msg(key)} | 无 | — | — |`);
      return;
    }
    arr.forEach((asp: any, k: number) => {
      const midpoint = asp.midpoint || {};
      lines.push(`| ${k === 0 ? msg(key) : "—"} | ${msg(midpoint.idA)}·${msg(midpoint.idB)} | ${aspectText(asp.aspect)} | ${round3(asp.delta)} |`);
    });
  });
}

function pushAntisciaArray(lines: string[], title: string, arr: any[], typeLabel: string) {
  if (!arr || arr.length === 0) { return; }
  lines.push("");
  lines.push(`[${title}]`);
  lines.push("| 星A | 星B | 相位 | 误差 |");
  lines.push("| --- | --- | --- | --- |");
  arr.forEach((item: any) => {
    lines.push(`| ${msg(item.idA)} | ${msg(item.idB)} | ${typeLabel} | ${round3(item.delta)} |`);
  });
}

export interface RelativeSnapshotInput {
  currentTab: string;
  currentRelative?: any;
  chartA?: any;
  chartB?: any;
  params?: any;
  result?: any;
}

/** 子盘正文段注入点：原版 utils/astroAiSnapshot.buildAstroSnapshotContent（本仓缺省为 fail-closed shim）。 */
export type AstroSnapshotContentBuilder = (chartWrap: any, opts?: any, flags?: any) => string;

export function buildRelativeSnapshotText(comp: RelativeSnapshotInput, astroContent: AstroSnapshotContentBuilder = defaultAstroSnapshotContent) {
  const lines: string[] = [];
  const relationName = relationNameByKey(comp.currentTab);
  const res = comp.result || {};

  lines.push("[关系起盘信息]");
  lines.push(`盘型：${relationName}`);
  if (comp.chartA && comp.chartA.record) {
    lines.push(`星盘A：${comp.chartA.record.name} ${comp.chartA.record.birth}`);
    lines.push(`星盘A经纬度：${comp.chartA.record.lon} ${comp.chartA.record.lat}`);
  }
  if (comp.chartB && comp.chartB.record) {
    lines.push(`星盘B：${comp.chartB.record.name} ${comp.chartB.record.birth}`);
    lines.push(`星盘B经纬度：${comp.chartB.record.lon} ${comp.chartB.record.lat}`);
  }
  if (comp.params) {
    // [Q-255/T-238·AS-22⑪] 出人话标签(此前直出数字「宫制：1」「黄道：0」);与主命盘快照 astroAiSnapshot 同源表
    const hsysTxt = (ASTRO_CONST.HouseSys as any)[`${comp.params.hsys}`] || comp.params.hsys;
    const zodRaw = (ASTRO_CONST.ZODIACAL as any)[`${comp.params.zodiacal}`] || comp.params.zodiacal;
    const zodTxt = (typeof (ASTRO_CONST as any).zodiacalDisplayText === "function" && (ASTRO_CONST.ZODIACAL as any)[`${comp.params.zodiacal}`])
      ? (ASTRO_CONST as any).zodiacalDisplayText(zodRaw, comp.params.siderealAyanamsa || "") : zodRaw;
    const actualHsys = (comp.currentTab === "Composite" || comp.currentTab === "TimeSpace") && res.compositeHouseNote && res.params
      && res.params.hsys !== undefined && `${res.params.hsys}` !== `${comp.params.hsys}` ? res.params.hsys : undefined;
    lines.push(actualHsys !== undefined
      ? `宫制：所选 ${hsysTxt},本盘实际 ${(ASTRO_CONST.HouseSys as any)[`${actualHsys}`] || actualHsys}`
      : `宫制：${hsysTxt}`);
    lines.push(`黄道：${zodTxt}`);
    if (comp.params.unifiedByA) { lines.push("口径：两盘统一按星盘A的宫制 / 黄道 / 古典口径起盘(星盘B 的单盘段仍按它自己记录的口径)"); }
  }

  if (comp.currentTab === "Comp") {
    pushAspectArray(lines, "A对B相位", res.inToOutAsp);
    pushAspectArray(lines, "B对A相位", res.outToInAsp);
    pushMidpointMap(lines, "A对B中点相位", res.inToOutMidpoint);
    pushMidpointMap(lines, "B对A中点相位", res.outToInMidpoint);
    pushAntisciaArray(lines, "A对B映点", res.inToOutAnti, "映点");
    pushAntisciaArray(lines, "A对B反映点", res.inToOutCAnti, "反映点");
    pushAntisciaArray(lines, "B对A映点", res.outToInAnti, "映点");
    pushAntisciaArray(lines, "B对A反映点", res.outToInCAnti, "反映点");
    // [Q-441/T-404] 比较盘页签此前只出互摄相位/中点/映点,无 A/B 两盘盘体 → AI 拿不到两人各自星位/宫位;
    // 响应自带 inner(=A)/outer(=B) 两盘(双轮盘即据此绘),仿影响盘无头嵌两张(段名独立,已登 preset)。
    if (res.inner && res.inner.chart) {
      lines.push("");
      lines.push("[比较盘-星盘A]");
      lines.push(astroContent(res.inner, comp.params && comp.params.hsys !== undefined ? { hsys: comp.params.hsys } : null, { headerless: true }));
    }
    if (res.outer && res.outer.chart) {
      lines.push("");
      lines.push("[比较盘-星盘B]");
      lines.push(astroContent(res.outer, comp.params && comp.params.hsys !== undefined ? { hsys: comp.params.hsys } : null, { headerless: true }));
    }
  }

  // [YD] 段名按盘型拆分:时空中点盘/马克斯盘此前与组合盘/影响盘共用段名 → 设置面永远无法
  // 分开勾选、导出文本不辨盘型。组合盘/影响盘保持原段名(老用户勾选/旧快照零影响),时空/马克斯用独立段名。
  if ((comp.currentTab === "Composite" || comp.currentTab === "TimeSpace") && res.chart) {
    lines.push("");
    lines.push(comp.currentTab === "TimeSpace" ? "[时空中点·合成图盘]" : "[合成图盘]");
    if (res.compositeHouseNote) { lines.push(`宫制说明：${res.compositeHouseNote}`); }
    // 合成盘响应无请求 fields:把工作台的宫制数字位喂进去,否则 [分宫制宫神星表] 只能靠后端回显文本反查——
    // hsys 8/24 的回显与 1/0 撞名(perchart 盘级回显),文本兜底会把福点整宫制误判为上升整宫制而折叠。
    const snapHsys = res.compositeHouseNote && res.params && res.params.hsys !== undefined ? res.params.hsys
      : (comp.params && comp.params.hsys !== undefined ? comp.params.hsys : undefined);
    lines.push(astroContent(res, snapHsys !== undefined ? { hsys: snapHsys } : null, { headerless: true }));
  }

  if ((comp.currentTab === "Synastry" || comp.currentTab === "Marks") && (res.inner || res.outer)) {
    const marks = comp.currentTab === "Marks";
    if (res.inner && res.inner.chart) {
      lines.push("");
      lines.push(marks ? "[马克斯·影响图盘-星盘A]" : "[影响图盘-星盘A]");
      lines.push(astroContent(res.inner, null, { headerless: true }));
    }
    if (res.outer && res.outer.chart) {
      lines.push("");
      lines.push(marks ? "[马克斯·影响图盘-星盘B]" : "[影响图盘-星盘B]");
      lines.push(astroContent(res.outer, null, { headerless: true }));
    }
  }

  if (comp.currentTab === "Score") {
    lines.push("");
    lines.push("[关系量化]");
    lines.push(`契合分数：${res.score !== undefined && res.score !== null ? res.score : "-"}（0–100，50 为中性；越高越顺畅，越低张力越大）`);
    const pushScoreAsps = (title: string, list: any[]) => {
      const arr = (list || []).slice(0, 12);
      if (arr.length === 0) {
        return;
      }
      lines.push("");
      lines.push(`[${title}]`);
      lines.push("| 星A | 星B | 相位 | 权重 | 误差 |");
      lines.push("| --- | --- | --- | --- | --- |");
      arr.forEach((it: any) => {
        lines.push(`| ${msg(it.a)} | ${msg(it.b)} | ${aspectText(it.aspect)} | ${round3(it.impact)} | ${round3(it.orb)} |`);
      });
    };
    pushScoreAsps("顺畅连接", res.highlights);
    pushScoreAsps("张力连接", res.challenges);
  }
  return lines.join("\n");
}

/**
 * 面板侧安全包装（本仓适配层，非原版代码）：
 * 子盘正文段依赖原版 astroAiSnapshot 链；本仓该链尚未随包（shim fail-closed 抛错）时，
 * 逐段跳过并**如实留一行说明**，其余段仍按原版逐字产出——不补造任何盘面正文。
 */
export function buildRelativeSnapshotTextSafe(comp: RelativeSnapshotInput, astroContent?: AstroSnapshotContentBuilder) {
  try {
    return buildRelativeSnapshotText(comp, astroContent);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const head = buildRelativeSnapshotText({ ...comp, currentTab: "__noSubChart__" }, () => "");
    return `${head}\n\n[未取数] 子盘正文段（astroAiSnapshot）不可用：${message}`;
  }
}

/** 本仓即有的原版 AstroConst 文案表（宫制/黄道人话标签）。 */
import * as ASTRO_CONST from "../../../renderers/astroClassical/astroConst.js";

export default buildRelativeSnapshotText;
