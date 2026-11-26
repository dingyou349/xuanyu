/**
 * 三式合一端到端计算入口（移动端胶水层，非原版代码 —— 只搬运真数据，不造数）。
 *
 * 三盘全部由既有原版引擎计算，本文件只做「组合 + 显式未取数」：
 *  · 遁甲：platform/qimen `calcDunJia`（原版 DunJiaCalc 逐字随包；时家/刻家/飞盘/阴盘/金函各口径）；
 *  · 太乙：platform/taiyi `computeTaiyiPan`（原版 core 逐字随包，含流派覆盖层）；
 *  · 六壬：本地 `sanshiUnitedCore.buildLiuRengLayout / buildKeData / buildSanChuan`
 *          （SanShiUnitedMain.js 逐字切片）+ `buildSanshiLiuRengCastOverride` 流派覆盖。
 *  · 合参：`buildSanShiUnitedSnapshotText`（原版合参判读/快照单一真值源）；
 *  · 紫微四化叠加：优先使用与独立紫微共用的后端本命盘，按原版 SanShiZiWeiSihua 产段。
 *
 * 月将与昼夜：有星历盘时按原版取盘上太阳/上升（getChartYue + isDiurnal）；
 * 无星历盘时退回「中气过宫」历法规则（原版默认换将法）——由既有 platform/liureng
 * `computeLiurenCase` 的历法结果取月将/昼夜，不猜、不编。
 * 缺哪一件就记进 `unavailable`，界面显式显示未取数。
 */
import { Solar } from "lunar-javascript";
import { calculateZiweiFull } from "../ziwei/ziweiCalculation";
import { calcDunJia, buildLocalJieqiYearSeed, normalizeKinqimenData } from "../qimen/DunJiaCalc.js";
import type { QimenCalendarSource } from "../qimen/qimenAdapter";
import { computeTaiyiPan } from "../taiyi/compute";
import { resolveTaiyiDisplayPan } from "../taiyi/displayPan";
import { computeLiurenCase, signForYuejiang } from "../liureng/compute";
import { buildLiuRengReferenceBundle } from "../liureng/liurenReference.js";
import { buildLocalNongliLite } from "../zeri/baziLunarLocal.js";
import { parseBaziLongitude } from "../baziOfflineCivilOriginal";
import { initialSanshiSihua, sanshiZiweiGender } from "./ziweiSihua";
import {
	QIMEN_OPTIONS,
	buildKeData,
	buildLiuRengLayout,
	buildLrNongli,
	buildOuterData,
	buildSanChuan,
	buildSanShiUnitedSnapshotText,
	buildSanshiLiuRengCastOverride,
	extractIsDiurnalFromChartWrap,
	getChartYue,
	pickSanshiLiurengCastOpts,
	safe,
} from "./sanshiUnitedCore.js";

export interface SanshiNongli {
	year: string;
	yearJieqi: string;
	monthGanZi: string;
	dayGanZi: string;
	time: string;
	month: string;
	day: string;
	leap: boolean;
	jieqi: string;
	jiedelta: string;
	birth: string;
	[key: string]: unknown;
}

export interface SanshiComputeParams {
	date?: string;
	time?: string;
	/** 时区（节气种子表的时区口径，缺省 +08:00） */
	zone?: string;
	/** 经纬度：随快照上下文透传（离线链四柱取钟表时；真太阳时由上游 nongli 覆盖） */
	lon?: number | string;
	lat?: number | string;
	/** 占问（仅随快照入参透传，不参与计算） */
	question?: string;
	/** 三式口径（奇门/太乙/六壬各轴；缺项按原版缺省） */
	options?: Record<string, unknown>;
	/** 星历盘（宿主已算好的本命/起课盘：objects/houses/isDiurnal；缺则退中气过宫） */
	chart?: any;
	/** 农历四柱覆盖（宿主已取数时不重算） */
	nongli?: SanshiNongli;
	/** 同课的共享奇门历法与转盘后端结果。 */
	qimenCalendar?: QimenCalendarSource;
	/** 外圈坐标口径：'ecliptic'（默认）| 'equatorial' */
	outerCoord?: "ecliptic" | "equatorial";
	/** 性别（紫微四化叠加盘的大运顺逆需要；缺则只产生年四化，不按默认性别推大运） */
	gender?: string;
	/** 同一时地和选项的后端太乙盘；未请求时保持原有本地计算路径。 */
	taiyiBackendPan?: unknown;
	preferBackendTaiyi?: boolean;
	/** null 表示当前起盘的后端紫微尚未返回，undefined 保留独立离线调用。 */
	ziweiBackendChart?: Record<string, any> | null;
}

