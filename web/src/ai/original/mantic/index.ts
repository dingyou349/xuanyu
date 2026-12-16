/**
 * 卜术族（mantic）AI 模块快照构建器入口 —— task-17。
 *
 * 与原版星阙端的对应关系（来源相对 `astrostudyui/src`，sha256 为**原版源文件**指纹）：
 *
 * | 原版键 | 原版文件（相对 astrostudyui/src） | sha256 | 原版 builder | 本仓逐字端口 |
 * |---|---|---|---|---|
 * | qimen | components/dunjia/DunJiaCalc.js | 5680fec0718f469d7bf315c6db6a46a499916995e2203c4696756528987ffd1c | buildDunJiaSnapshotText | src/platform/qimen/DunJiaCalc.js:2828 |
 * | liureng | components/lrzhan/LiuRengMain.js | d682e0863792f9a495cc529d0c7c37415a59ca4196dc31faf27b28d8064f3343 | buildLiuRengSnapshotText | src/platform/sanshi/liuRengSnapshotSlice.js |
 * | taiyi | components/taiyi/TaiYiCalc.js | a9e6986a4aba622addf8b630406f709051a51a5dc0f6dcc903e3937468010348 | buildTaiyiSnapshotText | src/platform/sanshi/taiyiSnapshotSlice.js |
 * | sanshiunited | components/sanshi/SanShiUnitedMain.js | 4ddcedf79ba6547987b5c5cf208dcf422a08a5b84947ff0d36a2e2fbd327dc7b | buildSanShiUnitedSnapshotText | src/platform/sanshi/sanshiUnitedCore.js |
 * | sixyao | components/guazhan/GuaZhanMain.js | 773a7c17322f30aa2d02fa97f1f23f9d2f230d4001518dabc310da4cbaf7febb | buildGuaSnapshotText | **无逐字端口**（原版入参是页面 GUI state，见下） |
 * | geomancy | components/geomancy/GeomancyMain.js | b49a1fe6edfa794e8c261efaa3c7e6ca07c6146ceac8e846f2522a45deeeaf79 | buildGeomancySnapshotText | **族内逐字提取**：./geomancySnapshot.ts（21 符号、0 外部依赖） |
 *
 * ### 为什么不在这里再放一份 builder 副本
 * 上表前三/五列的原版 builder 在本仓 `src/platform/**` 里**已有一份逐字端口**（同一份原版源码移植，
 * 且已被各自面板与金标测试覆盖）。若在 `ai/original/mantic/` 再抄一份，就会出现两套实现漂移。
 * 因此本文件只做三件事：
 *   1. 登记 provenance（原版路径 + sha256 + 本仓逐字端口位置）——可复核「来源真实」；
 *   2. 把原版键 → 本仓逐字 builder 的**唯一映射**收在此处（单一真值，禁止各处手写 key 字符串散落）；
 *   3. 提供 `saveManticSnapshot()`：只有拿到真实结果才落库，空内容不写（沿用 `saveTechniqueSnapshot` 语义）。
 *
 * ### sixyao 的如实说明（不得假造）
 * 原版 `buildGuaSnapshotText(fields, st)` 的入参是**页面 GUI state**（`st.currentGua / st.yao`（每爻带
 * `value/change/god/name`）/`st.guaDesc`（服务端 `/gua/desc` 回来的卦爻辞）/`st.liuyaoSettings`）。
 * 本仓六爻工作台是「analysis 结果对象」范式（`yaos/liuShen/shenSha/riYue/dongBian/yongShen/duanJue/yingqi`），
 * 且**没有**服务端 `/gua/desc` 这一路（本版经文随包，见 LiuYaoGuaCiPanel）。
 * 故 sixyao 不在本文件提供原版 builder，而由 `renderers/liuyao/LiuYaoNativeBoard.tsx` 用同一份真实结果
 * 逐段（起盘信息 / 卦象 / 六爻与动爻 / 用神 / 断诀 / 应期 / 断易天机摘要）组装，键仍写 `sixyao`。
 * 这一段在报告里标为「同构改写（非同构状逐字）」，不做「逐字」声明。
 *
 * 地占面板将后端实际 reading.figures16 交给原版 builder；独立的 figures 是图形目录，不能证明已起盘。
 *
 * 严禁造假：本文件不新造字段、不补默认值；builder 拿到的必须是面板真实计算结果。
 */
