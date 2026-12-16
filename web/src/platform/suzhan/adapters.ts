/**
 * 宿占（宿盘）数据入口 —— 移动端外壳（非原版代码）。
 *
 * 原版宿占的星历与宿界计算在服务端：前端 dispatch `astro/fetchByFields` 后拿到
 * `chart.fixedStarSu28`（28 宿距星赤经/黄经，按宿制档位算）与每个星体的 `su28`（入宿）。
 * 移动端复用真实本命盘接口 `astro.chart` 和其九档宿界（包含斗柄定房法）。
 * 一次谐波虽不改变星体经度，但会重建宫位，不能作为本命宫宿的来源。
 *
 * 本文件只做「取数 + 校验 + 组装」，任何一步拿不到真实数据都抛错，
 * 由面板显式显示「取数失败：<后端真实原因>」，绝不补造宿界、星曜或断语。
 * 桌面与网页通过 calculateChartNative 使用同一本命盘引擎。
 */
import { calculateChartNative } from "../tauriBridge";
import * as AstroText from "../../renderers/astroClassical/astroText.js";
import * as AstroConst from "../../renderers/astroClassical/astroConst.js";
import * as Su28Helper from "./Su28Helper.js";
import Su28Chart from "./Su28Chart.js";
import HouseSu from "./HouseSu.js";
import { msg } from "./suzhanCore.js";
import { buildSuzhanFields, type SuZhanBirth, type SuZhanFields, type SuZhanOptions, type SuZhanChartOptions } from "./fieldsAdapter";
import { customAyanamsaOf } from "../astro/astroCustomAyanamsa";
import type {
  HouseSuClassLike,
  HouseSuStarEntry,
  Su28ChartClassLike,
  Su28MansionFact,
  SuZhanAstrologyNativeResponse,
  SuZhanBaziNativeResponse,
  SuZhanBoardChartData,
  SuZhanChartBundle,
  SuZhanChartObject,
  SuZhanChartValue,
  SuZhanChartValueInput,
  SuZhanDrawingNongliRecord,
  SuZhanFixedStarSu28,
  SuZhanGuolaoZiGodsRow,
  SuZhanNongli,
  SuZhanNongliRecord,
} from "./suzhanTypes";

export type {
  SuZhanBirth,
  SuZhanFields,
  SuZhanOptions,
  SuZhanChartOptions,
  Su28MansionFact,
  SuZhanBoardChartData,
  SuZhanChartBundle,
  SuZhanChartObject,
  SuZhanChartValue,
  SuZhanChartValueInput,
  SuZhanDrawingNongliRecord,
  SuZhanFixedStarSu28,
  SuZhanNongli,
  SuZhanNongliRecord,
};

const isRec = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const SUZHAN_TRADITION_OBJECTS: readonly string[] = AstroConst.TRADITION_OBJECTS;

export const SUZHAN_DEFAULT_OPTIONS: SuZhanChartOptions = {
  // 原版 SuZhanInput 默认：星座外盘、方形盘、荀爽距星、八字起盘。
  szchart: 1,
  szshape: 1,
  doubingSu28: 0,
  houseStartMode: 0,
  // 分至盘默认同款：Alcabitus（chart_parameters::HOUSE_SYSTEMS 索引 1）+ 回归黄道(0)。
  hsys: 1,
  zodiacal: 0,
};

/** 圆盘和星座外盘依赖服务返回的完整十二星座分区；其他方盘不依赖它。 */
export function suzhanBoardSupport(szchart: number, szshape: number, chart?: unknown): { ok: boolean; reason?: string } {
  const needsSigns = Number(szshape) === 0 || Number(szchart) === 1;
  if (!needsSigns) return { ok: true };
  const signs = isRec(chart) ? chart.signsRA : undefined;
  const expected: readonly string[] = AstroConst.LIST_SIGNS;
  const valid = Array.isArray(signs) && signs.length === expected.length
    && signs.every((row: unknown, i: number) => {
      if (!isRec(row) || row.id !== expected[i]) return false;
      if (typeof row.ra !== "number" || !Number.isFinite(row.ra) || row.ra < 0 || row.ra >= 360) return false;
      if (i === 0) return true;
      const prev = signs[i - 1];
      return isRec(prev) && typeof prev.ra === "number" && row.ra > prev.ra;
    });
  return valid ? { ok: true } : { ok: false, reason: "此盘型需要完整的十二星座分区（signsRA），服务未返回有效数据。" };
}

