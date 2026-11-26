/**
 * 数术族 B（task-25）形状适配层 + 落库入口。
 *
 * 原则（与任务口径一致）：**只搬形状、不产数值**。
 *   - 输入一律是本仓面板已拿到的真实结果（原生响应 / 面板模型）；
 *   - 缺字段就留缺：builder 里对应段由原版自身兜底（`无数据`/省略段），或整键不写；
 *   - 空文本一律不写（不覆盖旧快照）。
 *
 * 逐字 builder（本任务随包，文件头带原版路径 + sha256）：
 *   canping → ./canpingLocal.js   buildSnapshotText(result, opts)
 *   heluo   → ./heluoLocal.js     buildSnapshotText(chart, jg, dy, extra)
 *   zhengchuan → ./zhengchuanSnapshot.js  buildZhengChuanSnapshotText(model, verses)
 */
import { buildSnapshotText as buildCanpingText } from "./canpingLocal.js";
import { buildSnapshotText as buildHeluoText } from "./heluoLocal.js";
import { buildZhengChuanSnapshotText } from "./zhengchuanSnapshot.js";
import { saveTechniqueSnapshot } from "../../techniqueSnapshots";

type Rec = Record<string, any>;

const has = (v: unknown) => v !== undefined && v !== null && v !== "";

/** 数术族 B 三个键的落库入口（空内容不写，语义同 saveTechniqueSnapshot）。 */
export function saveShusuanBSnapshot(key: "canping" | "heluo" | "zhengchuan", text: string | null | undefined, meta?: Rec) {
  const content = `${text ?? ""}`.trim();
  if (!content) return null;
  return saveTechniqueSnapshot(key, content, { tab: "shusuan", source: "shusuan-b", ...(meta || {}) });
}

/* ───────────────────────────── canping ───────────────────────────── */

/**
 * 原生参评模型 → 原版 buildSnapshotText 入参。
 *
 * 原版 CanPingMain：`const m = getModel(); text = buildSnapshotText(m.r, { liunianRows })`。
 * 本仓原生盘（chart.kind === 'canping' 的 `chart.result`）已是同一套字段
 * （element/partName/method/dayPalaceBranch/mingGong/benming.verses/qiyunAge/dayunRule/dayun/fourPillars），
 * 故此处只做「四柱字段名归一」：原生可能用 nativePillars（year/month/day/hour）或 fourPillars（yearGz/monthBranch…）。
 */
export function canpingModelFromNative(native: Rec | null | undefined): Rec | null {
  if (!native || typeof native !== "object") return null;
  // 真实模型的最低要求：本命（含顺逆数与辞）+ 日宫支/命宫 + 大运数组 + 起运岁。
  const bm = native.benming;
  const verses = bm && bm.verses;
  // 顺逆「数」必须齐；顺逆「辞」允许为空串（原版条文确有缺辞例，builder 照原样输出 `逆 N：`）。
  if (!bm || !verses || !has(verses.numShun) || !has(verses.numNi)) return null;
  if (typeof verses.textShun !== "string" || typeof verses.textNi !== "string") return null;
  if (!has(native.dayPalaceBranch) || !has(native.mingGong)) return null;
  if (!Array.isArray(native.dayun)) return null;
  if (!Number.isFinite(Number(native.qiyunAge))) return null;

  const np = (native.nativePillars || {}) as Rec;
  const fp = (native.fourPillars || {}) as Rec;
  const fourPillars = {
    yearGz: fp.yearGz ?? np.year,
    monthBranch: fp.monthBranch ?? np.month,
    dayBranch: fp.dayBranch ?? np.day,
    hourBranch: fp.hourBranch ?? np.hour,
  };
  return { ...native, fourPillars };
}

/** 参评快照文本（真实模型齐才产；缺任一项 → null，调用方不写）。 */
export function canpingSnapshotFromNative(native: Rec | null | undefined, opts: Rec = {}): string | null {
  const model = canpingModelFromNative(native);
  if (!model) return null;
  const liunianRows = Array.isArray(opts.liunianRows) ? opts.liunianRows : null;
  try {
    const text = buildCanpingText(model, liunianRows ? { liunianRows } : {}) as string;
    return text && text.trim() ? text.trim() : null;
  } catch {
    return null;
  }
}

/* ───────────────────────────── heluo ───────────────────────────── */

/**
 * 原生河洛响应 → 原版 buildSnapshotText(chart, jg, dy, extra) 入参。
 *
 * 原版 HeLuoMain.getModel() 返回 { chart, jg, dy, extras }：chart 是本地引擎 calculate() 的返回。
 * 本仓原生响应 Result = { reading, daYun:{all}, selected, texts, ... }：
 *   - `reading` 与原版 chart 同字段（xian/hou/tian/di/tianGua/diGua/yangLing…）→ 直接作 chart；
 *   - `daYun.all` 与原版 dy.all 同字段（ageStart/ageEnd/gua/lines/pos/yang/yearStart）→ 直接作 dy；
 *   - 已验证原生 judgement.judge 提供命运篇，birth/solarTerm/extras 提供起卦详情；
 *   - extra 只搬真实值：birthYear 取起运反推或请求实值、season 取请求/响应实值，opts 用页面真实选项。
 */