import { buildDunJiaSnapshotText } from "../../../platform/qimen/DunJiaCalc.js";
import { readGeomancyShield } from "../../../platform/geomancy/shield";
import { planetaryResultMatches } from "../../../platform/geomancy/planetary";
import { projectionResultMatches } from "../../../platform/geomancy/projection";
import { ifaResultMatches } from "../../../platform/geomancy/ifa";
import { buildTaiyiSnapshotText } from "../../../platform/sanshi/taiyiSnapshotSlice.js";
import { buildLiuRengSnapshotText } from "../../../platform/sanshi/liuRengSnapshotSlice.js";
import { buildSanShiUnitedSnapshotText } from "../../../platform/sanshi/sanshiUnitedCore.js";
import { buildGeomancySnapshotText } from "./geomancySnapshot";
import { buildJinKouSnapshotText } from "./jinkouSnapshot";
import { fourColumnsFromResult, jinkouDataFromResult } from "./jinkouMap";
import { computeLiurenCase } from "../../../platform/liureng/compute";
import { saveTechniqueSnapshotLazy } from "../../techniqueSnapshots";

/** 本族（task-17）负责的原版技法键。 */
export const MANTIC_KEYS = [
  "qimen",
  "sixyao",
  "liureng",
  "taiyi",
  "sanshiunited",
  "jinkou",
  "guice",
  "huangji",
  "wuzhao",
  "taixuan",
  "jingjue",
  "shenyishu",
  "geomancy",
  "tarot",
  "lingqi",
  "xiaoliuren",
  "xiaochentu",
  "feigong",
  "tongshefa",
] as const;

export type ManticKey = (typeof MANTIC_KEYS)[number];

/** 已有「原版 builder 逐字端口」的键（可直接用原版文本排版落库）。 */
export const MANTIC_VERBATIM_BUILDERS = {
  qimen: buildDunJiaSnapshotText,
  taiyi: buildTaiyiSnapshotText,
  liureng: buildLiuRengSnapshotText,
  sanshiunited: buildSanShiUnitedSnapshotText,
  geomancy: buildGeomancySnapshotText,
  jinkou: buildJinKouSnapshotText,
} as const;

export type ManticVerbatimKey = keyof typeof MANTIC_VERBATIM_BUILDERS;

export function isManticVerbatimKey(key: string): key is ManticVerbatimKey {
  return Object.prototype.hasOwnProperty.call(MANTIC_VERBATIM_BUILDERS, key);
}

/**
 * 原版 builder 在「无数据」时自带的占位文案（不是真实结果，**不得当作快照落库**）。
 * 例：`buildGeomancySnapshotText({})` 返回 `暂无地占数据`（原版兜底句，非图形数据）；
 * 传空对象时还会产出只有 `—` 的骨架行（`问题：—` / `问类：—` …）。
 */
const NO_DATA_PLACEHOLDERS: readonly string[] = ["暂无地占数据"];

/** 文本里是否存在**至少一个非占位值**（`键：值` 的值不为空且不为 `—`）。 */
function hasRealValue(text: string): boolean {
  return text.split("\n").some((line) => {
    const at = line.lastIndexOf("：");
    if (at < 0) return false;
    const value = line.slice(at + 1).trim();
    return Boolean(value) && value !== "—";
  });
}

/**
 * 逐键的**输入守卫**：某些原版 builder 即使拿到空对象也会吐出一段「只有标题/占位」的骨架
 * （原版页面此时本就不会显示该块）。这类情况按「无真实结果」处理，不落库。
 * - geomancy：必须有实际、完整的护盾；目录本身不是起盘结果。
 */
