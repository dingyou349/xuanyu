/**
 * 东方命理/数术族 AI 快照构建器 · 统一出口（任务 task-16）
 *
 * ## 唯一真值：全部来自星阙原版 `astrostudyui/src` 的**逐字提取**
 * 生成器：`node scripts/ai-oracle/extract-eastern-snapshots.mjs`
 * 每个文件头部固定记录「来源相对路径 + 源文件 sha256 + 提取符号」，本文件的
 * `EASTERN_SNAPSHOT_SOURCES` 是其机器可读汇总（测试会校验 sha256 与实际文件一致）。
 *
 * ## 严禁造假
 * - 这里**只做原版文本排版**的移植：不新造字段、不补默认值、不写示例值。
 * - 输入必须是本仓真实计算结果；调用方（面板）只有拿到真实结果才调用
 *   `saveTechniqueSnapshot(key, text)`，无结果时不写（`techniqueSnapshots` 亦对空串不覆盖）。
 * - 原版跨模块 helper 本仓未移植的分支，一律**显式抛错**（见各文件头的 UNRESOLVED / stubs），
 *   绝不静默回退成「看起来有内容」的段落。
 *
 * ## 与 AI 挂载键的对应
 * | 原版挂载键 | 构建器 | 说明 |
 * |---|---|---|
 * | `bazi` | `buildBaziSnapshotText` | 八字（`techniqueScope` 变体按调用方传 key） |
 * | `ziwei` | `buildZiWeiSnapshotText` | 紫微斗数 |
 * | `indiachart` | `buildIndiaSnapshotText` | 印度占星（`indiachart_current` 为其别名） |
 * | `qizhengkin` | `buildKinAstroSnapshotText` + `buildQizhengkinSections` | 七政四余（kinastro 管道） |
 *
 * 其余东方族键（canping/heluo/zhengchuan/yizhangjing/xianqin/cetian/shaozi/tieban/fendjing/
 * beiji/nanji/chunzi/suzhan/huangji/guolao-qizhengkin）本轮**未交付**，原因见任务报告。
 */
export { buildBaziSnapshotText } from "./baziSnapshot";
export { buildZiWeiSnapshotText } from "./ziweiSnapshot";
export { buildIndiaSnapshotText, pickIndiaVargaBriefLines } from "./indiaSnapshot";
export { buildKinAstroSnapshotText } from "./kinAstroSnapshot";
export { buildHuangJiSnapshotText } from "./huangjiSnapshot";
export {
  buildHuangJiSnapshotFromPanel,
  HUANGJI_ENGINE_AVAILABLE,
  type HuangJiSnapshotOptions,
} from "./huangjiAdapter";
export { buildZiWeiFieldAlignedSnapshot, buildZiWeiFieldAlignedGuarded } from "./ziweiFieldAligned";
export { formatHumanValue } from "./humanValueFormat";

import { buildBaziSnapshotText as baziTextBuilder } from "./baziSnapshot";
import { buildZiWeiSnapshotText as ziweiTextBuilder } from "./ziweiSnapshot";
import { buildIndiaSnapshotText as indiaTextBuilder, indiaCalibreLine } from "./indiaSnapshot";
import {addIndiaTableSections} from '../../indiaTablesMount';

/**
 * 面板保存前的**守卫**（原版语义在 `buildBaziSnapshotForParams` / `buildZiweiSnapshotForParams`
 * 这两个 async 取数包装里：取不到 result 就返回 `''`，不产快照）。
 *
 * 本仓的原版排版函数是纯同步的 `build*Text(params, result)`，因此守卫必须在调用方：
 * result 为空/结构不对 → 返回空串 → `saveTechniqueSnapshot` 对空串**不覆盖**旧快照。
 * 严禁造假：这里只做「有没有真实结果」的判定，绝不补任何默认字段。
 */
type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

export function buildBaziSnapshotTextGuarded(params: unknown, result: unknown): string {
  const resultRec = asRecord(result);
  if (!params || !resultRec) return "";
  const bazi = asRecord(resultRec.bazi);
  if (!bazi) return "";
  const four = asRecord(bazi.fourColumns);
  if (!four) return "";
  return `${baziTextBuilder(params, resultRec) || ""}`.trim();
}

export function buildZiWeiSnapshotTextGuarded(params: unknown, result: unknown): string {
  const resultRec = asRecord(result);
  if (!params || !resultRec) return "";
  const chart = asRecord(resultRec.chart);
  if (!chart) return "";
  if (!Array.isArray(chart.houses) || chart.houses.length === 0) return "";
  return `${ziweiTextBuilder(params, resultRec) || ""}`.trim();
}

/**
 * 印度占星快照输入归一 + 守卫（原版 async 包装 `buildIndiaSnapshotForFields` 的语义：
 * 取不到 `chart` 就返回 `''`，不产快照）。
 *
 * 只适配实际返回的字段。三旗盘月份的原生字段 month 是正文 index 的同义项；
 * 缺失月份不按数组位置编造。原版「分盘变体对照」段要求
 * `jyotish.vargaVariants.charts[].planets[].cells[]` 存在；本仓真实回包里该段
 * 可能只有 `differs` 而 `cells` 缺失 —— 此时把整段标成 `available:false`（不产出），
 * **绝不**用空数组补位造出「差异落座」假表。
 */
