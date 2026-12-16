/**
 * 奇门「固定核心」结果 → 板面 pan 的**纯字段映射**（task-27）。
 *
 * 背景（实测）：Web 模式奇门由固定核心计算，`result` 形状为
 * `{source, engine, mode, modeLabel, dateStr, timeStr, qijuMethod, school, selected, raw, allRaw, sections, capabilities}`，
 * **没有** `pan` 字段。本文件把 `selected`（时家全字段 / 金函十三项）与 `allRaw`（各家族）机械映射成
 * 渲染层需要的 pan：`{cells[9], options, sections, families, primaryFamily, isJinhan, jinhan}`。
 *
 * 铁律（严禁造假）：
 * - 只搬真实字段；核心没返回的字段一律空串（渲染层显示「未取数」），绝不补默认值、绝不生成示例盘；
 * - `provenance` 只描述**真实来源**（如 `kinqimen-core-golden`），绝不把核心盘标成 Rust 原版；
 * - 地支→九宫的落宫仅用于「马星/十二神落宫」这类**位置换算**（子坎、丑寅艮、卯震、辰巳巽、午離、未申坤、酉兌、戌亥乾），
 *   不产生任何数值判语。
 */
/** 单宫板面数据（核心字段；未返回的为空串）。 */
export interface QimenCoreCell {
  palaceNum: number;
  palaceName: string;
  palaceFullName: string;
  isCenter: boolean;
  tianGan: string;
  diGan: string;
  door: string;
  star: string;
  /** 九星别名：金函面板/旧板面读 tianXing（与 star 同值，仅字段名兼容） */
  tianXing: string;
  god: string;
  maXing: string;
  changSheng: string;
  isZhiFu: boolean;
  isZhiShi: boolean;
}

/** allRaw 里的一个家族（時家/刻家/年家/月家/金函…）。 */
export interface QimenCoreFamily {
  key: string;
  label: string;
  /** 家族原始数据（对象/字符串皆可能，例如年家奇門 = "陰七局"） */
  data: unknown;
}

/** 核心 sections 的一段（起盘/值符值使/九宫/马星/长生运/金函玉镜/刻家奇门/年家）。 */
export interface QimenCoreSection {
  title: string;
  rows: Array<{ label: string; value: string }>;
}

/** 板面 pan（核心归一结果）。 */
export interface QimenCorePan {
  core: true;
  /** 真实来源标识，如 `kinqimen-core-overall`（绝不写 rust 字样） */
  provenance: string;
  engine: string;
  mode: string;
  modeLabel: string;
  dateStr: string;
  timeStr: string;
  realSunTime: string;
  jiedelta: string;
  ganzhi: string;
  juText: string;
  jieqiText: string;
  xunShou: string;
  xunKong: Record<string, unknown>;
  maXing: Record<string, unknown>;
  cells: QimenCoreCell[];
  options: {
    paiPanType: number;
    qimenMode: string;
    paiPanLabel: string;
    qijuMethod: string;
    school: string;
  };
  sections: QimenCoreSection[];
  families: QimenCoreFamily[];
  primaryFamily: string;
  isJinhan: boolean;
  jinhan?: {
    ju: string;
    heShen: string[];
    stars: Record<string, unknown>;
    doors: Record<string, unknown>;
    gods: Record<string, unknown>;
    yearFamily: string;
    dayGz: string;
    pantype: string;
  };
}

/** 九宫基本信息（洛书数序）。 */
const CORE_PALACES: ReadonlyArray<{ num: number; name: string; full: string; isCenter?: boolean }> = [
  { num: 1, name: "坎", full: "坎一宫" },
  { num: 2, name: "坤", full: "坤二宫" },
  { num: 3, name: "震", full: "震三宫" },
  { num: 4, name: "巽", full: "巽四宫" },
  { num: 5, name: "中", full: "中五宫", isCenter: true },
  { num: 6, name: "乾", full: "乾六宫" },
  { num: 7, name: "兌", full: "兌七宫" },
  { num: 8, name: "艮", full: "艮八宫" },
  { num: 9, name: "離", full: "離九宫" },
];

/** 地支 → 九宫数（仅用于把马星/十二神等落到宫位；标准洛书地支分局）。 */
export const ZHI_TO_PALACE: Readonly<Record<string, number>> = {
  子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4, 午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6,
};

const isRec = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const obj = (v: unknown): Record<string, unknown> => (isRec(v) ? v : {});

/** 中文键别名（核心/本地可能用繁简不同写法）。 */
function pick(map: unknown, names: readonly string[]): unknown {
  const m = obj(map);
  for (const n of names) {
    if (m[n] !== undefined && m[n] !== null && m[n] !== "") return m[n];
  }
  return undefined;
}

