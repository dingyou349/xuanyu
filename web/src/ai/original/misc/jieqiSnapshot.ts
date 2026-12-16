/* [ported-misc] 星阙原版逐字移植 · 节气盘 AI 快照（task-18）
 * 原版路径: components/jieqi/JieQiChartsMain.js（buildJieQiSnapshotText / buildJieQiCurrentSnapshotText /
 *   buildJieQiAstroLightSection / parseJieQiTab，第 894–1075 行区间）
 * 原版 sha256: 6ddf58e0b133e12132d181ed1061181ac13255f57ecbcea7fb8e35482b196ee3
 *
 * 归一化与依赖（逐条事实，不猜）：
 *  ① `buildAstroSnapshotContent` —— 本仓已有逐字移植件：web/src/ai/original/astro/astroAiSnapshot.ts:1713
 *     （原版 utils/astroAiSnapshot.js）→ 直接复用（不再用 fail-closed shim）。
 *  ② `msg` / `splitDegree` —— 复用本仓逐字同源的 platform/dice/diceCore.js（原版同族 helper）。
 *  ③ `getJieqiFourColumns` —— 本仓**无同名本地函数**：原版该名只出现在 native 端点
 *     `trad/source-multi{family:'jieqi',method:'getJieqiFourColumns'}`（见 renderers/JieQiOriginalFourColumnsPanel.tsx:19）。
 *     故以参数注入；缺省返回 `{}` → [二十四节气] 表四柱列留空，并在表后如实标注「四柱：未取数」。
 *  ④ `buildJieQiSuSection`（依赖 Su28Helper 二十八宿表）—— 本仓**无此函数**（grep 0 命中）；
 *     以参数注入，缺省返回 "" → 原版既有兜底 `|| '无数据'` 生效，宿盘段如实标「无数据」。
 *  ⑤ `paramsToFields`（原版把 chartWrap.params 还原成 fields）—— 本移植省略该层：星盘/宿盘段改用
 *     chartWrap.params 回退（buildJieQiAstroLightSection 本身已 `fields.lon?.value ?? params.lon` 兜底），
 *     避免引入未经逐字核对的字段映射。
 *
 * 落库键：`jieqi`（整年）+ `jieqi_current`（当前页签）+ 四分至 `jieqi_chunfen/xiazhi/qiufen/dongzhi`
 *   （见 ai/original/misc/keys.ts 与 save.ts 的 saveJieqiSnapshot/saveJieqiYearSnapshot）。
 */
import { buildAstroSnapshotContent } from "../astro/astroAiSnapshot";
import { msg, splitDegree } from "../../../platform/dice/diceCore.js";

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export type JieqiFourColumnsOf<T = never> = (item: T) => Record<string, { ganzi?: string } | null> | null;
export type JieqiSuSectionBuilder = (chartObj: unknown, fields: unknown, planetDisplay: unknown) => string;

export interface JieqiSnapshotDeps<Row = never> {
  /** 原版 getJieqiFourColumns（本仓缺，缺省空对象 → 四柱列留空并如实标注） */
  fourColumnsOf?: JieqiFourColumnsOf<Row>;
  /** 原版 buildJieQiSuSection（本仓缺，缺省空串 → 原版兜底 '无数据'） */
  suSection?: JieqiSuSectionBuilder;
}

const DEFAULT_DEPS: Required<JieqiSnapshotDeps<unknown>> = {
  fourColumnsOf: () => ({}),
  suSection: () => "",
};

