/**
 * 「星运时限族」快照的**面板适配层**（不是原版逻辑，只做形状映射）。
 *
 * 为什么需要：原版 `buildPredictiveSnapshotText(natalChartObj, params, result, methodKey)` 里的 `result`
 * 是原版后端 `dirChart`（`{ chart: { objects: [{id, sign, signlon, lon}], aspects: [{directId,
 * objects:[{natalId, aspect, delta}]}] } }`）。本仓原生结果（`astro_predictive_native`）字段形状随
 * task-109 变成**金标形状**（rust/server-rs/tests/endpoints/predict-native.json.gz）：
 *  - 太阳弧 `solar_arc`：`{date, chart:{objects, aspects:[{directId, objects:[{natalId, aspect, delta}]}]},
 *    natalChart:{chart:{objects,houses,...}}, lots:[{id,lon,house}]}`（`chart` 无 houses）；
 *  - 流年 `transits`：`{date, pos, chart:{objects, aspects}, dirParams, lots,
 *    dirChart:{params, chart:{objects,houses,aspects(object)}, ...}}`（**无 natalChart**）。
 * 此外旧的扁平形状（`positions`/`aspectsToNatal`）仍被历史样本使用，作为兼容回落保留。
 * 本文件只做键名/容器搬运，不新增、不推导任何数值：
 *   `directId = a`、`natalId = b`、`delta = orb`（orb 即原版所称「误差」）、`objects = chart.objects`。
 * 本命原生回包中的 lots、接纳、互容、围攻和纬照等字段与 chart 同级，必须一并透传；
 * 否则原版快照生成器会把真实计算出的本命数据当作缺失。
 *
 * 纪律：本文件不产生任何数值，只做键名/容器搬运；任何 missing 都交给原版 builder 的「无」分支。
 */

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
	return value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export interface NatalContext {
	params: UnknownRecord;
	chart: UnknownRecord;
	[key: string]: unknown;
}

const PARALLEL_BODY_ORDER = [
	'Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto',
	'Chiron','North Node','South Node','Syzygy','Pars Fortuna','Dark Moon','Purple Clouds','Pholus',
	'Ceres','Pallas','Juno','Vesta','Intp_Apog','Intp_Perg','MC','IC','Asc','Desc',
];
function orderedDeclParallel(value: unknown): unknown {
	const rec = asRecord(value);
	const contra = rec.contraParallel;
	if (!contra || typeof contra !== 'object' || Array.isArray(contra)) return value;
	const contraRec = contra as UnknownRecord;
	const remaining = Object.keys(contraRec).filter(key => !PARALLEL_BODY_ORDER.includes(key));
	const entries = [...PARALLEL_BODY_ORDER, ...remaining]
		.filter(key => Object.prototype.hasOwnProperty.call(contraRec, key)).map(key => [key, contraRec[key]]);
	return { ...rec, contraParallel: Object.fromEntries(entries) };
}

/** 本仓命盘 result（`{result:{chart}}` 或 `{chart}`）→ 原版 natalChartObj 形状。 */
export function natalChatObjFrom(chart: unknown): NatalContext {
	const chartRec = asRecord(chart);
	const payload = chartRec.result !== undefined ? asRecord(chartRec.result) : chartRec;
	const c = asRecord(payload.chart ?? chartRec.chart);
	const params = { ...asRecord(chartRec.params), ...asRecord(payload.params) };
	return { ...payload, params, chart: c,
		...(payload.declParallel ? { declParallel: orderedDeclParallel(payload.declParallel) } : {}) };
}

/** Page snapshot state shared by the original solar-arc and profection forms. */
export function timedPredictiveSnapshotParams(
	natal: NatalContext,
	base: UnknownRecord,
	applied: {date:string;time:string;zone:string;ad:number;orb:number;node:boolean},
): UnknownRecord {
	const time = /^\d{2}:\d{2}$/.test(applied.time) ? `${applied.time}:00` : applied.time;
	return { ...base, lon: natal.params?.lon ?? base.lon, lat: natal.params?.lat ?? base.lat,
		dirLon: undefined, dirLat: undefined, datetime: `${applied.date} ${time}`, tmType: 'y',
		ad: applied.ad, dirZone: applied.zone, asporb: applied.orb, nodeRetrograde: applied.node };
}

/** 本仓推运结果（金标嵌套 aspects 优先，旧扁平 aspectsToNatal 兼容）→ 原版 dirChart `result` 形状。 */
export function dirResultFrom(panelResult: unknown): UnknownRecord | null {
	if (!panelResult || typeof panelResult !== 'object') return null;
	const res = panelResult as UnknownRecord;
	const dirChart = asRecord(res.dirChart);
	const dirChartInner = asRecord(dirChart.chart);
	const chart = asRecord(res.chart ?? dirChart.chart ?? res.dirChart);
	const objects = Array.isArray(chart.objects) ? chart.objects : [];
	if (!objects.length) return null;
	const houses = Array.isArray(chart.houses) && chart.houses.length
		? chart.houses
		: Array.isArray(dirChartInner.houses)
		? dirChartInner.houses
		: [];
	const nested = Array.isArray(chart.aspects) ? chart.aspects : [];
	const aspects = nested.length
		? nested.map((rawGroup) => {
			const group = asRecord(rawGroup);
			return {
				directId: group.directId,
				objects: Array.isArray(group.objects)
					? group.objects.map((rawItem) => {
						const item = asRecord(rawItem);
						return {
							natalId: item.natalId,
							aspect: item.aspect,
							delta: item.delta,
						};
					})
					: [],
			};
		})
		: Array.isArray(res.aspectsToNatal)
		? res.aspectsToNatal.map((rawItem) => {
			const item = asRecord(rawItem);
			return {
				directId: item.a,
				objects: [{
					natalId: item.b,
					aspect: item.aspect,
					delta: item.orb,
				}],
			};
		})
		: [];
	return {
		chart: {
			objects,
			houses,
			aspects,
		},
	};
}

/**
 * 小限（profection）用的 params：原版 `AstroProfection.snapshotParams` 把页面粒度/起点并入 params，
 * 这里按面板当前选择透传（`profGrain`/`profStart`），其余推运参数原样带过去。
 */
export function profectionParams(base: UnknownRecord, grain: string, start: string): UnknownRecord {
	return { ...(base || {}), profGrain: grain, profStart: start };
}
