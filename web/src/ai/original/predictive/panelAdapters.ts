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

export interface NatalContext {
	params: Record<string, any>;
	chart: Record<string, any>;
	[key: string]: any;
}

// PerChart.getParallel walks this original body sequence when it builds its
// contra-parallel map. Rust JSON maps are serialized by key, so restore that
// sequence for text exports without changing any of the calculated pairs.
const PARALLEL_BODY_ORDER = [
	'Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto',
	'Chiron','North Node','South Node','Syzygy','Pars Fortuna','Dark Moon','Purple Clouds','Pholus',
	'Ceres','Pallas','Juno','Vesta','Intp_Apog','Intp_Perg','MC','IC','Asc','Desc',
];
function orderedDeclParallel(value: any): any {
	const contra=value?.contraParallel;
	if (!contra || typeof contra !== 'object' || Array.isArray(contra)) return value;
	const remaining=Object.keys(contra).filter(key=>!PARALLEL_BODY_ORDER.includes(key));
	const entries=[...PARALLEL_BODY_ORDER,...remaining]
		.filter(key=>Object.prototype.hasOwnProperty.call(contra,key)).map(key=>[key,contra[key]]);
	return {...value,contraParallel:Object.fromEntries(entries)};
}

/** 本仓命盘 result（`{result:{chart}}` 或 `{chart}`）→ 原版 natalChartObj 形状。 */
export function natalChatObjFrom(chart: any): NatalContext {
	const payload = chart && chart.result !== undefined ? chart.result : chart;
	const c = (payload && payload.chart) || (chart && chart.chart) || {};
	// 输入参数保留日期、时间等移动端字段；实算回包中的同名参数优先，
	// 例如经纬度的原版度分表示与实际排盘口径一致。
	const params = { ...((chart && chart.params) || {}), ...((payload && payload.params) || {}) };
	return { ...(payload || {}), params, chart: c,
		...(payload?.declParallel ? {declParallel:orderedDeclParallel(payload.declParallel)} : {}) };
}

/** Page snapshot state shared by the original solar-arc and profection forms. */
export function timedPredictiveSnapshotParams(
	natal: NatalContext,
	base: Record<string, any>,
	applied: {date:string;time:string;zone:string;ad:number;orb:number;node:boolean},
): Record<string, any> {
	// These forms retain tmType='y' in their own state. The independent +/-
	// selector starts at four minutes and does not update this snapshot field.
	const time = /^\d{2}:\d{2}$/.test(applied.time) ? `${applied.time}:00` : applied.time;
	return {...base, lon:natal.params?.lon??base.lon, lat:natal.params?.lat??base.lat,
		dirLon:undefined, dirLat:undefined, datetime:`${applied.date} ${time}`, tmType:'y',
		ad:applied.ad, dirZone:applied.zone, asporb:applied.orb, nodeRetrograde:applied.node};
}

/** 本仓推运结果（金标嵌套 aspects 优先，旧扁平 aspectsToNatal 兼容）→ 原版 dirChart `result` 形状。 */
export function dirResultFrom(panelResult: any): Record<string, any> | null {
	if (!panelResult) return null;
	const chart =
		panelResult.chart ||
		(panelResult.dirChart && panelResult.dirChart.chart) ||
		panelResult.dirChart ||
		null;
	const objects = Array.isArray(chart && chart.objects) ? chart.objects : [];
	if (!objects.length) return null;
	// houses：太阳弧 chart 无 houses，退到流年整盘快照 dirChart.chart.houses；都没有就留空（不编宫位）。
	const houses = Array.isArray(chart && chart.houses) && chart.houses.length
		? chart.houses
		: Array.isArray(panelResult.dirChart && panelResult.dirChart.chart && panelResult.dirChart.chart.houses)
		? panelResult.dirChart.chart.houses
		: [];
	// aspects：金标形状直接是原版 {directId, objects:[{natalId, aspect, delta}]}（delta 即容许度），原样搬运；
	// 旧扁平 {a,b,aspect,orb} 才需要键名映射。
	const nested = Array.isArray(chart && chart.aspects) ? chart.aspects : [];
	const aspects = nested.length
		? nested.map((group: any) => ({
			directId: group && group.directId,
			objects: Array.isArray(group && group.objects)
				? group.objects.map((item: any) => ({
					natalId: item && item.natalId,
					aspect: item && item.aspect,
					delta: item && item.delta,
				}))
				: [],
		}))
		: Array.isArray(panelResult.aspectsToNatal)
		? panelResult.aspectsToNatal.map((item: any) => ({
			directId: item.a,
			objects: [{
				natalId: item.b,
				aspect: item.aspect,
				delta: item.orb,
			}],
		}))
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
export function profectionParams(base: Record<string, any>, grain: string, start: string): Record<string, any> {
	return { ...(base || {}), profGrain: grain, profStart: start };
}