/** 原版 buildJieQiAstroLightSection（withHeaders=true 分支为原版死分支，此处按原样保留）。 */
export function buildJieQiAstroLightSection(chartObj: unknown, fields: unknown, withHeaders = true) {
  const objRec = asRecord(chartObj);
  const chart = asRecord(objRec.chart);
  const params = asRecord(objRec.params);
  const fieldsRec = asRecord(fields);
  const houses = Array.isArray(chart.houses) ? chart.houses : [];
  const objects = Array.isArray(chart.objects) ? chart.objects : [];
  const lines: string[] = [];

  if (withHeaders) {
    lines.push("[起盘信息]");
  }
  const lonField = asRecord(fieldsRec.lon);
  const latField = asRecord(fieldsRec.lat);
  const lon = fieldsRec.lon ? lonField.value : params.lon;
  const lat = fieldsRec.lat ? latField.value : params.lat;
  if (lon || lat) {
    lines.push(`经纬度：${String(lon || "")} ${String(lat || "")}`);
  }
  if (params.birth) {
    lines.push(`时间：${String(params.birth)}`);
  }
  if (params.zone !== undefined && params.zone !== null) {
    lines.push(`时区：${String(params.zone)}`);
  }
  if (chart.zodiacal) {
    lines.push(`黄道：${msg(chart.zodiacal)}`);
  }
  if (chart.hsys) {
    lines.push(`宫制：${msg(chart.hsys)}`);
  }

  if (withHeaders) {
    lines.push("");
    lines.push("[宫位宫头]");
  } else {
    lines.push("");
    lines.push("宫位宫头：");
  }
  houses.forEach((rawHouse, idx: number) => {
    const house = asRecord(rawHouse);
    if (rawHouse && house.lon !== undefined && house.lon !== null) {
      const lonNum = Number(house.lon);
      const deg = splitDegree(lonNum) as [number, number];
      const sign = Math.floor((((lonNum % 360) + 360) % 360) / 30);
      const signs = ["白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼"];
      lines.push(`${msg(house.id) || `第${idx + 1}宫`}：${Math.abs(deg[0] % 30)}˚${signs[sign]}${Math.abs(deg[1])}分`);
    }
  });

  lines.push("");
  if (withHeaders) {
    lines.push("[行星与点]");
  } else {
    lines.push("行星与点：");
  }
  objects.forEach((rawObj) => {
    const obj = asRecord(rawObj);
    const sd = splitDegree(obj.signlon) as [number, number];
    lines.push(`${msg(obj.id)}：${sd[0]}˚${msg(obj.sign)}${sd[1]}分；宫位=${msg(obj.house)}`);
  });
  return lines.join("\n").trim();
}

/** 原版 parseJieQiTab（当前页签名 → {标题, 类型}）。 */
export function parseJieQiTab(currentTab: string, jieqis: string[]) {
  if (!currentTab) {
    return null;
  }
  if ((jieqis || []).indexOf(currentTab) >= 0) {
    return { title: currentTab, type: "astro" };
  }
  for (let i = 0; i < (jieqis || []).length; i++) {
    const title = jieqis[i];
    if (currentTab === `宿盘${title}`) {
      return { title, type: "suzhan" };
    }
    if (currentTab === `3D盘${title}`) {
      return { title, type: "astro3d" };
    }
  }
  return null;
}

export function buildJieQiSnapshotText<Row = unknown>(
  result: unknown,
  baseFields: unknown,
  jieqis: string[],
  planetDisplay: unknown,
  deps: JieqiSnapshotDeps<Row> = {},
) {
  const fourColumnsOf = (deps.fourColumnsOf ?? DEFAULT_DEPS.fourColumnsOf) as (item: unknown) => Record<string, { ganzi?: string } | null> | null;
  const suSection = deps.suSection ?? DEFAULT_DEPS.suSection;
  const lines: string[] = [];
  const resRec = asRecord(result);
  const charts = asRecord(resRec.charts);
  const baseRec = asRecord(baseFields);
  const dateField = asRecord(baseRec.date);
  const dateValue = dateField.value as { format?: (fmt: string) => string } | undefined;
  const zoneField = asRecord(baseRec.zone);
  const lonField = asRecord(baseRec.lon);
  const latField = asRecord(baseRec.lat);
  lines.push("[节气盘参数]");
  if (dateValue && typeof dateValue.format === "function") {
    lines.push(`年份：${dateValue.format("YYYY")}`);
  }
  if (baseRec.zone) {
    lines.push(`时区：${String(zoneField.value)}`);
  }
  if (baseRec.lon && baseRec.lat) {
    lines.push(`经纬度：${String(lonField.value)} ${String(latField.value)}`);
  }
  lines.push("说明：以下包含二分二至（春分、夏至、秋分、冬至）的星盘与宿盘专用导出。");
  // [Q-224/T-180] 整年快照补 [二十四节气] 段(交节时刻 + 四柱,与页面「二十四节气」页签同源):此前停在默认页签导出只有参数头。
  const rows24 = Array.isArray(resRec.jieqi24) ? resRec.jieqi24 : [];
  let fourColumnsMissing = false;
  if (rows24.length) {
    lines.push("");
    lines.push("[二十四节气]");
    lines.push("| 节气 | 交节时刻 | 年柱 | 月柱 | 日柱 | 时柱 |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    rows24.forEach((rawItem) => {
      const item = asRecord(rawItem);
      const fc = fourColumnsOf(rawItem) || {};
      if (!fc.year && !fc.month && !fc.day && !fc.time) fourColumnsMissing = true;
      const gz = (c: { ganzi?: string } | null | undefined) => (c && c.ganzi ? c.ganzi : "");
      lines.push(`| ${item.jieqi ? String(item.jieqi) : ""} | ${item.time ? String(item.time) : ""} | ${gz(fc.year)} | ${gz(fc.month)} | ${gz(fc.day)} | ${gz(fc.time)} |`);
    });
    if (fourColumnsMissing) {
      lines.push("");
      lines.push("四柱：未取数（原版 getJieqiFourColumns 本仓无本地实现，仅经原生端点 trad/source-multi 可取；本快照不含四柱，不补造。）");
    }
  }
  // [Q-224/T-180] 四盘未拉取(未点开对应页签)时明示未纳入,而不是静默只剩参数头。
  const missing = (jieqis || []).filter((t) => !charts[t]);
  if (missing.length) {
    lines.push("");
    lines.push(`说明：${missing.join("、")}的星盘 / 宿盘尚未拉取（打开对应页签后再导出即纳入）。`);
  }

  (jieqis || []).forEach((title) => {
    const one = charts[title];
    if (!one) {
      return;
    }
    const flds = baseFields;
    lines.push("");
    lines.push(`[${title}星盘]`);
    // [Q-446/T-409] 整年快照的星盘段统一为全口径（buildAstroSnapshotContent），与本仓 astro 移植件同源。
    lines.push(buildAstroSnapshotContent(one, flds, { headerless: true }) || buildJieQiAstroLightSection(one, flds, false) || "无数据");
    lines.push("");
    lines.push(`[${title}宿盘]`);
    lines.push(suSection(one, flds, planetDisplay) || "无数据");
    // [Q-446/T-409] 3D 盘与该节气星盘同一盘数据(仅三维视图),故以指引段出现,不整盘重复。
    lines.push("");
    lines.push(`[${title}3D盘]`);
    lines.push(`3D 盘为「${title}星盘」同一节气盘的三维视图(星位/宫位/相位同上 [${title}星盘] 段,无独立数据)。`);
  });
  return lines.join("\n").trim();
}