/** 该 result 是否是「固定核心」形状（有 selected/allRaw 但没有本地 pan）。 */
export function isQimenCoreResult(result: unknown): boolean {
  const r = obj(result);
  if (isRec(r.pan)) return false;
  return isRec(r.selected) || isRec(r.allRaw);
}

/** 家族键：去掉括号注记并转成稳定的 slug（用于 tab key）。 */
function familyKey(label: string): string {
  return label.replace(/[（(].*?[)）]/g, "").trim();
}

function familyLabel(label: string): string {
  return label.trim();
}

export interface CoreNormalizeInput {
  /** 起课参数（date/time/zone/qijuMethod/school/paiPanType…），仅用于 options 展示，不参与推算 */
  params?: Record<string, unknown> | null;
}

/**
 * 核心 result → 板面 pan（纯映射）。
 * 返回 null 表示既非核心形状也无可用 selected。
 */
export function normalizeQimenCoreResult(result: unknown, input?: CoreNormalizeInput): QimenCorePan | null {
  const r = obj(result);
  if (!isRec(r.selected) && !isRec(r.allRaw)) return null;
  const selected = obj(r.selected);
  const allRaw = obj(r.allRaw);
  const engine = str(r.engine);
  const mode = str(r.mode);
  const modeLabel = str(r.modeLabel);
  const params = obj(input?.params);

  // 家族表（allRaw 的每个键就是一个家族；時家奇門即主盘来源）
  const families: QimenCoreFamily[] = Object.keys(allRaw).map((label) => ({
    key: familyKey(label),
    label: familyLabel(label),
    data: allRaw[label],
  }));
  const primary =
    families.find((f) => /時家|时家/.test(f.label)) ??
    families.find((f) => f.key === familyKey(str(r.modeLabel))) ??
    families[0] ??
    null;

  const sections: QimenCoreSection[] = Array.isArray(r.sections)
    ? r.sections
        .filter((s): s is Record<string, unknown> => isRec(s) && typeof s.title === "string")
        .map((s) => ({
          title: String(s.title),
          rows: (Array.isArray(s.rows) ? s.rows : [])
            .filter(isRec)
            .map((row) => ({ label: str(row.label), value: str(row.value) })),
        }))
    : [];

  const shadowGan = mode === "golden" || (!pick(selected, ["天盤", "天盘"]) && Boolean(pick(selected, ["局", "鶴神", "鹤神"])));
  const tianMap = obj(pick(selected, ["天盤", "天盘"]));
  const diMap = obj(pick(selected, ["地盤", "地盘"]));
  const menMap = obj(pick(selected, ["門", "门"]));
  const xingMap = obj(pick(selected, ["星"]));
  const shenMap = obj(pick(selected, ["神"]));
  const changMap = obj(pick(selected, ["長生運", "长生运"]));
  const tianChang = obj(pick(changMap, ["天盤", "天盘"]));
  const zhiFu = obj(pick(selected, ["值符值使", "值符值使"]));
  const zfPair = zhiFu["值符星宮"] ?? zhiFu["值符星宫"];
  const zsPair = zhiFu["值使門宮"] ?? zhiFu["值使门宫"];
  const zhiFuPalace = str(Array.isArray(zfPair) ? zfPair[1] : "");
  const zhiShiPalace = str(Array.isArray(zsPair) ? zsPair[1] : "");
  const maXing = obj(pick(selected, ["馬星", "马星"]));
  // 马星 → 宫位（只是位置换算）
  const horseByPalace: Record<number, string> = {};
  for (const [label, zhi] of Object.entries(maXing)) {
    const palaceNum = ZHI_TO_PALACE[str(zhi)];
    if (palaceNum) horseByPalace[palaceNum] = str(label);
  }

  const cells: QimenCoreCell[] = CORE_PALACES.map((p) => {

    // 长生：原版 天盤: {宫: {干: 长生}} —— 取该宫下的第一个（也是唯一）干位
    const ksObj = obj(tianChang[p.name]);
    const ksKeys = Object.keys(ksObj);
    const changSheng = ksKeys.length ? str(ksObj[ksKeys[0]]) : "";
    return {
      palaceNum: p.num,
      palaceName: p.name,
      palaceFullName: p.full,
      isCenter: Boolean(p.isCenter),
      tianGan: str(pick(tianMap, [p.name])),
      diGan: str(pick(diMap, [p.name])),
      door: str(pick(menMap, [p.name])),
      star: str(pick(xingMap, [p.name])),
      tianXing: str(pick(xingMap, [p.name])),
      god: str(pick(shenMap, [p.name])),
      maXing: horseByPalace[p.num] ?? "",
      changSheng,
      isZhiFu: Boolean(zhiFuPalace) && str(zhiFuPalace) === p.name,
      isZhiShi: Boolean(zhiShiPalace) && str(zhiShiPalace) === p.name,
    };
  });

  // 金函（日家）数据：golden 模式直接来自 selected；overall 模式来自 allRaw 的金函家族
  const goldenFamily = families.find((f) => /金函/.test(f.label));
  const jinhanSource = shadowGan
    ? selected
    : goldenFamily
      ? obj(goldenFamily.data)
      : {};
  const heShenRaw = pick(jinhanSource, ["鶴神", "鹤神"]);
  const juRaw = str(pick(jinhanSource, ["局"]));
  const yearRaw = str(pick(jinhanSource, ["年家"]));
  // 只有「金函视图」才走金函面板：golden 模式 / selected 本身是金函形状（有局+鶴神、无天盘）/ 用户显式选金函盘(6)。
  // 综合盘（overall）主盘是时家，金函只是 allRaw 里的一个家族 → 不得整盘当金函。
  const isJinhan = mode === "golden" || shadowGan || Number(params?.paiPanType) === 6;
  const jinhan = isJinhan && juRaw
    ? {
        ju: juRaw,
        heShen: Array.isArray(heShenRaw) ? (heShenRaw as unknown[]).map((v) => str(v)) : [],
        stars: obj(pick(jinhanSource, ["星"])),
        doors: obj(pick(jinhanSource, ["門", "门"])),
        gods: obj(pick(jinhanSource, ["神"])),
        yearFamily: yearRaw,
        dayGz: extractDayGz(str(pick(selected, ["干支"]))),
        pantype: juRaw,
      }
    : undefined;

  const paramsOpts = obj(params.options);
  const pan: QimenCorePan = {
    core: true,
    provenance: `${engine || "kinqimen"}-core-${mode || "unknown"}`,
    engine,
    mode,
    modeLabel,
    dateStr: str(r.dateStr),
    timeStr: str(r.timeStr),
    realSunTime: str(r.realSunTime),
    jiedelta: str(r.jiedelta),
    ganzhi: str(pick(selected, ["干支"])),
    juText: str(pick(selected, ["排局"])),
    jieqiText: str(pick(selected, ["節氣", "节气"])),
    xunShou: str(pick(selected, ["旬首"])),
    xunKong: obj(pick(selected, ["旬空"])),
    maXing,
    cells,
    options: {
      paiPanType: Number(params?.paiPanType ?? (isJinhan ? 6 : 3)),
      qimenMode: mode,
      paiPanLabel: modeLabel,
      qijuMethod: str(r.qijuMethod) || str(paramsOpts.qijuMethod),
      school: str(r.school) || str(paramsOpts.school),
    },
    sections,
    families,
    primaryFamily: primary?.key ?? "",
    isJinhan,
    jinhan,
  };
  return pan;
}