export function heluoModelFromNative(native: Rec | null | undefined, request?: Rec | null): Rec | null {
  if (!native || typeof native !== "object") return null;
  const reading = (native.reading || native) as Rec;
  if (!reading || typeof reading !== "object") return null;
  if (!reading.xian || !reading.hou) return null;
  if (!has(reading.tian) || !has(reading.di)) return null;
  const req = (request || {}) as Rec;
  const chart: Rec = {
    ...reading,
    // yangLing 决定「顺逆」判词；原生 reading 缺则用请求里的真实阳令标志补位（不是推算）。
    yangLing: has(reading.yangLing) ? reading.yangLing : req.monthYangLing,
  };
  const dy = native.daYun && Array.isArray(native.daYun.all) ? native.daYun : null;
  const verified=native.analysisStatus === "verified";
  const judgement=verified && native.judgement && typeof native.judgement === "object" ? native.judgement : {};
  const jg=judgement.judge || (native.jiGuo && typeof native.jiGuo === "object" ? native.jiGuo : null);
  const birth=native.birth || {};
  const birthYear = Number(birth.ganzhiYearBase ?? req.birthYear) || undefined;
  const season = judgement.extras?.season || (req.opts && req.opts.season) || native.season || "";
  const detail=verified && birth.fourPillars && jg ? {fourPillars:birth.fourPillars,monthZhi:String(birth.fourPillars.month || "").slice(1),
    st:native.solarTerm,nayin:birth.yearNaYin,birthYear,extras:judgement.extras} : null;
  return { chart, jg, dy, extra: { opts: req.opts || {}, birthYear, season, detail } };
}

/** 河洛快照文本（真实模型齐才产；缺先天/后天卦或天地数 → null）。 */
export function heluoSnapshotFromNative(native: Rec | null | undefined, request?: Rec | null): string | null {
  const model = heluoModelFromNative(native, request);
  if (!model) return null;
  if (native?.analysisStatus === "verified" && typeof native.originalFullSnapshot === "string" &&
      ["[起命]","[命运篇]","[起卦详情]","[大限·岁运]","[流年·岁运]","[断验]"].every(section=>native.originalFullSnapshot.includes(section))) {
    return native.originalFullSnapshot.trim();
  }
  try {
    const text = buildHeluoText(model.chart, model.jg, model.dy, model.extra) as string;
    return text && text.trim() ? text.trim() : null;
  } catch {
    return null;
  }
}

/* ─────────────────────────── zhengchuan ─────────────────────────── */

/**
 * 神数正传「汇总模型」出口（只读汇总，不改各校面板算法）。
 *
 * 原版 ZhengChuanMain.getModel() 产出一个带 `school` 的模型（tieban/shaozi/dading/liuqin/xinyi），
 * 再交 buildZhengChuanSnapshotText 分派。本仓各校是独立面板，故由 ShuSuanBoard 汇总：
 * 传入「各校已产出的真实模型」，**按各校自己的 builder 前置**判定是否可用
 * （原版各校 builder 的前置各不相同，不能用统一的 benming 闸门）：
 *   tieban → r.benming（含 steps/items）
 *   shaozi → r.xianTian（五基础数据）
 *   dading → r.year.items / r.year.steps
 *   liuqin → r.shengxiao（steps/items）
 *   xinyi  → r.input.pillars（原版 builder 只读 input）
 * 共通前置：input.pillars 齐（四柱）。
 */
export function zhengchuanModelFromSchools(models: Rec | null | undefined): Rec | null {
  if (!models || typeof models !== "object") return null;
  const ready: Record<string, (m: Rec) => boolean> = {
    tieban: (m) => !!m.benming && typeof m.benming === "object",
    shaozi: (m) => !!m.xianTian && typeof m.xianTian === "object",
    dading: (m) => !!m.year && Array.isArray(m.year.items) && Array.isArray(m.year.steps),
    liuqin: (m) => !!m.shengxiao && typeof m.shengxiao === "object",
    xinyi: () => true,
  };
  for (const school of ["tieban", "shaozi", "dading", "liuqin", "xinyi"]) {
    const m = (models as Rec)[school];
    if (!m || typeof m !== "object") continue;
    if (m.school !== school) continue;
    if (!m.input || !Array.isArray(m.input.pillars) || !m.input.pillars.length) continue;
    if (!ready[school](m)) continue;
    return m;
  }
  return null;
}

/** 神数正传快照文本（汇总模型齐才产；无合格模型 → null）。 */
export function zhengchuanSnapshotFromSchools(models: Rec | null | undefined, verses: Rec = {}): string | null {
  const model = zhengchuanModelFromSchools(models);
  if (!model) return null;
  try {
    const text = buildZhengChuanSnapshotText(model, verses) as string;
    return text && text.trim() ? text.trim() : null;
  } catch {
    return null;
  }
}