export function buildJieQiCurrentSnapshotText<Row = unknown>(
  currentTab: string,
  result: unknown,
  baseFields: unknown,
  jieqis: string[],
  planetDisplay: unknown,
  deps: JieqiSnapshotDeps<Row> = {},
) {
  const suSection = deps.suSection ?? DEFAULT_DEPS.suSection;
  const info = parseJieQiTab(currentTab, jieqis);
  if (!info) {
    return "";
  }
  const charts = asRecord(asRecord(result).charts);
  const one = charts[info.title];
  if (!one) {
    return "";
  }
  const flds = baseFields;
  const lines: string[] = [];
  if (info.type === "suzhan") {
    lines.push(`[${info.title}宿盘]`);
    lines.push(suSection(one, flds, planetDisplay) || "无数据");
  } else {
    const panelName = info.type === "astro3d" ? `${info.title}3D盘` : `${info.title}星盘`;
    lines.push(`[${panelName}]`);
    lines.push(buildAstroSnapshotContent(one, flds, { headerless: true }) || "无数据");
  }
  return lines.join("\n").trim();
}

/**
 * 面板侧便利封装（本仓适配层）：由「分至标题 → 真实盘 wrap」映射与 24 节气真值行，
 * 组装出原版 builder 需要的 result/baseFields 形状；缺段由 builder 如实标注。
 */
export function buildJieqiBoardSnapshot<Row extends { jieqi: string; time: string } = { jieqi: string; time: string }>(input: {
  year: number;
  zone: string;
  lon?: string;
  lat?: string;
  rows24: Row[];
  charts: Record<string, unknown>;
  jieqis?: string[];
  currentTab?: string;
  deps?: JieqiSnapshotDeps<Row>;
}) {
  const jieqis = input.jieqis || ["春分", "夏至", "秋分", "冬至"];
  const baseFields = {
    date: { value: { format: (fmt: string) => (fmt === "YYYY" ? String(input.year) : String(input.year)) } },
    zone: { value: input.zone },
    lon: { value: input.lon ?? "" },
    lat: { value: input.lat ?? "" },
  };
  const result = { charts: input.charts, jieqi24: input.rows24 };
  return {
    yearText: buildJieQiSnapshotText(result, baseFields, jieqis, null, input.deps),
    currentText: input.currentTab
      ? buildJieQiCurrentSnapshotText(input.currentTab, result, baseFields, jieqis, null, input.deps)
      : "",
  };
}

export default buildJieQiSnapshotText;