/** 原版盘心和圆盘直接读取这些字段；缺项不能交给绘制器。 */
function drawingNongli(value: unknown): SuZhanDrawingNongliRecord | null {
  const text = (item: unknown): item is string => typeof item === "string" && item.trim().length > 0;
  if (!isRec(value)) return null;
  const bazi = isRec(value.bazi) ? value.bazi : null;
  const timePillar = bazi && isRec(bazi.time) ? bazi.time : null;
  const timeBranch = timePillar && isRec(timePillar.branch) ? timePillar.branch : null;
  if (!timePillar || !timeBranch
      || ![value.year, value.month, value.day, value.time, value.birth].every(text)
      || (value.birth as string).trim().split(/\s+/).length < 2
      || !["year", "month", "day", "time"].every((key) => {
        const pillar = bazi && isRec(bazi[key]) ? bazi[key] : null;
        return text(pillar?.ganzi) && text(pillar?.naying);
      })
      || !text(timeBranch.cell)
      || !"子丑寅卯辰巳午未申酉戌亥".includes(timeBranch.cell)
      || timeBranch.cell.length !== 1
      || !text(timePillar.ganzi)
      || value.time !== timePillar.ganzi
      || !timePillar.ganzi.endsWith(timeBranch.cell)) return null;

  // 圆盘只用这份表构造未显示的缓存；不修改原始响应，也不把缺失的神煞当成真实数据。
  const guolaoGods = bazi && isRec(bazi.guolaoGods) ? bazi.guolaoGods : {};
  const gods = guolaoGods.ziGods;
  const entries = isRec(gods) ? Object.entries(gods) : [];
  const ziGods: Record<string, SuZhanGuolaoZiGodsRow> = Object.fromEntries(
    entries.flatMap(([key, row]) =>
      isRec(row) && [row.goodGods, row.neutralGods, row.badGods].every(Array.isArray)
        ? [[key, { ...(row as SuZhanGuolaoZiGodsRow) }]]
        : [],
    ),
  );
  return {
    ...value,
    bazi: { ...bazi, guolaoGods: { ...guolaoGods, ziGods } },
  } as SuZhanDrawingNongliRecord;
}

/** 不把不同口径的备用四柱展示成原盘的盘心。 */
function sameKnownNongli(original: unknown, fallback: SuZhanDrawingNongliRecord): boolean {
  if (!isRec(original)) return true;
  const sameWhenKnown = (left: unknown, right: unknown) => left == null || left === "" || left === right;
  const origBazi = isRec(original.bazi) ? original.bazi : null;
  return (["year", "month", "day", "time", "birth", "leap"] as const).every(
    (key) => sameWhenKnown(original[key], fallback[key]),
  ) && (["year", "month", "day", "time"] as const).every((key) => {
    const left = origBazi && isRec(origBazi[key]) ? origBazi[key] : null;
    const leftBranch = left && isRec(left.branch) ? left.branch : null;
    const right = fallback.bazi[key];
    return sameWhenKnown(left?.ganzi, right?.ganzi)
      && sameWhenKnown(left?.naying, right?.naying)
      && sameWhenKnown(leftBranch?.cell, right?.branch?.cell);
  });
}

/** 契约只接受十进制度；严格校验方向、分秒和范围，不将无效输入替换为零。 */
export function suzhanCoordinate(value: string | number, latitude: boolean): number {
  const name = latitude ? "纬度" : "经度";
  const text = String(value ?? "").trim().toLowerCase();
  let degrees: number;
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
    degrees = Number(text);
  } else {
    const match = /^(\d{1,3})([nsew])(\d{1,2}(?:\.\d+)?)(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
    if (!match || !(latitude ? /[ns]/ : /[ew]/).test(match[2])) throw new Error(`${name}格式无效`);
    const minutes = Number(match[3]);
    const seconds = Number(match[4] || 0);
    if (minutes >= 60 || seconds >= 60) throw new Error(`${name}分秒超出范围`);
    degrees = (Number(match[1]) + minutes / 60 + seconds / 3600) * (/[sw]/.test(match[2]) ? -1 : 1);
  }
  if (!Number.isFinite(degrees) || Math.abs(degrees) > (latitude ? 90 : 180)) throw new Error(`${name}超出范围`);
  return degrees;
}

function dayBoundaryFlag(value: unknown): 0 | 1 | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (value === 0 || value === "0" || value === false) return 0;
  if (value === 1 || value === "1" || value === true) return 1;
  throw new Error("宿盘日界设置无效");
}

