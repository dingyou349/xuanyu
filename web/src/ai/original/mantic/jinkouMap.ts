/**
 * 金口诀（jinkou）后端结果 → 原版 `jinkouData` 的**纯字段映射**（task-17 续）。
 *
 * 原版 `jinkouData` 由 `components/jinkou/JinKouCalc.js:2549-2550, 2636-2637` 用
 * `buildJinKouSixiangShu(rows)` / `buildJinKouSixiangWuxing(rows, wangElem)` 从**四位行**拼出，
 * 本文件按同一口径把本仓后端 result 的真实字段搬过去：
 *   - `rows[]`（label 人元/贵神/将神/地分；每行 gan/content/branch/shenjiang/element/power/kong…）
 *     → 原版 rows（原版 速览/四位 段读 `content/shenjiang/power/kong`）；
 *   - 四象所属表：每行的「亲属/君臣·主客/天地/官禄财/内外/身体」六列取自原版文档表
 *     `JINKOU_SIXIANG_SHU[label]`（`jinkouDoc.ts` 逐字提取，sha256 见其文件头）——是**原版文案**，不是我们编的；
 *   - 四象五行表：每行五行对应的「天时/地理/人事/病源」取自原版 `JINKOU_SIXIANG_WUXING[elem]`；
 *     主象取「旺」之五行（来自 result 行的 power 字段），天气文案取原版 `JINKOU_TIANQI_TEXT[mainElem]`；
 *   - 四柱：result.ganzhi{year,month,day,time} → 原版 `liureng.fourColumns`（供 [起盘信息] 的四柱行）。
 *
 * 严禁造假：本文件只搬字段与查原版文档表；result 里没有的键一律不造（原版 `fmtValue` 会写「无」）。
 */
import {
  JINKOU_SIXIANG_SHU,
  JINKOU_SIXIANG_WUXING,
  JINKOU_TIANQI_TEXT,
} from "./jinkouDoc";

type UnknownRecord = Record<string, unknown>;

const SI_XIANG_SHU_MAP = JINKOU_SIXIANG_SHU as Record<string, Record<string, string>>;
const SI_XIANG_WUXING_MAP = JINKOU_SIXIANG_WUXING as Record<string, Record<string, string>>;
const TIANQI_TEXT_MAP = JINKOU_TIANQI_TEXT as Record<string, string>;

/** 原版 rows 行（builder 读 label/content/shenjiang/power/kong/gan/…）。 */
export type MappedJinkouRow = {
  label: string;
  gan: string;
  zhi: string;
  content: string;
  shenjiang: string;
  elem: string;
  power: string;
  kong: string;
};

function text(value: unknown): string {
  if (value === undefined || value === null) return "";
  const s = String(value).trim();
  return s === "-" || s === "—" ? "" : s;
}

/** 取一位的四位行（后端字段名兼容 branch/zhi、element/elem）。 */
export function mapJinkouRows(result: UnknownRecord | null | undefined): MappedJinkouRow[] {
  const rows = Array.isArray(result?.rows) ? (result!.rows as UnknownRecord[]) : [];
  return rows
    .filter((r) => r && typeof r === "object")
    .map((r) => ({
      label: text(r.label),
      gan: text(r.gan),
      zhi: text(r.branch ?? r.zhi ?? r.content),
      content: text(r.content ?? r.ganZhi ?? r.ganzhi),
      shenjiang: text(r.shenjiang),
      elem: text(r.element ?? r.elem),
      power: text(r.power),
      kong: text(r.kong),
    }));
}

/** 四象所属表（原版 buildJinKouSixiangShu 同口径）。 */
export function sixiangShuFromRows(rows: MappedJinkouRow[]): UnknownRecord[] {
  return rows.map((r) => {
    const attr = SI_XIANG_SHU_MAP[r.label] || {};
    return {
      label: r.label,
      ganzhi: `${r.gan}${r.zhi || r.content}`,
      shenjiang: r.shenjiang,
      elem: r.elem,
      power: r.power,
      qinshu: attr.qinshu || "—",
      junchen: attr.junchen || "—",
      tiandi: attr.tiandi || "—",
      guanlucai: attr.guanlucai || "—",
      neiwai: attr.neiwai || "—",
      shenti: attr.shenti || "—",
    };
  });
}