export interface SanshiComputeResult {
	ok: boolean;
	error?: string;
	engine: "sanshi-original-source";
	nongli?: SanshiNongli;
	/** 遁甲盘（原版 calcDunJia；null = 未取数） */
	dunjia?: any;
	/** 太乙盘（原版 core；null = 未取数） */
	taiyi?: any;
	taiyiSource?: "backend" | "local" | "none";
	liureng?: any;
	lrLayout?: any;
	keData?: any;
	sanChuan?: any;
	liurengRefBundle?: any;
	outerData?: any;
	/** 月将来源：盘上太阳（chart）/ 中气过宫（历法） */
	yuejiangSource: "chart" | "zhongqi" | "none";
	snapshot: string;
	/** Plain inputs for rebuilding the original text from a frozen result, without casting again. */
	snapshotData?: Record<string, any>;
	/** 显式未取数项（界面照此显示，绝不补造） */
	unavailable: string[];
	/** 紫微四化叠加盘入参（原版 SanShiZiWeiSihua 段输入；null = 未取到） */
	ziweiSihua?: { chart: any; daxianIdx: number; liunianIdx: number } | null;
}

const FA_RELATED_GAN = "甲乙丙丁戊己庚辛壬癸";

/** 公历 → 农历四柱（与原版后端 /nongli 同字段；lunar-javascript 与原版 PC 同库）。 */
export function buildSanshiNongli(date: string, time: string): SanshiNongli | null {
	const [y, m, d] = String(date || "").replace(/\//g, "-").split("-").map(Number);
	const [hh, mm, ss] = String(time || "00:00:00").split(":").map(Number);
	if (!y || !m || !d || !Number.isFinite(y)) return null;
	const solar = Solar.fromYmdHms(y, m, d, hh || 0, mm || 0, ss || 0);
	const lunar = solar.getLunar();
	const prev = (lunar as any).getPrevJieQi ? (lunar as any).getPrevJieQi(false) : (lunar as any).getPrevJie();
	const prevSolar = prev && prev.getSolar ? prev.getSolar() : null;
	const dayDiff = prevSolar && (solar as any).subtract ? (solar as any).subtract(prevSolar) : 0;
	const monthIndex = Math.abs((lunar as any).getMonth());
	const MONTH_CN = ["", "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
	return {
		year: (lunar as any).getYearInGanZhi(),
		yearJieqi: (lunar as any).getYearInGanZhiByLiChun ? (lunar as any).getYearInGanZhiByLiChun() : (lunar as any).getYearInGanZhi(),
		monthGanZi: (lunar as any).getMonthInGanZhi(),
		dayGanZi: (lunar as any).getDayInGanZhi(),
		time: (lunar as any).getTimeInGanZhi(),
		month: `${MONTH_CN[monthIndex] || monthIndex}月`,
		day: (lunar as any).getDayInChinese ? (lunar as any).getDayInChinese() : "",
		leap: (lunar as any).getMonth() < 0,
		jieqi: prev && prev.getName ? prev.getName() : "",
		jiedelta: prev && prev.getName ? `${prev.getName()}后第${Math.max(1, dayDiff + 1)}天` : "",
		birth: `${date} ${time}`,
	};
}

/** 本地四柱口径同时供奇门和太乙使用；两盘可选择不同的时间基准。 */
function buildAdjustedNongli(params: SanshiComputeParams, timeAlg: number, after23: number, lateZi: number): SanshiNongli {
	const lite = buildLocalNongliLite({
		date: params.date, time: params.time, zone: normalizedZoneHours(params.zone) ?? params.zone, lon: params.lon, lat: params.lat,
		gender: 1, timeAlg, after23NewDay: after23, lateZiHourUseNextDay: lateZi,
	});
	const bazi = lite?.bazi;
	const lunar = bazi?.nongli;
	const columns = bazi?.fourColumns;
	const pillar = (key: string) => String(columns?.[key]?.ganzi || columns?.[key]?.ganZhi || "");
	if (!lunar || !columns || !pillar("year") || !pillar("month") || !pillar("day") || !pillar("time")) {
		throw new Error("农历四柱未取到");
	}
	return {
		year: lunar.yearGZByLunar || pillar("year"), yearJieqi: pillar("year"),
		monthGanZi: pillar("month"), dayGanZi: pillar("day"), time: pillar("time"),
		month: lunar.month || "", day: lunar.day || "", leap: Boolean(lunar.leap),
		monthInt: lunar.monthNum, dayInt: lunar.dayNum,
		jieqi: lunar.jieqi || "", jiedelta: lunar.jiedelta || "", birth: lunar.birth || "",
		bazi,
	};
}

function optionBit(value: unknown, fallback: number): number {
	if (value === 0 || value === "0" || value === false) return 0;
	if (value === 1 || value === "1" || value === true) return 1;
	return fallback;
}

/** 将已校验的时区转为数值小时，避免底层把小数时区截成整数小时。 */
function normalizedZoneHours(zone: unknown): number | null {
	if (zone === undefined || zone === null || zone === "") return null;
	if (typeof zone === "number") return Number.isFinite(zone) && Math.abs(zone) <= 14 ? zone : null;
	const text = String(zone).trim();
	if (/^[+-]?\d{1,2}\.\d+$/.test(text)) {
		const hours = Number(text);
		return Number.isFinite(hours) && Math.abs(hours) <= 14 ? hours : null;
	}
	const match = /^([+-]?)(\d{1,2})(?::?(\d{2}))?$/.exec(text);
	if (!match) return null;
	const hour = Number(match[2]);
	const minute = Number(match[3] || 0);
	if (minute >= 60 || hour > 14 || (hour === 14 && minute !== 0)) return null;
	return (match[1] === "-" ? -1 : 1) * (hour + minute / 60);
}

/** 真太阳时必须有可用的时区和经度；不能把钟表时间标成已校正。 */
function hasSolarLocation(zone: unknown, lon: unknown): boolean {
	return parseBaziLongitude(lon) !== null && normalizedZoneHours(zone) !== null;
}

// The combined board can recast as its ephemeris and Taiyi responses arrive.
// Only the last three-year term window is retained, with no cast data.
let localTermWindow: { year: number; zone: string; seeds: Record<number, unknown> } | undefined;
function sanshiJieqiSeeds(year: number, zone: string) {
	if (localTermWindow?.year === year && localTermWindow.zone === zone) return localTermWindow.seeds;
	const seeds: Record<number, unknown> = {};
	for (const seedYear of [year - 1, year, year + 1]) {
		const seed = buildLocalJieqiYearSeed(seedYear, zone);
		if (seed) seeds[seedYear] = seed;
	}
	if (Object.keys(seeds).length === 3) localTermWindow = { year, zone, seeds };
	return seeds;
}

/** 原版 fields 形状（fmtDirect/fmtSolar 只读 date/time 的 format）。 */
function buildFields(date: string, time: string) {
	const format = (fmt: string) => {
		if (fmt === "YYYY-MM-DD") return date;
		if (fmt === "HH:mm:ss") return time;
		if (fmt === "HH:mm") return time.slice(0, 5);
		if (fmt === "YYYY") return date.slice(0, 4);
		return `${date} ${time}`;
	};
	return { date: { value: { format } }, time: { value: { format } } };
}

/** 法奇门相关人员：原版组件 applySanshiFaRelated 同语义（逗号/空格分隔生年天干 → 十干数组）。 */
function applyFaRelated(pan: any, faRelatedPeople: unknown): any {
	if (!pan) return pan;
	const raw = `${faRelatedPeople || ""}`;
	pan.faRelatedPeople = raw
		.split(/[\s,，、]+/)
		.map((x) => x.trim())
		.filter((x) => x.length === 1 && FA_RELATED_GAN.indexOf(x) >= 0)
		.map((yearGan, index) => ({ name: `相关人员 ${index + 1}`, yearGan }));
	return pan;
}

export function computeSanshiUnited(params: SanshiComputeParams): SanshiComputeResult {
	const unavailable: string[] = [];
	const date = String(params.date || "").replace(/\//g, "-").split(" ")[0];
	const parts = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/.exec(String(params.time || ""));
	if (!/^\d{1,5}-\d{1,2}-\d{1,2}$/.test(date) || !parts || Number(parts[1]) > 23) {
		return { ok: false, engine: "sanshi-original-source", error: "三式合一排盘需要真实公历日期和有效时刻", snapshot: "", unavailable, yuejiangSource: "none" };
	}
	const time = `${parts[1].padStart(2, "0")}:${parts[2]}:${parts[3] || "00"}`;
	const options: Record<string, unknown> = { ...(params.options || {}) };
	const after23 = optionBit(options.after23NewDay, 1);
	const lateZi = optionBit(options.lateZiHourUseNextDay, 1);
	const qimenTimeAlg = Number(options.timeAlg) === 1 ? 1 : 0;
	const hasTimeOptions = options.timeAlg !== undefined || options.after23NewDay !== undefined || options.lateZiHourUseNextDay !== undefined || options.taiyiTimeBasis !== undefined;
	const solarLocationReady = hasSolarLocation(params.zone, params.lon);
	const effectiveQimenTimeAlg = hasTimeOptions && qimenTimeAlg === 0 && !solarLocationReady ? 1 : qimenTimeAlg;
	const calendars = new Map<number, SanshiNongli>();
	const calendarFor = (timeAlg: number) => {
		const existing = calendars.get(timeAlg);
		if (existing) return existing;
		const result = buildAdjustedNongli(params, timeAlg, after23, lateZi);
		calendars.set(timeAlg, result);
		return result;
	};
	let nongli = params.nongli ?? (params.qimenCalendar?.nongli as SanshiNongli | undefined) ?? null;
	if (!nongli && hasTimeOptions) {
		try {
			if (qimenTimeAlg === 0 && !solarLocationReady) {
				unavailable.push("奇门真太阳时（缺少有效时区或经度，本次按直接时间计算）");
			}
			nongli = calendarFor(effectiveQimenTimeAlg);
		} catch {
			nongli = null;
		}
	}
	if (!nongli && !hasTimeOptions) nongli = buildSanshiNongli(date, time);
	if (!nongli) {
		return { ok: false, engine: "sanshi-original-source", error: "三式合一排盘需要可用的农历四柱输入", snapshot: "", unavailable, yuejiangSource: "none" };
	}
	// 真太阳时用于展示时与盘面的计算基准独立：即便奇门采用直接时间，也要单独计算。
	let solarNongli: SanshiNongli | null = null;
	if (!params.qimenCalendar && hasTimeOptions && solarLocationReady) {
		try { solarNongli = calendarFor(0); } catch { solarNongli = null; }
	}
	const solarTime = params.qimenCalendar?.displaySolarTime ?? solarNongli?.birth ?? "";
	const sex = options.sex === 0 ? 0 : 1;
	const fields = buildFields(date, time);
	const year = Number(date.slice(0, 4));
	// Only the real chart belonging to this cast can supply the solar position
	// and day/night flag to either the Qimen or Liuren layers.
	const candidate = params.chart?.result?.chart ?? params.chart?.chart ?? params.chart;
	const astroChart = Array.isArray(candidate?.objects)
		&& candidate.objects.some((body: any) => body?.id === "Sun" && typeof body.sign === "string" && body.sign)
		? candidate : null;

	// ── 遁甲（原版本地引擎；时家/刻家/飞盘/阴盘/金函各口径同源） ──
	let dunjia: any = null;
	const qimenOptions = {
		...QIMEN_OPTIONS,
		...options,
		sex,
		timeAlg: effectiveQimenTimeAlg,
	};
	// 节气种子：与原版三式合一经 fetchPreciseJieqiSeed 取「精确种子」同用（置闰/拆补/茅山/无闰的局法输入）。
	// 离线链按既有奇门移动端同源件建前/中/后三年表；该表以北京时间为基准，跨时区边界仍需单独核验。
	const zoneStr = String(params.zone || "+08:00");
	const jieqiYearSeeds = sanshiJieqiSeeds(year, zoneStr);
	try {
		dunjia = calcDunJia(fields, nongli, qimenOptions, { year, jieqiYearSeeds,
			isDiurnal: typeof astroChart?.isDiurnal === "boolean" ? astroChart.isDiurnal : undefined,
			displaySolarTime: solarTime });
		if (dunjia && hasTimeOptions) dunjia.realSunTime = solarTime;
		if (dunjia && params.qimenCalendar?.backendPan) {
			dunjia = normalizeKinqimenData(params.qimenCalendar.backendPan, dunjia, qimenOptions, nongli);
		}
	} catch {
		dunjia = null;
	}
	if (dunjia) applyFaRelated(dunjia, options.faRelatedPeople);
	if (!dunjia) unavailable.push("遁甲盘（原版奇门引擎未返回局盘）");

	// ── 太乙（原版 core；流派覆盖在 computeTaiyiPan 内） ──
	const basis = options.taiyiTimeBasis === "trueSolar" ? "trueSolar" : "direct";
	const school = options.taiyiSchool as Record<string, string> | undefined;
	const backendTaiyi = params.preferBackendTaiyi ? resolveTaiyiDisplayPan({ backendPan: params.taiyiBackendPan, school }) : null;
	const allowLocalTaiyi = !params.preferBackendTaiyi ||
		(basis === "direct" && after23 === 1 && lateZi === 1 && Number(options.gameTheory) !== 1);
	let taiyi: any = backendTaiyi?.pan ?? null;
	if (basis === "trueSolar" && !solarLocationReady) {
		unavailable.push("太乙真太阳时（缺少有效时区或经度）");
	} else if (!taiyi && allowLocalTaiyi) {
		try {
			const needsAdjustedNongli = options.taiyiTimeBasis !== undefined || options.after23NewDay !== undefined || options.lateZiHourUseNextDay !== undefined;
			const taiyiNongli = needsAdjustedNongli ? calendarFor(basis === "trueSolar" ? 0 : 1) : undefined;
			const [calculationDate, calculationTime] = basis === "trueSolar" ? String(taiyiNongli?.birth || "").split(" ") : [date, time];
			if (!calculationDate || !calculationTime) throw new Error("太乙计算时刻未取到");
			const res = computeTaiyiPan({
				date: calculationDate,
				time: calculationTime,
				style: options.taiyiStyle === undefined ? 3 : Number(options.taiyiStyle),
				tn: options.taiyiAccum === undefined ? 0 : Number(options.taiyiAccum),
				sex,
				school,
				nongli: taiyiNongli as any,
			});
			taiyi = res && res.ok ? res.pan : null;
			if (taiyi && needsAdjustedNongli) {
				taiyi = {
					...taiyi,
					clockTime: `${date} ${time}`,
					realSunTime: solarTime,
					options: { ...taiyi.options, timeBasisLabel: basis === "trueSolar" ? "真太阳时" : "直接时间", daySwitchLabel: after23 ? "23点算第二天" : "24点算第二天" },
				};
			}
		} catch {
			taiyi = null;
		}
	}
	const taiyiSource = backendTaiyi?.source === "backend" ? "backend" : taiyi ? "local" : "none";
	if (!taiyi) unavailable.push("太乙盘（当前口径的后端结果未取到）");
	else if (taiyiSource === "local") unavailable.push("太乙后端校验（当前为本地算法，部分盘式与参考端后端有差异）");

	// ── 六壬：星历盘优先，缺盘退「中气过宫」历法规则（原版默认换将法） ──
	// The workbench passes a Chart envelope for every technique. Only an actual
	// solar position may take precedence over the calendar's month-general rule.
	let yuejiangSource: SanshiComputeResult["yuejiangSource"] = "none";
	let chartForLr: any = null;
	if (astroChart) {
		yuejiangSource = "chart";
		chartForLr = astroChart;
	} else {
		const method = options.yueJiangMethod || "zhongqi";
		const derived = method === "zhongqi" ? computeLiurenCase({ date, time }) : null;
		if (derived?.ok && derived.meta) {
			const sign = signForYuejiang(derived.meta.yue);
			if (sign) {
				yuejiangSource = "zhongqi";
				// 最小星历盘：仅承载「太阳过宫（月将）」与昼夜，非星历结果，故不画外圈星曜。
				chartForLr = {
					objects: [{ id: "Sun", sign, lon: 15 }],
					isDiurnal: derived.meta.isDiurnal,
				};
			}
		}
		if (chartForLr && (!options.fenZhouYe || options.fenZhouYe === "chenhun")) unavailable.push("六壬晨昏（无星历盘，暂按时辰近似）");
		if (!chartForLr) unavailable.push(method === "zhongqi" ? "六壬月将（无星历盘且历法未取到中气）" : "六壬月将（所选换将法需要当前星历盘）");
	}
	const lrNongli: any = buildLrNongli(nongli, dunjia);
	const lrCastOverride = chartForLr
		? buildSanshiLiuRengCastOverride({ ...chartForLr, nongli: lrNongli }, options)
		: null;
	// 贵人法五档（原版 LRConst.getGuiZi；缺省 2=星占法贵人，与 SANSHI_PAGE_SETTINGS 缺省一致）
	const guirengRaw = Number(options.guireng);
	const guirengType = Number.isInteger(guirengRaw) && guirengRaw >= 0 && guirengRaw <= 4 ? guirengRaw : 2;
	let lrLayout: any = null;
	let keData: any = null;
	let sanChuan: any = null;
	if (chartForLr) {
		const chartWithNongli = { ...chartForLr, nongli: lrNongli };
		chartForLr = chartWithNongli;
		try {
			lrLayout = buildLiuRengLayout(chartWithNongli, guirengType, lrCastOverride);
			keData = buildKeData(lrLayout, chartWithNongli);
			sanChuan = buildSanChuan(lrLayout, keData ? keData.raw : null, chartWithNongli, lrCastOverride);
		} catch {
			lrLayout = null;
		}
	}
	if (!lrLayout) unavailable.push("六壬天地盘（缺少月将/时辰）");

	const nianMing = safe(lrNongli && lrNongli.runyear, "")
		|| ((dunjia && dunjia.ganzhi && dunjia.ganzhi.year) ? dunjia.ganzhi.year.substring(1, 2) : "");
	const liureng = {
		nongli: lrNongli,
		nianMing,
		yue: lrLayout ? lrLayout.yue : "",
		timezi: lrLayout ? lrLayout.timezi : "",
		guizi: lrLayout ? lrLayout.guizi : "",
		// 原版组件同形：四柱为字符串（非 {ganzi} 对象）。
		fourColumns: {
			year: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.year || "") : "",
			month: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.month || "") : "",
			day: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.day || "") : "",
			time: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.time || "") : "",
		},
	};
	let liurengRefBundle: any = null;
	if (chartForLr) {
		try {
			liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartForLr, guirengType, null, lrCastOverride);
		} catch {
			liurengRefBundle = null;
		}
	}
	if (!liurengRefBundle) unavailable.push("六壬参考（大格/小局/概览）");

	// ── 外圈（星曜/宫位）：只有真星历盘才有；缺盘不产 ──
	const outerData = astroChart ? buildOuterData(astroChart, params.outerCoord || "ecliptic", options.ascRaMode ?? "improved") : null;
	if (!outerData) unavailable.push("星盘外圈（无星历盘：星曜/人事宫位未取数）");

	const lrCastOpts = pickSanshiLiurengCastOpts(options, lrNongli);

	// 原版 SanShiZiWeiSihua 以同一时地的紫微盘生成四化。独立离线调用仍可本地计算。
	// 缺性别时剔除 houses[].direction：只出生年四化，绝不按默认性别推大运（否则即伪造）。
	const ziweiGender = sanshiZiweiGender(params.gender ?? params.chart?.params?.gender);
	let ziweiSihua: { chart: any; daxianIdx: number; liunianIdx: number } | null = null;
	try {
		const ziweiChart = params.ziweiBackendChart === undefined ? calculateZiweiFull({
			date,
			time,
			...(params.zone ? { zone: params.zone } : {}),
			...(hasTimeOptions ? { timeAlg: effectiveQimenTimeAlg, after23NewDay: after23, lateZiHourUseNextDay: lateZi } : {}),
			...(ziweiGender ? { gender: ziweiGender } : {}),
			...(params.lon !== undefined ? { lon: params.lon } : {}),
			...(params.lat !== undefined ? { lat: params.lat } : {}),
		}).chart : params.ziweiBackendChart;
		ziweiSihua = initialSanshiSihua(ziweiChart, ziweiGender);
	} catch {
		ziweiSihua = null;
	}
	if (!ziweiSihua) unavailable.push("紫微四化（当前时地未返回可用盘）");
	else if (!ziweiGender) unavailable.push("紫微大运/流年四化（缺性别：大运顺逆需性别，已仅出生年四化）");

	let snapshot = "";
	try {
		snapshot = buildSanShiUnitedSnapshotText({
			fields,
			options,
			nongli,
			displaySolarTime: solarTime,
			liureng,
			dunjia,
			taiyi,
			keData,
			sanChuan,
			lrLayout,
			liurengRefBundle,
			outerData,
			guirengType,
			liurengChartForLr: chartForLr,
			lrCastOverride,
			lrCastOpts,
			liurengRunYear: null,
			ziweiSihua,
		});
	} catch {
		snapshot = "";
	}
	// 原版合参生成器缺太阳时会回显直接时间；此处保留其正文，只纠正本机缺参的标记。
	if (snapshot && hasTimeOptions && !solarTime) {
		snapshot = snapshot.replace(/^真太阳时：.*$/m, "真太阳时：未取数");
		if (qimenTimeAlg === 0 && effectiveQimenTimeAlg === 1) {
			snapshot = snapshot.replace(/^时间算法：真太阳时$/m, "时间算法：真太阳时（缺少有效时区或经度，本次按直接时间计算）");
		}
	}
	if (!snapshot) unavailable.push("合参快照（三盘未齐：需遁甲盘 + 六壬天地盘/四课/三传）");

	return {
		ok: !!snapshot,
		engine: "sanshi-original-source",
		nongli,
		dunjia,
		taiyi,
		taiyiSource,
		liureng,
		lrLayout,
		keData,
		sanChuan,
		liurengRefBundle,
		outerData,
		yuejiangSource,
		snapshot,
		snapshotData: {
			date, time, zone: params.zone, lon: params.lon, lat: params.lat,
			options, displaySolarTime: solarTime, guirengType,
			liurengChartForLr: chartForLr, lrCastOverride, lrCastOpts,
			missingSolar: hasTimeOptions && !solarTime,
			solarFallback: qimenTimeAlg === 0 && effectiveQimenTimeAlg === 1,
		},
		unavailable,
		ziweiSihua,
	};
}

/** 星历（星曜）口径的辅助：盘上取月将（与 buildSanShiUnitedSnapshotText 同源）。 */
export { getChartYue, extractIsDiurnalFromChartWrap };