export function normalizeIndiaChartForSnapshot<T>(chartObj: T): T {
  const chartRec = asRecord(chartObj);
  if (!chartRec) return chartObj;
  let jyotish = asRecord(chartRec.jyotish);
  let normalized: UnknownRecord = chartRec;
  const tripataki = asRecord(jyotish?.tripataki);
  const rawByCenter = asRecord(tripataki?.byCenter);
  if (jyotish && tripataki && rawByCenter) {
    const byCenter = Object.fromEntries(Object.entries(rawByCenter).map(([key, raw]) => {
      const center = asRecord(raw);
      if (!center || !Array.isArray(center.months)) return [key, raw];
      return [key, { ...center, months: center.months.map((rawMonth) => {
        const month = asRecord(rawMonth);
        return month && month.index == null && Number.isInteger(month.month) && Number(month.month) >= 1 && Number(month.month) <= 12
          ? { ...month, index: month.month } : rawMonth;
      }) }];
    }));
    jyotish = { ...jyotish, tripataki: { ...tripataki, byCenter } };
    normalized = { ...chartRec, jyotish };
  }
  const varga = asRecord(jyotish?.vargaVariants);
  if (!jyotish || !varga || !Array.isArray(varga.charts)) return normalized as T;
  const usable = varga.charts.every((rawChart) => {
    const chart = asRecord(rawChart);
    const planets = Array.isArray(chart?.planets) ? chart.planets : [];
    return Boolean(chart && Array.isArray(chart.variants) &&
      planets.every((rawPlanet) => {
        const planet = asRecord(rawPlanet);
        return !planet?.differs ||
          (Array.isArray(planet.cells) &&
            planet.cells.every((cell) => Boolean(asRecord(cell))));
      }));
  });
  if (usable) return normalized as T;
  return {
    ...normalized,
    jyotish: { ...jyotish, vargaVariants: { ...varga, available: false, charts: [] } },
  } as T;
}

export function buildIndiaSnapshotTextGuarded(chartObj: unknown, fields: unknown, chartnum = 1, referenceInfo = false): string {
  const rec = asRecord(chartObj);
  if (!rec || !rec.chart) return "";
  const text = `${indiaTextBuilder(normalizeIndiaChartForSnapshot(rec), fields, chartnum, null, referenceInfo) || ""}`.trim();
  return addIndiaTableSections(text, asRecord(rec.jyotish) ?? {});
}

/** Reference duplicates a western chart label in two sections; clarify the actual India settings. */
export function indiaMountSourceNote(fields: unknown): string {
  return `本次印度盘实际设置：${indiaCalibreLine(fields)}。参考正文的「星盘信息」「信息」段沿用西占通用口径，印度盘的实际设置以「起盘信息」为准。`;
}

/** 每个构建器文件的来源与 sha256（与文件头逐字一致；测试校验）。 */
export const EASTERN_SNAPSHOT_SOURCES: ReadonlyArray<{
  readonly file: string;
  readonly source: string;
  readonly sha256: string;
  readonly referenceRevision?: string;
}> = [
  {
    file: "baziSnapshot.ts",
    source: "components/cntradition/BaZi.js",
    sha256: "0d6068cfaa41df122b44104be656621a35a31ef6c97817c1c9cd105b390275d0",
    referenceRevision: "3c71f9d45a8d393ee18bfb9a300a5547b1f06b99",
  },
  {
    file: "baziAgeText.ts",
    source: "components/cntradition/baziAgeText.js",
    sha256: "9b66986c8701dcf59627416d754df96d579dd7597a8b57af8eaaa37f5cf94900",
  },
  {
    file: "baziLunarLocal.ts",
    source: "utils/baziLunarLocal.js",
    sha256: "4dab08d885efc3ae1db599080144586e72469328c1d564a058d3b55e025d71b6",
  },
  {
    file: "dateStrSafe.ts",
    source: "utils/dateStrSafe.js",
    sha256: "dcaeefd96aed2554e27ff2745e74d6b742aeaae8dd74bcc09ac2c3d1fe9c19be",
  },
  {
    file: "ziweiSnapshot.ts",
    source: "components/ziwei/ZiWeiMain.js",
    sha256: "1c23c9067e67a1c3c9511df211f713ece1e15391090330f8dbf431074115c3aa",
  },
  {
    file: "indiaSnapshot.ts",
    source: "components/astro/IndiaChart.js",
    sha256: "64cf0be4fd6fb8cdef65d22883b6f26422bd4154fdc4cea6bf51d1a1a93b71ce",
  },
  {
    file: "kinAstroSnapshot.ts",
    source: "components/kinastro/KinAstroMain.js",
    sha256: "158acc4d03f261e28134bd2895304ee24827948f393ba871fd56a53296288ba3",
  },
  {
    file: "humanValueFormat.ts",
    source: "utils/humanReadableFields.js",
    sha256: "185d49bdaed4593ad8c4ca5fcde216b5ea16db02c99de80bffcb8fb47d44b793",
  },
  {
    file: "timeBasisLine.ts",
    source: "utils/timeBasisLine.js",
    sha256: "cd9bcde380bad0c9cc14aa2a2dd258fda3b68163659ff092ff2b4a519d4b70aa",
  },
  {
    file: "AstroConst.ts",
    source: "constants/AstroConst.js",
    sha256: "9dd868b6f8400847a956785ec398b8d0d0810ccdcb7ce9c933b78fe535b48105",
  },
  {
    file: "huangjiSnapshot.ts",
    source: "components/huangji/HuangJiMain.js",
    sha256: "00221655030148f3612086071ed231795e0a19abf4b9b41747664828ca4e1083",
  },
];