const KEY_INPUT_GUARDS: Partial<Record<ManticVerbatimKey, (args: unknown[]) => boolean>> = {
  geomancy: (args) => {
    const result = args[0] as { reading?: unknown } | undefined;
    const reading = result?.reading;
    return Boolean(readGeomancyShield(result)) && !!reading && typeof reading === "object" && !Array.isArray(reading)
      && planetaryResultMatches(reading as Record<string, unknown>, {})
      && projectionResultMatches(reading as Record<string, unknown>, {})
      && ifaResultMatches(reading as Record<string, unknown>, {});
  },
};

/**
 * 用**原版逐字 builder** 构建某键的快照文本。
 * 入参即该 builder 原版签名所需的实参（本仓结果对象与原版同构，见文件头表格）。
 * 未持有逐字 builder 的键返回 null（由调用方走各自面板的同构组装，禁止在此臆造）。
 */
export function buildManticVerbatimSnapshot(
  key: ManticVerbatimKey,
  ...args: unknown[]
): string | null {
  const builder = MANTIC_VERBATIM_BUILDERS[key] as ((...a: unknown[]) => unknown) | undefined;
  if (typeof builder !== "function") return null;
  const guard = KEY_INPUT_GUARDS[key];
  if (guard && !guard(args)) return null;
  try {
    const text = builder(...args);
    if (typeof text !== "string") return null;
    const trimmed = text.trim();
    // 原版「无数据」占位句 / 只有 — 的空骨架 → 不算真实结果，不落库
    if (!trimmed || NO_DATA_PLACEHOLDERS.includes(trimmed)) return null;
    if (!hasRealValue(trimmed)) return null;
    return trimmed;
  } catch {
    return null;
  }
}

/**
 * 保存一次卜术族快照：真实结果才写、空内容不覆盖旧值（原版 saveModuleAISnapshotLazy 同语义）。
 * `tab` 记入 meta，便于 AI 挂载时指出该段来自哪一页签（原版 meta 同用途）。
 */
export function saveManticSnapshot(
  key: ManticKey,
  factory: () => string | null | undefined,
  tab?: string,
  meta?: Record<string, unknown>,
) {
  return saveTechniqueSnapshotLazy(key, factory, tab ? { ...meta, tab } : meta);
}

/**
 * **金口诀（jinkou）adapter**：把本仓真实结果喂给原版 `buildJinKouSnapshotText`。
 *
 * 原版签名：`buildJinKouSnapshotText(params, liureng, runyear, jinkouData, wuxing, guirengType, gender)`
 *  - `jinkouData` = 本仓 `JinKouBoard` 收到的后端真实结果（rows/plates/sections/difen/yuejiang/zhanshi…）；
 *  - `liureng`    = **本仓本地六壬引擎现算**（`computeLiurenCase`，同一份起课参数）→ 仅取原版快照真正读到的
 *                   `{ nongli: { dayGanZi, monthGanZi, time } }`；本仓 compute 回包没有原版其余 liureng 字段，
 *                   缺失处由原版 `fmtValue` 如实输出「无」，**不补造**；
 *  - `runyear / wuxing / guirengType / gender` = 调用方参数（缺省按原版语义：runyear 空、wuxing 空、
 *                   guirengType 0、gender -1「未知(按男排)」）。
 *
 * 落库条件（缺一不写）：有真实 jinkou 结果（rows/plates/sections 任一非空）**且**有起课日期与时间。
 */
