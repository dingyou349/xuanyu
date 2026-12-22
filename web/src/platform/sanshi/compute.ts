/**
 * 三式合一端到端计算入口（移动端胶水层，非原版代码 —— 只搬运真数据，不造数）。
 */
import { calculateZiweiFull } from "../ziwei/ziweiCalculation";
import { calcDunJia, normalizeKinqimenData } from "../qimen/DunJiaCalc.js";
import { computeTaiyiPan, extractTaiyiEpochRefusal, resolveTaiyiDayConst, resolveTaiyiYearBound, TAIYI_ACCUM_BEFORE_EPOCH_REASON, TAIYI_DAY_CONST_OPTIONS, TAIYI_YEAR_BOUND_OPTIONS } from "../taiyi/compute";
import { resolveTaiyiDisplayPan } from "../taiyi/displayPan";
import { computeLiurenCase, signForYuejiang } from "../liureng/compute";
import { buildLiuRengReferenceBundle } from "../liureng/liurenReference.js";
import { initialSanshiSihua, sanshiZiweiGender, type SanshiZiweiChart } from "./ziweiSihua";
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
import {
	applyFaRelated,
	buildAdjustedNongli,
	buildFields,
	buildSanshiNongli,
	hasSolarLocation,
	optionBit,
	sanshiJieqiSeeds,
	type SanshiAstroChartLike,
	type SanshiChartInputLike,
	type SanshiComputeParams,
	type SanshiComputeResult,
	type SanshiNongli,
	type SanshiSnapshotData,
	type UnknownRecord,
} from "./computeHelpers";

export {
	buildSanshiNongli,
	extractIsDiurnalFromChartWrap,
	getChartYue,
	type SanshiComputeParams,
	type SanshiComputeResult,
	type SanshiNongli,
	type SanshiSnapshotData,
};