/** 四象五行表（原版 buildJinKouSixiangWuxing 同口径：主象=旺之五行）。 */
export function sixiangWuxingFromRows(rows: MappedJinkouRow[]): UnknownRecord {
  const list = rows.map((r) => {
    const doc = SI_XIANG_WUXING_MAP[r.elem] || {};
    return {
      label: r.label,
      elem: r.elem,
      kong: /空/.test(r.kong),
      tianshi: doc.tianshi || "—",
      dili: doc.dili || "—",
      renshi: doc.renshi || "—",
      bingyuan: doc.bingyuan || "—",
    };
  });
  const mainElem = rows.find((r) => /旺/.test(r.power))?.elem || "";
  const bingList = list.filter((it) => it.elem && it.bingyuan !== "—");
  return {
    rows: list,
    mainElem,
    tianqiText: mainElem && TIANQI_TEXT_MAP[mainElem] ? TIANQI_TEXT_MAP[mainElem] : "",
    bingText: bingList.length ? bingList.map((it) => `${it.label}${it.elem}主${it.bingyuan}`).join("；") : "",
    hasKong: list.some((it) => it.kong),
  };
}

/** result.ganzhi → 原版 liureng.fourColumns（只供四柱行；缺则不写）。 */
export function fourColumnsFromResult(result: UnknownRecord | null | undefined): UnknownRecord | null {
  const gz = (result?.ganzhi || null) as UnknownRecord | null;
  if (!gz) return null;
  const col = (v: unknown) => {
    const t = text(v);
    return t ? { ganzi: t } : null;
  };
  const four = { year: col(gz.year), month: col(gz.month), day: col(gz.day), time: col(gz.time) };
  return four.year || four.month || four.day || four.time ? four : null;
}

/**
 * 组装原版 `jinkouData`（只放真实可得字段；其余键不出现 → 原版写「无」）。
 * 返回 null 表示 result 里连四位行都没有（无可映射内容）。
 */
export function jinkouDataFromResult(result: UnknownRecord | null | undefined): UnknownRecord | null {
  const rows = mapJinkouRows(result);
  if (!rows.length) return null;
  const data: UnknownRecord = {
    // 原版所有段落都以 jinkouData.ready 为闸（buildJinKouSnapshotText:156/176/…）——
    // 有四位行即视为后端已成盘（真实结果），置 true；无行时上面已返回 null。
    ready: true,
    rows: (result!.rows as UnknownRecord[]).map((r, i) => ({
      ...rows[i],
      // 原版四位表末列「纳音」直接读 row.nayin（缺则空 → 由 pushMdRows 写 —）
      ...(text(r.nayin) ? { nayin: text(r.nayin) } : {}),
    })),
    // 原版速览/四位段读 topInfo（地分/月将/占时/空亡/四大空亡）
    topInfo: {
      diFen: text(result!.difen),
      yuejiang: text(result!.yuejiang),
      zhanshi: text(result!.zhanshi),
      xunKong: text(result!.xunKong),
      siDaKong: text(result!.siDaKong),
    },
    sixiangShu: sixiangShuFromRows(rows),
    sixiangWuxing: sixiangWuxingFromRows(rows),
  };
  // 用爻：后端已判定（label/sign/reason）→ 原样沿用
  if (result!.yongYao && typeof result!.yongYao === "object") data.yongYao = result!.yongYao;
  // 原版 result 若已带这些字段（后端将来补齐），直接沿用真实值
  for (const key of ["source", "plates", "platesNote", "schools"]) {
    if (result && result[key] !== undefined) data[key] = result[key];
  }
  return data;
}