/** 备用四柱来源，按原版 nongli 结构装配；取不到时显式返回错误。 */
export async function fetchSuzhanNongli(birth: SuZhanBirth, options: Partial<SuZhanChartOptions> = {}): Promise<SuZhanNongli> {
  try {
    const latitude = suzhanCoordinate(birth.lat, true);
    const longitude = suzhanCoordinate(birth.lon, false);
    const after23NewDay = dayBoundaryFlag(options.after23NewDay);
    const lateZiHourUseNextDay = dayBoundaryFlag(options.lateZiHourUseNextDay);
    const baziOptions = { timeAlg: 0,
      ...(after23NewDay === undefined ? {} : { after23NewDay: after23NewDay === 1 }),
      ...(lateZiHourUseNextDay === undefined ? {} : { lateZiHourUseNextDay: lateZiHourUseNextDay === 1 }) };
    const res = await calculateChartNative<SuZhanBaziNativeResponse>({
      kind: "bazi",
      name: "宿盘四柱",
      // 性别是计算契约必填项；未知时仅取与性别无关的农历和四柱，不使用运限结果。
      params: { date: birth.date, time: birth.time, zone: birth.zone, latitude, longitude,
        gender: birth.gender === 0 ? "female" : "male", ...baziOptions, options: baziOptions },
    });
    const box = res?.result?.bazi ?? res?.bazi;
    const nongli = box?.nongli;
    const four = box?.fourColumns;
    if (!nongli || !four) {
      return { value: null, error: "原生八字引擎未返回农历/四柱块" };
    }
    const pillar = (key: string) => ({
      ganzi: `${four?.[key]?.ganzi ?? ""}`,
      naying: `${four?.[key]?.naying ?? ""}`,
      branch: four?.[key]?.branch ?? null,
    });
    return {
      value: {
        ...nongli,
        // 原版 HouseSuCenter：`${nongli.time.substr(1)}时` → 时柱干支（如「甲辰」）
        time: `${four?.time?.ganzi ?? ""}`,
        bazi: {
          year: pillar("year"),
          month: pillar("month"),
          day: pillar("day"),
          time: pillar("time"),
          // 原版此字段只喂「从未被渲染」的 allGods 缓存；无真实果老神煞表时传空集，
          // 不伪造神煞（吉凶区在面板上另有显式「未取数」）。
          guolaoGods: { ziGods: {} },
        },
      },
    };
  } catch (error) {
    return { value: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/** 宿盘取数（真实本命宫位 + 原版九档宿界）。 */
export async function fetchSuzhanChart(
  birth: SuZhanBirth,
  options: SuZhanOptions & Partial<Omit<SuZhanChartOptions, keyof SuZhanOptions>>,
  { includeDrawing = true }: { includeDrawing?: boolean } = {},
): Promise<SuZhanChartBundle> {
  const hsys = Number.isFinite(Number(options.hsys)) ? Number(options.hsys) : SUZHAN_DEFAULT_OPTIONS.hsys;
  const zodiacal = Number.isFinite(Number(options.zodiacal)) ? Number(options.zodiacal) : SUZHAN_DEFAULT_OPTIONS.zodiacal;
  const ayanamsa = typeof options.siderealAyanamsa === "string" ? options.siderealAyanamsa.trim() : "";
  // 郑氏宿制会强制恒星制；显式自定义岁差不得静默退回其他口径。
  const sidereal = zodiacal === 1 || Number(options.doubingSu28) === 4;
  const customAyanamsa = sidereal && ayanamsa.toLowerCase() === "user"
    ? customAyanamsaOf(options.userAyanT0, options.userAyanDeg) : null;
  const after23NewDay = dayBoundaryFlag(options.after23NewDay);
  const lateZiHourUseNextDay = dayBoundaryFlag(options.lateZiHourUseNextDay);
  const params: Record<string, unknown> = {
    date: birth.date,
    time: birth.time,
    zone: birth.zone,
    lat: birth.lat,
    lon: birth.lon,
    hsys,
    // 郑氏宿制在引擎中强制恒星制；请求也须反映这一口径，以通过完整盘的模式校验。
    zodiacal: sidereal ? 1 : zodiacal,
    ...(ayanamsa ? { siderealAyanamsa: ayanamsa } : {}),
    ...(customAyanamsa || {}),
    doubingSu28: Number(options.doubingSu28),
    ...(after23NewDay === undefined ? {} : { after23NewDay }),
    ...(lateZiHourUseNextDay === undefined ? {} : { lateZiHourUseNextDay }),
  };
  const response = await calculateChartNative<SuZhanAstrologyNativeResponse>({ kind: "astrology", name: "宿盘", fullAstrology: true, params });
  const res = response?.result;
  const inner = res?.chart;
  const fixedStarSu28 = inner?.fixedStarSu28;
  if (!fixedStarSu28 || !Array.isArray(fixedStarSu28) || fixedStarSu28.length !== 28) {
    throw new Error("原生宿盘未返回 28 条宿界（fixedStarSu28 缺失或不完整），拒绝以近似宿界充数。");
  }
  for (const su of fixedStarSu28) {
    if (typeof su?.name !== "string" || su.name === "" || !Number.isFinite(Number(su?.ra))) {
      throw new Error("原生宿盘宿界记录缺少宿名或赤经/黄经，拒绝以近似宿界充数。");
    }
  }
  const objects = inner?.objects;
  if (!Array.isArray(objects)) {
    throw new Error("原生宿盘未返回星曜表（objects 缺失）。");
  }
  const dished = objects.filter((o: unknown) => isRec(o) && typeof o.su28 === "string" && o.su28 !== "");
  if (objects.length > 0 && dished.length === 0) {
    throw new Error("原生宿盘星曜未获入宿分派（su28 全缺），拒绝以空盘充数。");
  }
  // 宫位计算优先原盘的时支；备用四柱可能不同，不能覆盖原盘计算口径。
  const chartNongli = inner?.nongli;
  const chartDrawingNongli = drawingNongli(chartNongli);
  const hasChartBranch = Boolean(chartNongli?.bazi?.time?.branch?.cell);
  const fallback = chartDrawingNongli || (!includeDrawing && hasChartBranch)
    ? null : await fetchSuzhanNongli(birth, options);
  const nongli: SuZhanNongli = chartNongli?.bazi?.time?.branch?.cell
    ? { value: chartNongli }
    : fallback || { value: null };
  const fallbackDrawingNongli = drawingNongli(fallback?.value);
  const compatible = !fallbackDrawingNongli || sameKnownNongli(chartNongli, fallbackDrawingNongli);
  const drawing = chartDrawingNongli || (compatible ? fallbackDrawingNongli : null);
  const drawingError = drawing ? undefined : !compatible ? "原盘与备用四柱不一致"
    : fallback?.error || "原盘及备用农历/四柱数据不完整";
  const chartValue: SuZhanChartValue = { chart: inner, aspects: res?.aspects, lots: res?.lots };
  const boardChart = buildBoardChart(chartValue);
  // 宫位快照使用原盘时支；盘心绘制另用经过完整性校验的数据。
  if (nongli.value) {
    boardChart.nongli = nongli.value;
  } else {
    delete boardChart.nongli;
  }
  return {
    calculationParams: res?.params,
    chartValue,
    boardChart,
    // 回显引擎实际口径：圆周盘 drawBirthInfo 读 fields.zodiacal/hsys，必须与真实盘一致
    // （如宿制模式 4 由引擎强制恒星制，这里就报恒星制，不按用户选择回显假口径）。
    fields: buildSuzhanFields(birth, options as SuZhanOptions, {
      hsys,
      zodiacal: /sidereal|恒星|^1$/i.test(`${inner?.zodiacal ?? ""}`) ? 1 : zodiacal,
    }),
    su28Count: fixedStarSu28.length,
    objectCount: objects.length,
    nongli: nongli.value,
    drawingNongli: drawing,
    nongliError: drawingError,
    support: suzhanBoardSupport(Number(options.szchart), Number(options.szshape), boardChart),
  };
}

/** 原版 SuZhanMain.render 的盘对象组装（浅拷贝后挂 aspects/lots，不就地改 store 对象）。 */
export function buildBoardChart(chartValue: SuZhanChartValueInput | null | undefined): SuZhanBoardChartData {
  const chart: Record<string, unknown> = chartValue?.chart && isRec(chartValue.chart) ? { ...chartValue.chart } : {};
  chart.aspects = chartValue?.aspects || {};
  chart.lots = chartValue?.lots || [];
  return chart as SuZhanBoardChartData;
}

/**
 * 二十八宿分布（原版口径）：直接用随包的 `Su28Chart.setupSuHouses` 与
 * `HouseSu.getStarText` 两个**原版方法**做宿位分派与星曜文本，绝不另写一套排序/取度。
 * 注意：setupSuHouses 会就地写 `fixedStarSu28[i].planets`（原版 Su28Chart 亦如此）。
 */
export function su28MansionFacts(chart: unknown, planetDisplay?: string[] | null, chartDisp = 0): Su28MansionFact[] {
  const houseMap = new Map<string, SuZhanFixedStarSu28>();
  const fake = {
    chartObj: chart,
    planetDisp: planetDisplay && planetDisplay.length ? new Set(planetDisplay) : null,
    houseMap,
  };
  try {
    (Su28Chart as unknown as Su28ChartClassLike).prototype.setupSuHouses.call(fake);
  } catch {
    // 盘面无 fixedStarSu28/objects：下面按 Su28Helper.Su28 顺序如实给空宿位。
  }
  const order: readonly string[] = Su28Helper.Su28;
  return order.map((name: string, idx: number) => {
    const su = houseMap.get(name);
    const ra = su && Number.isFinite(Number(su.ra)) ? Number(su.ra) : null;
    const next = houseMap.get(order[(idx + 1) % order.length]);
    const nextRa = next && Number.isFinite(Number(next.ra)) ? Number(next.ra) : null;
    const width = ra !== null && nextRa !== null ? (nextRa - ra + 360) % 360 : null;
    // HouseSu.getStarText() 是原版宿位格里的星曜文本（[星曜, 度, 宿, 分, (逆行)]），逐格调用。
    let raw: HouseSuStarEntry[] = [];
    try {
      raw = (HouseSu as unknown as HouseSuClassLike).prototype.getStarText.call({ houseObj: su, su28chart: { chartDisp } }) || [];
    } catch {
      raw = [];
    }
    const starTxt = raw.map((entry) => {
      const pnt = entry?.planet;
      return {
        id: `${pnt?.id ?? ""}`,
        text: (entry?.data || []).filter((v): v is string => v !== undefined && v !== null),
        ra: Number.isFinite(Number(pnt?.ra)) ? Number(pnt?.ra) : null,
        su28: typeof pnt?.su28 === "string" ? pnt.su28 : null,
        retrograde: Number(pnt?.lonspeed) < 0,
      };
    });
    return {
      name,
      ra,
      width,
      planets: starTxt,
      // 表格文本：星曜字形经**原版自己的** msg() 令牌表（'E'→火 …）翻成中文；
      // 逆行仍用原版 'Z' 字形处补一个真实字段驱动的「逆行」注（原版靠字形字体渲染 Z）。
      planetLines: starTxt.map((p) => {
        const parts = p.text.map((token: string) => `${msg(token)}`);
        const astroMsg = (AstroText as { AstroMsg?: { Retrograde?: unknown } }).AstroMsg;
        const retroGlyph = `${astroMsg?.Retrograde ?? "Z"}`;
        if (p.retrograde && !p.text.includes(retroGlyph)) parts.push("逆行");
        return parts.join("");
      }),
    };
  });
}

/** 检查原版绘制器实际会访问的入宿，随星曜显示选择即时重新校验。 */
export function su28DataSupport(chart: unknown, planetDisplay?: string[] | null): { ok: boolean; reason?: string } {
  const houses = isRec(chart) ? chart.fixedStarSu28 : undefined;
  const objects = isRec(chart) ? chart.objects : undefined;
  if (!Array.isArray(houses) || houses.length !== 28 || !Array.isArray(objects) || !objects.length) {
    return { ok: false, reason: "宿界或星曜表不完整。" };
  }
  const names = new Set(houses.map((house: unknown) => (isRec(house) ? house.name : undefined)));
  const expectedSu28: readonly string[] = Su28Helper.Su28;
  if (names.size !== 28 || !expectedSu28.every((name) => names.has(name))) {
    return { ok: false, reason: "二十八宿名称缺失或重复。" };
  }
  if (objects.some((object: unknown) => !object || typeof object !== "object")) {
    return { ok: false, reason: "星曜记录不完整。" };
  }
  const traditionObjects: readonly string[] = AstroConst.TRADITION_OBJECTS;
  const visible = new Set<unknown>(planetDisplay?.length ? planetDisplay : traditionObjects);
  const missing = objects.find((object: unknown) => isRec(object) && visible.has(object.id) && !names.has(object.su28));
  return isRec(missing) ? { ok: false, reason: `星曜 ${String(missing.id)} 的入宿数据缺失或无效。` } : { ok: true };
}

/** 宿盘所需宿界与可见星曜是否齐备。 */
function su28BoardReady(chart: unknown, planetDisplay?: string[] | null): boolean {
  return su28DataSupport(chart, planetDisplay).ok;
}