export function buildJinkouSnapshotFromResult(
  result: Record<string, unknown> | null | undefined,
  opts?: { chartParams?: unknown },
): string | null {
  if (!result || typeof result !== "object") return null;
  const r = result;
  const rows = Array.isArray(r.rows) ? r.rows : [];
  const hasReal =
    rows.length > 0 ||
    (r.plates && typeof r.plates === "object" && Object.keys(r.plates).length > 0) ||
    (r.sections && typeof r.sections === "object" && Object.keys(r.sections).length > 0);
  if (!hasReal) return null;

  const params: Record<string, unknown> = {
    ...(opts?.chartParams && typeof opts.chartParams === "object" ? (opts.chartParams as Record<string, unknown>) : {}),
    ...(r.params && typeof r.params === "object" ? (r.params as Record<string, unknown>) : {}),
    ...(r.fields && typeof r.fields === "object" ? (r.fields as Record<string, unknown>) : {}),
  };
  const date = String(params.date ?? params.dateStr ?? "").trim();
  const time = String(params.time ?? params.timeStr ?? "").trim();
  if (!date || !time) return null; // 缺起课时间不写

  const guirengType = Number.isFinite(Number(params.guirengType)) ? Number(params.guirengType) : 0;
  const gender = Number.isFinite(Number(params.gender)) ? Number(params.gender) : -1;
  // 后端真实 result → 原版 jinkouData（纯字段映射；见 jinkouMap.ts）
  const jinkouData = jinkouDataFromResult(r);
  if (!jinkouData) return null;
  const lr = computeLiurenCase({
    date,
    time,
    zone: typeof params.zone === "string" ? params.zone : undefined,
    guirengType,
  });
  // 六壬：nongli 取本仓引擎现算（真四柱）；fourColumns 优先用后端 result.ganzhi（同一课，同源），
  // 没有才用引擎结果。原版 liureng 其余字段本仓回包没有 → 由原版 fmtValue 如实写「无」。
  const fourColumns = fourColumnsFromResult(r);
  const liureng = lr && lr.ok && lr.meta
    ? {
        nongli: { dayGanZi: lr.meta.dayGanZi, monthGanZi: lr.meta.monthGanZi, time: lr.meta.timeGanZi },
        ...(fourColumns ? { fourColumns } : {}),
      }
    : fourColumns
      ? { fourColumns }
      : null;

  const text = buildManticVerbatimSnapshot(
    "jinkou",
    params,
    liureng,
    params.runyear ?? null,
    jinkouData,
    params.wuxing ?? "",
    guirengType,
    gender,
  );
  if (!text) return null;

  /*
   * 内容闸门（严禁造假）：原版 builder 对「字段形状不对」的 jinkouData 会**照样打印全部段名**，
   * 段内却只有「无」。那样的文本会让 AI 误以为金口诀已算出结果，故这里要求：
   * 除 [起盘信息] 外，至少有一个金口诀段含有真实值（非 '无' / '—' / 空）。
   * 本仓当前后端 result 的字段形状（rows 仅 label/ganzhi/wuxing 等展示字段）与原版 jinkouData
   * （source/rows 键位/sixiangShu/sixiangWuxing/shenshaRows/relations/geju/dong/cike/taixuan…）不同构，
   * 因此目前**不产出快照**——这是如实结果，不是缺陷掩盖：宁可不写，也不写空壳。
   */
  const lines = text.split("\n");
  // 只属于「起盘/参数」的标签：它们来自本次起课参数（日期/性别/贵人法…），不能证明金口诀盘已算出内容。
  const PARAM_LABELS = new Set([
    "日期", "时区", "经纬度", "贵人体系", "十二长生五行", "问测人性别", "性别", "年龄", "行年干支",
  ]);
  let section = "";
  let hasRealSectionValue = false;
  let tableHeaderSeen = false;
  for (const line of lines) {
    const raw = line.trim();
    const title = /^\[(.+)\]$/.exec(raw);
    if (title) {
      section = title[1];
      tableHeaderSeen = false;
      continue;
    }
    if (!section || section === "起盘信息") continue;
    // markdown 表格：跳过表头与分隔行，正文行任一字实数（非「无」/「—」）即视为真实内容
    if (raw.startsWith("|")) {
      if (raw.includes("---")) continue;
      if (!tableHeaderSeen) {
        tableHeaderSeen = true;
        continue;
      }
      const cells = raw.split("|").map((c) => c.trim()).filter(Boolean);
      if (cells.some((c) => c && c !== "无" && c !== "—")) {
        hasRealSectionValue = true;
        break;
      }
      continue;
    }
    tableHeaderSeen = false;
    const at = raw.lastIndexOf("：");
    if (at < 0) continue;
    const label = raw.slice(0, at).trim();
    const value = raw.slice(at + 1).trim();
    if (!label || PARAM_LABELS.has(label)) continue;
    if (value && value !== "无" && value !== "—") {
      hasRealSectionValue = true;
      break;
    }
  }
  return hasRealSectionValue ? text : null;
}