export function computeSanshiUnited(params: SanshiComputeParams): SanshiComputeResult {
	const unavailable: string[] = [];
	const date = String(params.date || "").replace(/\//g, "-").split(" ")[0]!;
	const parts = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/.exec(String(params.time || ""));
	if (!/^\d{1,5}-\d{1,2}-\d{1,2}$/.test(date) || !parts || Number(parts[1]) > 23) {
		return { ok: false, engine: "sanshi-original-source", error: "三式合一排盘需要真实公历日期和有效时刻", snapshot: "", unavailable, yuejiangSource: "none" };
	}
	const time = `${parts[1]!.padStart(2, "0")}:${parts[2]}:${parts[3] || "00"}`;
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

	let solarNongli: SanshiNongli | null = null;
	if (!params.qimenCalendar && hasTimeOptions && solarLocationReady) {
		try { solarNongli = calendarFor(0); } catch { solarNongli = null; }
	}
	const solarTime = params.qimenCalendar?.displaySolarTime ?? solarNongli?.birth ?? "";
	const sex = options.sex === 0 ? 0 : 1;
	const fields = buildFields(date, time);
	const year = Number(date.slice(0, 4));
	const chartInput = params.chart as SanshiChartInputLike | null | undefined;
	const candidate: SanshiAstroChartLike | null | undefined =
		chartInput?.result?.chart ?? chartInput?.chart ?? chartInput;
	const astroChart = Array.isArray(candidate?.objects)
		&& candidate.objects.some((body) => body?.id === "Sun" && typeof body.sign === "string" && body.sign)
		? candidate
		: null;

	// ── 遁甲 ──
	let dunjia: SanshiComputeResult["dunjia"] = null;
	const qimenOptions = {
		...QIMEN_OPTIONS,
		...options,
		sex,
		timeAlg: effectiveQimenTimeAlg,
	};
	const zoneStr = String(params.zone || "+08:00");
	const jieqiYearSeeds = sanshiJieqiSeeds(year, zoneStr);
	try {
		dunjia = calcDunJia(fields, nongli, qimenOptions, {
			year,
			zone: zoneStr,
			jieqiYearSeeds,
			isDiurnal: typeof astroChart?.isDiurnal === "boolean" ? astroChart.isDiurnal : undefined,
			displaySolarTime: solarTime,
		}) as SanshiComputeResult["dunjia"];
		if (dunjia && hasTimeOptions) dunjia.realSunTime = solarTime;
		if (dunjia && params.qimenCalendar?.backendPan) {
			dunjia = normalizeKinqimenData(
				params.qimenCalendar.backendPan,
				dunjia,
				qimenOptions,
				nongli,
			) as SanshiComputeResult["dunjia"];
		}
	} catch {
		dunjia = null;
	}
	if (dunjia) applyFaRelated(dunjia, options.faRelatedPeople);
	if (!dunjia) unavailable.push("遁甲盘（原版奇门引擎未返回局盘）");

	// ── 太乙 ──
	const basis = options.taiyiTimeBasis === "trueSolar" ? "trueSolar" : "direct";
	const taiyiYearBound = resolveTaiyiYearBound(options.taiyiYearBound);
	const taiyiDayConst = resolveTaiyiDayConst(options.taiyiDayConst);
	const taiyiYearBoundLabel = (TAIYI_YEAR_BOUND_OPTIONS as readonly { value: string; label: string }[]).find((item) => item.value === taiyiYearBound)?.label ?? "";
	const taiyiDayConstLabel = (TAIYI_DAY_CONST_OPTIONS as readonly { value: string; label: string }[]).find((item) => item.value === taiyiDayConst)?.label ?? "";
	const school = options.taiyiSchool as Record<string, string> | undefined;
	let taiyiUnavailable = String(params.taiyiUnavailable || extractTaiyiEpochRefusal(params.taiyiBackendPan) || "").trim();
	const backendTaiyi = !taiyiUnavailable && params.preferBackendTaiyi
		? resolveTaiyiDisplayPan({ backendPan: params.taiyiBackendPan, school })
		: null;
	const allowLocalTaiyi = !taiyiUnavailable && (!params.preferBackendTaiyi
		|| (basis === "direct" && after23 === 1 && lateZi === 1 && Number(options.gameTheory) !== 1));
	let taiyi: SanshiComputeResult["taiyi"] = (backendTaiyi?.pan as SanshiComputeResult["taiyi"]) ?? null;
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
				yearBound: taiyiYearBound,
				dayConst: taiyiDayConst,
				sex,
				school,
				nongli: taiyiNongli,
			});
			if (res && !res.ok && res.reason === TAIYI_ACCUM_BEFORE_EPOCH_REASON) {
				taiyiUnavailable = res.error || "";
			}
			taiyi = res && res.ok ? (res.pan as SanshiComputeResult["taiyi"]) : null;
			if (taiyi) {
				const styleVal = options.taiyiStyle === undefined ? 3 : Number(options.taiyiStyle);
				taiyi = {
					...taiyi,
					...(needsAdjustedNongli ? { clockTime: `${date} ${time}`, realSunTime: solarTime } : {}),
					options: {
						...(taiyi.options || {}),
						...(needsAdjustedNongli ? {
							timeBasisLabel: basis === "trueSolar" ? "真太阳时" : "直接时间",
							daySwitchLabel: after23 ? "23点算第二天" : "24点算第二天",
						} : {}),
						jiStyle: styleVal,
						yearBound: taiyiYearBound,
						dayConst: taiyiDayConst,
						yearBoundLabel: taiyiYearBoundLabel,
						dayConstLabel: taiyiDayConstLabel,
					},
				};
			}
		} catch {
			taiyi = null;
		}
	}
	const taiyiSource: SanshiComputeResult["taiyiSource"] = backendTaiyi?.source === "backend" ? "backend" : taiyi ? "local" : "none";
	if (!taiyi && !taiyiUnavailable) unavailable.push("太乙盘（当前口径的后端结果未取到）");
	else if (taiyiSource === "local") unavailable.push("太乙后端校验（当前为本地算法，部分盘式与参考端后端有差异）");

	// ── 六壬 ──
	let yuejiangSource: SanshiComputeResult["yuejiangSource"] = "none";
	let chartForLr: UnknownRecord | null = null;
	if (astroChart) {
		yuejiangSource = "chart";
		chartForLr = astroChart as UnknownRecord;
	} else {
		const method = options.yueJiangMethod || "zhongqi";
		const derived = method === "zhongqi" ? computeLiurenCase({ date, time }) : null;
		if (derived?.ok && derived.meta) {
			const sign = signForYuejiang(derived.meta.yue);
			if (sign) {
				yuejiangSource = "zhongqi";
				chartForLr = {
					objects: [{ id: "Sun", sign, lon: 15 }],
					isDiurnal: derived.meta.isDiurnal,
				};
			}
		}
		if (chartForLr && (!options.fenZhouYe || options.fenZhouYe === "chenhun")) unavailable.push("六壬晨昏（无星历盘，暂按时辰近似）");
		if (!chartForLr) unavailable.push(method === "zhongqi" ? "六壬月将（无星历盘且历法未取到中气）" : "六壬月将（所选换将法需要当前星历盘）");
	}
	const lrNongli = buildLrNongli(nongli, dunjia) as UnknownRecord | null;
	const lrCastOverride = chartForLr
		? buildSanshiLiuRengCastOverride({ ...chartForLr, nongli: lrNongli }, options)
		: null;
	const guirengRaw = Number(options.guireng);
	const guirengType = Number.isInteger(guirengRaw) && guirengRaw >= 0 && guirengRaw <= 4 ? guirengRaw : 2;
	let lrLayout: SanshiComputeResult["lrLayout"] = null;
	let keData: SanshiComputeResult["keData"] = null;
	let sanChuan: SanshiComputeResult["sanChuan"] = null;
	if (chartForLr) {
		const chartWithNongli: UnknownRecord = { ...chartForLr, nongli: lrNongli };
		chartForLr = chartWithNongli;
		try {
			lrLayout = buildLiuRengLayout(chartWithNongli, guirengType, lrCastOverride) as SanshiComputeResult["lrLayout"];
			keData = buildKeData(lrLayout, chartWithNongli) as SanshiComputeResult["keData"];
			sanChuan = buildSanChuan(lrLayout, keData ? keData.raw : null, chartWithNongli, lrCastOverride) as SanshiComputeResult["sanChuan"];
		} catch {
			lrLayout = null;
		}
	}
	if (!lrLayout) unavailable.push("六壬天地盘（缺少月将/时辰）");

	const nianMing = safe(lrNongli && lrNongli.runyear, "")
		|| ((dunjia && dunjia.ganzhi && dunjia.ganzhi.year) ? dunjia.ganzhi.year.substring(1, 2) : "");
	const liureng: UnknownRecord = {
		nongli: lrNongli,
		nianMing,
		yue: lrLayout ? lrLayout.yue : "",
		timezi: lrLayout ? lrLayout.timezi : "",
		guizi: lrLayout ? lrLayout.guizi : "",
		fourColumns: {
			year: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.year || "") : "",
			month: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.month || "") : "",
			day: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.day || "") : "",
			time: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.time || "") : "",
		},
	};
	let liurengRefBundle: UnknownRecord | null = null;
	if (chartForLr) {
		try {
			liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartForLr, guirengType, null, lrCastOverride) as UnknownRecord | null;
		} catch {
			liurengRefBundle = null;
		}
	}
	if (!liurengRefBundle) unavailable.push("六壬参考（大格/小局/概览）");

	const outerData = (astroChart
		? buildOuterData(astroChart, params.outerCoord || "ecliptic", options.ascRaMode ?? "improved")
		: null) as UnknownRecord | null;
	if (!outerData) unavailable.push("星盘外圈（无星历盘：星曜/人事宫位未取数）");

	const lrCastOpts = pickSanshiLiurengCastOpts(options, lrNongli);

	const ziweiGender = sanshiZiweiGender(params.gender ?? chartInput?.params?.gender);
	let ziweiSihua: SanshiComputeResult["ziweiSihua"] = null;
	try {
		const ziweiChart: SanshiZiweiChart | null = params.ziweiBackendChart === undefined
			? (calculateZiweiFull({
				date,
				time,
				...(params.zone ? { zone: params.zone } : {}),
				...(hasTimeOptions ? { timeAlg: effectiveQimenTimeAlg, after23NewDay: after23, lateZiHourUseNextDay: lateZi } : {}),
				...(ziweiGender ? { gender: ziweiGender } : {}),
				...(params.lon !== undefined ? { lon: params.lon } : {}),
				...(params.lat !== undefined ? { lat: params.lat } : {}),
			}).chart as unknown as SanshiZiweiChart)
			: params.ziweiBackendChart;
		ziweiSihua = initialSanshiSihua(ziweiChart, ziweiGender);
	} catch {
		ziweiSihua = null;
	}
	if (!ziweiSihua) unavailable.push("紫微四化（当前时地未返回可用盘）");
	else if (!ziweiGender) unavailable.push("紫微大运/流年四化（缺性别：大运顺逆需性别，已仅出生年四化）");

	let snapshot = "";
	try {
		snapshot = buildSanShiUnitedSnapshotText({
			fields, options, nongli, displaySolarTime: solarTime, liureng, dunjia, taiyi, taiyiUnavailable,
			keData, sanChuan, lrLayout, liurengRefBundle, outerData, guirengType,
			liurengChartForLr: chartForLr, lrCastOverride, lrCastOpts, liurengRunYear: null, ziweiSihua,
		});
	} catch {
		snapshot = "";
	}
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
		...(taiyiUnavailable ? { taiyiUnavailable } : {}),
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
			date,
			time,
			zone: params.zone,
			lon: params.lon,
			lat: params.lat,
			options,
			displaySolarTime: solarTime,
			guirengType,
			...(taiyiUnavailable ? { taiyiUnavailable } : {}),
			liurengChartForLr: chartForLr,
			lrCastOverride,
			lrCastOpts,
			missingSolar: hasTimeOptions && !solarTime,
			solarFallback: qimenTimeAlg === 0 && effectiveQimenTimeAlg === 1,
		},
		unavailable,
		ziweiSihua,
	};
}