/** 从「己巳年丙子月丙寅日甲午時」式干支串里取「丙寅日」。 */
function extractDayGz(ganzhi: string): string {
  const m = /([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])\s*日/.exec(ganzhi);
  return m ? m[1] : "";
}

/**
 * 金函核心盘的文字快照（金函面板「完整原版盘文本」在无 Rust 原文时使用）。
 * 只写真实字段；核心未返回的（喜神/大吉方/吉时/传本文字）明确写「未取数」。
 */
export function buildCoreJinhanSnapshotText(pan: QimenCorePan | null | undefined): string {
  if (!pan || !pan.jinhan) return "";
  const j = pan.jinhan;
  const txt = (v: unknown) => (v === null || v === undefined || v === "" ? "未取数" : String(v));
  const lines = [
    `起局时间：${pan.dateStr ? `${pan.dateStr} ${pan.timeStr}`.trim() : "未取数"}`,
    `算法来源：${pan.provenance}`,
    `局：${txt(j.ju)}；日干支：${txt(j.dayGz)}；年家：${txt(j.yearFamily)}`,
    `鹤神（十六）：${j.heShen.length ? j.heShen.join("、") : "未取数"}`,
    `星（九宫）：${Object.entries(j.stars).map(([k, v]) => `${k}：${txt(v)}`).join("；") || "未取数"}`,
    `门（九宫）：${Object.entries(j.doors).map(([k, v]) => `${k}：${txt(v)}`).join("；") || "未取数"}`,
    `神（十二支）：${Object.entries(j.gods).map(([k, v]) => `${k}：${txt(v)}`).join("；") || "未取数"}`,
    "九宫（核心字段）：",
    ...pan.cells
      .slice()
      .sort((a, b) => a.palaceNum - b.palaceNum)
      .map((c) => `· ${c.palaceNum}宫·${c.palaceName}：星 ${txt(c.star)}；门 ${c.isCenter ? "（中宫无门）" : txt(c.door)}`),
    "喜神方：未取数；大吉方：未取数；吉时：未取数（核心金函未返回，不臆造）",
  ];
  return lines.join(String.fromCharCode(10));
}
