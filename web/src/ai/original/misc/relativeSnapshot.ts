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
import * as ASTRO_CONST from "../../../renderers/astroClassical/astroConst.js";

type UnknownRecord = Record<string, unknown>;

const astroConstMod = ASTRO_CONST as unknown as {
  HouseSys: Record<string, string>;
  ZODIACAL: Record<string, string>;
  zodiacalDisplayText?: (zod: unknown, ayan: unknown) => string;
};

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

function round3(val: unknown) {
  if (val === undefined || val === null || Number.isNaN(Number(val))) {
    return "";
  }
  return `${Math.round(Number(val) * 1000) / 1000}`;
}

function aspectText(asp: unknown) {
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

function pushAspectArray(lines: string[], title: string, list: unknown) {
  if (!Array.isArray(list) || list.length === 0) { return; }
  lines.push("");
  lines.push(`[${title}]`);
  lines.push("| 星A | 星B | 相位 | 误差 |");
  lines.push("| --- | --- | --- | --- |");
  list.forEach((rawObj) => {
    const obj = asRecord(rawObj);
    const objId = obj.id !== undefined ? obj.id : obj.directId;
    const objs = Array.isArray(obj.objects) ? obj.objects : [];
    if (objs.length === 0) {
      lines.push(`| ${msg(objId)} | 无 | — | — |`);
      return;
    }
    objs.forEach((rawNatalObj, k: number) => {
      const natalObj = asRecord(rawNatalObj);
      const natalId = natalObj.id !== undefined ? natalObj.id : natalObj.natalId;
      lines.push(`| ${k === 0 ? msg(objId) : "—"} | ${msg(natalId)} | ${aspectText(natalObj.aspect)} | ${round3(natalObj.delta)} |`);
    });
  });
}

function pushMidpointMap(lines: string[], title: string, mapObj: unknown) {
  if (!mapObj || typeof mapObj !== "object") { return; }
  const mapRec = mapObj as UnknownRecord;
  const keys = Object.keys(mapRec);
  if (keys.length === 0) { return; }
  lines.push("");
  lines.push(`[${title}]`);
  lines.push("| 星A | 中点 | 相位 | 误差 |");
  lines.push("| --- | --- | --- | --- |");
  keys.forEach((key) => {
    const arr = Array.isArray(mapRec[key]) ? (mapRec[key] as unknown[]) : [];
    if (arr.length === 0) {
      lines.push(`| ${msg(key)} | 无 | — | — |`);
      return;
    }
    arr.forEach((rawAsp, k: number) => {
      const asp = asRecord(rawAsp);
      const midpoint = asRecord(asp.midpoint);
      lines.push(`| ${k === 0 ? msg(key) : "—"} | ${msg(midpoint.idA)}·${msg(midpoint.idB)} | ${aspectText(asp.aspect)} | ${round3(asp.delta)} |`);
    });
  });
}

function pushAntisciaArray(lines: string[], title: string, arr: unknown, typeLabel: string) {
  if (!Array.isArray(arr) || arr.length === 0) { return; }
  lines.push("");
  lines.push(`[${title}]`);
  lines.push("| 星A | 星B | 相位 | 误差 |");
  lines.push("| --- | --- | --- | --- |");
  arr.forEach((rawItem) => {
    const item = asRecord(rawItem);
    lines.push(`| ${msg(item.idA)} | ${msg(item.idB)} | ${typeLabel} | ${round3(item.delta)} |`);
  });
}

export interface RelativeSnapshotInput {
  currentTab: string;
  currentRelative?: unknown;
  chartA?: unknown;
  chartB?: unknown;
  params?: unknown;
  result?: unknown;
}

/** 子盘正文段注入点：原版 utils/astroAiSnapshot.buildAstroSnapshotContent（本仓缺省为 fail-closed shim）。 */
export type AstroSnapshotContentBuilder = (chartWrap: unknown, opts?: unknown, flags?: Record<string, unknown>) => string;

export function buildRelativeSnapshotText(comp: RelativeSnapshotInput, astroContent: AstroSnapshotContentBuilder = defaultAstroSnapshotContent) {
  const lines: string[] = [];
  const relationName = relationNameByKey(comp.currentTab);
  const res = asRecord(comp.result);
  const resParams = asRecord(res.params);
  const chartARecord = asRecord(asRecord(comp.chartA).record);
  const chartBRecord = asRecord(asRecord(comp.chartB).record);
  const params = comp.params && typeof comp.params === "object" ? (comp.params as UnknownRecord) : null;

  lines.push("[关系起盘信息]");
  lines.push(`盘型：${relationName}`);
  if (asRecord(comp.chartA).record) {
    lines.push(`星盘A：${String(chartARecord.name)} ${String(chartARecord.birth)}`);
    lines.push(`星盘A经纬度：${String(chartARecord.lon)} ${String(chartARecord.lat)}`);
  }
  if (asRecord(comp.chartB).record) {
    lines.push(`星盘B：${String(chartBRecord.name)} ${String(chartBRecord.birth)}`);
    lines.push(`星盘B经纬度：${String(chartBRecord.lon)} ${String(chartBRecord.lat)}`);
  }
  if (params) {
    const hsysTxt = astroConstMod.HouseSys[`${params.hsys}`] || params.hsys;
    const zodRaw = astroConstMod.ZODIACAL[`${params.zodiacal}`] || params.zodiacal;
    const zodTxt = (typeof astroConstMod.zodiacalDisplayText === "function" && astroConstMod.ZODIACAL[`${params.zodiacal}`])
      ? astroConstMod.zodiacalDisplayText(zodRaw, params.siderealAyanamsa || "") : zodRaw;
    const actualHsys = (comp.currentTab === "Composite" || comp.currentTab === "TimeSpace") && res.compositeHouseNote && res.params
      && resParams.hsys !== undefined && `${resParams.hsys}` !== `${params.hsys}` ? resParams.hsys : undefined;
    lines.push(actualHsys !== undefined
      ? `宫制：所选 ${String(hsysTxt)},本盘实际 ${astroConstMod.HouseSys[`${actualHsys}`] || String(actualHsys)}`
      : `宫制：${String(hsysTxt)}`);
    lines.push(`黄道：${String(zodTxt)}`);
    if (params.unifiedByA) { lines.push("口径：两盘统一按星盘A的宫制 / 黄道 / 古典口径起盘(星盘B 的单盘段仍按它自己记录的口径)"); }
  }

  const inner = asRecord(res.inner);
  const outer = asRecord(res.outer);

  if (comp.currentTab === "Comp") {
    pushAspectArray(lines, "A对B相位", res.inToOutAsp);
    pushAspectArray(lines, "B对A相位", res.outToInAsp);
    pushMidpointMap(lines, "A对B中点相位", res.inToOutMidpoint);
    pushMidpointMap(lines, "B对A中点相位", res.outToInMidpoint);
    pushAntisciaArray(lines, "A对B映点", res.inToOutAnti, "映点");
    pushAntisciaArray(lines, "A对B反映点", res.inToOutCAnti, "反映点");
    pushAntisciaArray(lines, "B对A映点", res.outToInAnti, "映点");
    pushAntisciaArray(lines, "B对A反映点", res.outToInCAnti, "反映点");
    if (res.inner && inner.chart) {
      lines.push("");
      lines.push("[比较盘-星盘A]");
      lines.push(astroContent(res.inner, params && params.hsys !== undefined ? { hsys: params.hsys } : null, { headerless: true }));
    }
    if (res.outer && outer.chart) {
      lines.push("");
      lines.push("[比较盘-星盘B]");
      lines.push(astroContent(res.outer, params && params.hsys !== undefined ? { hsys: params.hsys } : null, { headerless: true }));
    }
  }

  if ((comp.currentTab === "Composite" || comp.currentTab === "TimeSpace") && res.chart) {
    lines.push("");
    lines.push(comp.currentTab === "TimeSpace" ? "[时空中点·合成图盘]" : "[合成图盘]");
    if (res.compositeHouseNote) { lines.push(`宫制说明：${String(res.compositeHouseNote)}`); }
    const snapHsys = res.compositeHouseNote && res.params && resParams.hsys !== undefined ? resParams.hsys
      : (params && params.hsys !== undefined ? params.hsys : undefined);
    lines.push(astroContent(res, snapHsys !== undefined ? { hsys: snapHsys } : null, { headerless: true }));
  }

  if ((comp.currentTab === "Synastry" || comp.currentTab === "Marks") && (res.inner || res.outer)) {
    const marks = comp.currentTab === "Marks";
    if (res.inner && inner.chart) {
      lines.push("");
      lines.push(marks ? "[马克斯·影响图盘-星盘A]" : "[影响图盘-星盘A]");
      lines.push(astroContent(res.inner, null, { headerless: true }));
    }
    if (res.outer && outer.chart) {
      lines.push("");
      lines.push(marks ? "[马克斯·影响图盘-星盘B]" : "[影响图盘-星盘B]");
      lines.push(astroContent(res.outer, null, { headerless: true }));
    }
  }

  if (comp.currentTab === "Score") {
    lines.push("");
    lines.push("[关系量化]");
    lines.push(`契合分数：${res.score !== undefined && res.score !== null ? String(res.score) : "-"}（0–100，50 为中性；越高越顺畅，越低张力越大）`);
    const pushScoreAsps = (title: string, list: unknown) => {
      const arr = Array.isArray(list) ? list.slice(0, 12) : [];
      if (arr.length === 0) {
        return;
      }
      lines.push("");
      lines.push(`[${title}]`);
      lines.push("| 星A | 星B | 相位 | 权重 | 误差 |");
      lines.push("| --- | --- | --- | --- | --- |");
      arr.forEach((rawIt) => {
        const it = asRecord(rawIt);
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
    return `${head}\n\n[暂无数据] 子盘正文段（astroAiSnapshot）不可用：${message}`;
  }
}

export default buildRelativeSnapshotText;