/**
 * 七政四余（`qizhengkin`）快照输入适配：把本仓原生 `qizheng/natal` 结果
 * 组装成原版 kinastro 的 `pan.sections` 形态，再交给**原版逐字实现**的
 * `buildKinAstroSnapshotText` 排版。
 *
 * 段结构逐条对齐原版 `astropy/websrv/webqizhengkinsrv.py::_build_sections`：
 * 起盘 / 星曜 / 十二宫 / 今制宿度 / 古制宿度。字段名取本仓 `qizheng/natal` 回包，
 * 语义与原版同名（`chart.ascendantText / limingText / solarMonth / hourBranchName /
 * mingGongBranchName`，`planets[].{signChinese,signWestern,signDegreeText,mansionText,
 * longitudeText,latitudeText,element,status,isQidu}`）。
 *
 * 严禁造假：只搬运真实字段；缺失字段一律留空（由 `formatHumanValue` 显示为空/`—`），
 * 不补造任何值。庙旺/化曜/神煞/格局属原版 Java Moira 规则层，本端未交付 → 不产出对应段。
 */
export function buildQizhengkinSections(natal: unknown): { sections: Array<{ title: string; rows: Array<{ label: string; value: unknown }> }> } | null {
  const natalRec = asRecord(natal);
  if (!natalRec) return null;
  const chart = asRecord(natalRec.chart) ?? {};
  const planets = Array.isArray(natalRec.planets) ? natalRec.planets : [];
  const houses = Array.isArray(natalRec.houses) ? natalRec.houses : [];
  const mansions = Array.isArray(natalRec.mansions) ? natalRec.mansions : [];
  if (!planets.length) return null;
  const input = asRecord(natalRec.input) ?? {};
  const row = (label: string, value: unknown) => ({ label, value });
  const sections: Array<{ title: string; rows: Array<{ label: string; value: unknown }> }> = [
    {
      title: "起盘",
      rows: [
        row("起盘时间", `${input.date || ""} ${input.time || ""}`.trim()),
        row("经度", input.longitude),
        row("纬度", input.latitude),
        row("性别", input.gender),
        row("节气月", chart.solarMonth),
        row("时辰", chart.hourBranchName),
        row("命宫地支", chart.mingGongBranchName),
        row("上升", chart.ascendantText),
        row("中天", chart.midheavenText),
        row("立命", chart.limingText),
        row("宿界口径", natalRec.mansionSystem),
        row("星历来源", natalRec.source),
        row("儒略日", natalRec.jd),
      ],
    },
    {
      title: "星曜",
      rows: planets.map((rawPlanet) => {
        const planet = asRecord(rawPlanet);
        return row(String(planet?.name ?? ""), {
          星次: planet?.signChinese,
          西座: planet?.signWestern,
          星度: planet?.signDegreeText,
          宿度: planet?.mansionText ?? planet?.mansion,
          黄经: planet?.longitudeText,
          纬度: planet?.latitudeText,
          五行: planet?.element,
          状态: planet?.status,
          岐度: planet?.isQidu ? "是" : "否",
        });
      }),
    },
    {
      title: "十二宫",
      rows: houses.map((rawHouse) => {
        const house = asRecord(rawHouse);
        return row(String(house?.name ?? ""), {
          地支: house?.branchName,
          星次: house?.signChinese,
          宫头: house?.cuspText,
          星曜: Array.isArray(house?.planets) ? house.planets : [],
        });
      }),
    },
    ...mansions.slice(0, 2).map((rawSystem) => {
      const system = asRecord(rawSystem);
      const sysPlanets = Array.isArray(system?.planets) ? system.planets : [];
      return {
        title: `${String(system?.label || "")}宿度`,
        rows: sysPlanets.map((rawPlanet) => {
          const planet = asRecord(rawPlanet);
          return row(String(planet?.name ?? ""), {
            五行: planet?.mansionElement,
            入宿: planet?.mansionName,
            入宿度: planet?.mansionDegree,
          });
        }),
      };
    }),
  ];
  return { sections: sections.filter((section) => section.rows.length > 0) };
}