/* ─────────────── 正传五校：只搬形状的原版包装模型（task-25） ─────────────── */

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const num = (v: unknown) => (Number.isFinite(Number(v)) && v !== "" && v !== null && v !== undefined ? Number(v) : undefined);

/**
 * 邵子神数：面板原生结果（reading/verses）+ 面板真实输入（inputs）→ 原版包装模型。
 * 原版 buildShaoziSnapshot 需要 input{pillars,gender,lunarMonth,lunarDay,isLeapMonth,fatherAge,motherAge}
 * + xianTian + tianMing/diMing/renMing（可选 dress/benming/houTian）。缺 input 或 xianTian → null。
 */
export function shaoziModelFromNative(native: Rec | null | undefined, inputs: Rec | null | undefined): Rec | null {
  if (!native || typeof native !== "object") return null;
  const reading = (native.reading || {}) as Rec;
  if (!reading || typeof reading !== "object" || !reading.xianTian) return null;
  const i = (inputs || {}) as Rec;
  const pillars = Array.isArray(i.pillars) ? i.pillars.filter((x: unknown) => typeof x === "string") : [];
  if (pillars.length !== 4) return null;
  const lunarMonth = num(i.lunarMonth);
  const lunarDay = num(i.lunarDay);
  if (lunarMonth === undefined || lunarDay === undefined) return null;
  return {
    school: "shaozi",
    input: {
      pillars,
      gender: str(i.gender) || "",
      lunarMonth,
      lunarDay,
      isLeapMonth: i.isLeapMonth === "yes" || i.isLeapMonth === true,
      fatherAge: num(i.fatherAge),
      motherAge: num(i.motherAge),
    },
    xianTian: reading.xianTian,
    tianMing: reading.tianMing,
    diMing: reading.diMing,
    renMing: reading.renMing,
    dress: reading.dress,
    benming: reading.benming,
    houTian: reading.houTian,
    verses: native.verses || {},
  };
}

/**
 * 大定神数：面板原生 NativeYear{derived,birthPillars,yearChain} → 原版包装模型。
 * 原版 buildDadingSnapshot 需要 input{pillars,dayun,xiaoyun,suijun,age} + year{items,steps}；
 * 缺三运/虚岁任一或 yearChain 不齐 → null（不补默认值）。
 */
export function dadingModelFromNative(native: Rec | null | undefined): Rec | null {
  if (!native || typeof native !== "object") return null;
  const chain = (native.yearChain || native.year) as Rec | undefined;
  if (!chain || !Array.isArray(chain.items) || !Array.isArray(chain.steps)) return null;
  const d = (native.derived || {}) as Rec;
  const dayun = str(d.dayun);
  const xiaoyun = str(d.xiaoyun);
  const suijun = str(d.suijun);
  const age = num(d.age);
  const pillars = Array.isArray(native.birthPillars) ? native.birthPillars : [];
  if (pillars.length !== 4) return null;
  if (dayun === undefined || xiaoyun === undefined || suijun === undefined || age === undefined) return null;
  return {
    school: "dading",
    input: { pillars, dayun, xiaoyun, suijun, age },
    derived: d,
    year: { items: chain.items, steps: chain.steps },
    month: native.month || null,
  };
}

/**
 * 六亲属相姓氏断：面板原生 SourceResult → 原版包装模型。
 * 原版 buildLiuqinSnapshot 需要 input{pillars,gender,lunarMonth,lunarDay,isLeapMonth} + shengxiao{steps,items}；
 * 实测原生响应只含 birthPillars/lunarMonth/isLeapMonth/shengxiao（无 lunarDay/gender），
 * 故除非调用方提供真实 supplement{lunarDay,gender}，否则返回 null —— 不补默认值。
 */
export function liuqinModelFromNative(native: Rec | null | undefined, supplement?: Rec | null): Rec | null {
  if (!native || typeof native !== "object") return null;
  const sx = native.shengxiao as Rec | undefined;
  if (!sx || !Array.isArray(sx.steps) || !sx.items) return null;
  const su = (supplement || {}) as Rec;
  const pillars = Array.isArray(native.birthPillars) ? native.birthPillars : [];
  const lunarMonth = num(native.lunarMonth);
  const lunarDay = num(su.lunarDay);
  if (pillars.length !== 4 || lunarMonth === undefined || lunarDay === undefined) return null;
  return {
    school: "liuqin",
    input: {
      pillars,
      gender: su.gender,
      lunarMonth,
      lunarDay,
      isLeapMonth: native.isLeapMonth === true,
    },
    shengxiao: sx,
    xingshi: native.xingshi,
    xuanji: native.xuanji,
    meta: native.meta,
  };
}

export { buildCanpingText, buildHeluoText, buildZhengChuanSnapshotText };
