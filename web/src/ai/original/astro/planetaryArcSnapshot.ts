// @ts-nocheck
/**
 * 星阙原版 `components/astro/AstroPlanetaryArc.js` —— 逐字移植（区间抽取 + 登记的取数层替换）。
 *
 * 原版来源：astrostudyui/src/components/astro/AstroPlanetaryArc.js
 * 原版 sha256：5cc057e112997d6dc2685834a68a5a73db7f32db66ac5bbc312a0d35ce428e89
 * 原版行数：285
 *
 * 逐字移植：ARC_SOURCES[21] / PLANETARY_ARC_DEFAULT_OPTS[23] / safeHelperLines[27] / natalParams[29..45] /
 * todayStr[49..53] / **formatArcSnapshot[56..102]**（本键全部文案与表结构）/ opts+查询参数组装[110..118]
 * （置于 planetaryArcQueryParams 内，逐字，末尾仅补 return params）。
 * **取数层替换（登记）**：原版 builder[107..126] 内部 `await request(ServerRoot + '/predict/planetaryarc')`
 * 取回 `data[ResultKey]` 再交给 formatArcSnapshot；本仓改为**入参 result**：
 *   result ← 原生 `astro_predictive_native{method:"planetary_arc"}` 回包，经 planetaryArcResultOf() 归一为
 *   原版形状 `{chart:{objects,houses,aspects:[{directId,objects:[{natalId,aspect,delta}]}]}}`
 *   （字段名与原生回包完全同名，见 direction/AstroPlanetaryArcNativePanel.tsx 的 ArcResponse）。
 * request/结果解包那三行（原版 [119..122] 前段）整体移除，其余文案与顺序一字未改。
 *
 * 重新生成：node scripts/ai-oracle/port-minor-original.mjs
 */
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import { buildStarAndLotPositionLines, buildHouseCuspLines, buildPredictiveBirthLines, buildCurrentMomentLines, buildMethodNoteLines } from './astroAiSnapshot';
import { natalClassicalParams, transitOrbDefault } from '../../../renderers/astroClassical/AstroExtraCommon';

export const ARC_SOURCES = [AstroConst.MOON, AstroConst.MERCURY, AstroConst.VENUS, AstroConst.MARS, AstroConst.JUPITER, AstroConst.SATURN, AstroConst.SUN];

const PLANETARY_ARC_DEFAULT_OPTS = { arcSource: AstroConst.MOON, datetime: '', asporb: 1, nodeRetrograde: false };   // asporb 运行时以 transitOrbDefault() 覆盖

const safeHelperLines = (fn, ...args)=>(typeof fn === 'function' ? fn(...args) : []);

function natalParams(chartObj){
	const q = chartObj ? (chartObj.params || {}) : {};
	const params = { ...q };
	if(q.birth){
		const parts = q.birth.split(' ');
		params.date = parts[0];
		params.time = parts[1];
	}
	return {
		date: params.date, time: params.time, ad: params.ad ? params.ad : 1,
		zone: params.zone, dirZone: params.zone, lon: params.lon, lat: params.lat,
		gpsLat: params.gpsLat, gpsLon: params.gpsLon, hsys: params.hsys,
		zodiacal: params.zodiacal, siderealAyanamsa: params.siderealAyanamsa, tradition: params.tradition,
		// [0d] 古典口径段(单源):此前只带基础键,推运链丢古典口径。
		...natalClassicalParams(params),
	};
}

function todayStr(){
	const d = new Date(Date.now() + 24 * 3600 * 1000);
	const p2 = (v)=>`${v}`.padStart(2, '0');
	return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}

function formatArcSnapshot(result, title, intro, natalChartObj){
	if(!result || !result.chart || !Array.isArray(result.chart.aspects)){ return ''; }
	const sym = (id) => (AstroText.AstroTxtMsg[id] || `${id}`);
	const asp = (deg) => (AstroText.AstroTxtMsg['Asp' + deg] || `${deg}°`);
	const lines = [];
	lines.push(`[${title}]`);
	if(intro){ lines.push(intro); }
	// 本命盘配置(内圈)
	const natalStars = buildStarAndLotPositionLines(natalChartObj);
	const natalHouses = buildHouseCuspLines(natalChartObj);
	// [YB v42] 生辰行并入既有 [本命盘配置] 段头部(裸行版,不新开段;无生辰数据 → 输出与现状逐字一致)。
	const natalBirth = safeHelperLines(buildPredictiveBirthLines, natalChartObj);
	if(natalStars.length || natalHouses.length || natalBirth.length){
		lines.push('');
		lines.push('[本命盘配置]');
		if(natalBirth.length){ lines.push(...natalBirth); }
		if(natalStars.length){ lines.push('星与虚点'); lines.push(...natalStars); }
		if(natalHouses.length){ lines.push('宫位宫头'); lines.push(...natalHouses); }
	}
	// 向运盘配置(时段盘/外圈):result 本身即向运盘 chartObj
	const arcStars = buildStarAndLotPositionLines(result);
	const arcHouses = buildHouseCuspLines(result);
	if(arcStars.length || arcHouses.length){
		lines.push('');
		lines.push('[时段盘配置]');
		if(arcStars.length){ lines.push('星与虚点'); lines.push(...arcStars); }
		if(arcHouses.length){ lines.push('宫位宫头'); lines.push(...arcHouses); }
	}
	lines.push('');
	lines.push('[相位]');
	lines.push('| 向运星 | 相位 | 本命星 | 误差 |');
	lines.push('| --- | --- | --- | --- |');
	let n = 0;
	result.chart.aspects.forEach((row) => {
		(row.objects || []).forEach((o) => {
			if(n >= 120){ return; }
			lines.push(`| ${sym(row.directId)} | ${asp(o.aspect)} | ${sym(o.natalId)} | ${(o.delta !== undefined ? Math.round(o.delta * 1000) / 1000 : '')} |`);
			n += 1;
		});
	});
	// [YB v42] 尾部补 [当前时点]/[方法说明](共享 helper;段头已登 preset;组件存档路径无 natalChartObj 时优雅降级)。
	lines.push('');
	lines.push(...safeHelperLines(buildCurrentMomentLines, natalChartObj));
	lines.push(...safeHelperLines(buildMethodNoteLines, 'planetaryarc'));
	while(lines.length && lines[lines.length - 1] === ''){ lines.pop(); }
	return lines.join('\n');
}

// ── 原版 [110..118]：opts 归一 + 后端查询参数组装（逐字；末尾仅补 return）──
export function planetaryArcQueryParams(chartObj, opts){
		const o = { ...PLANETARY_ARC_DEFAULT_OPTS, ...(opts && typeof opts === 'object' ? opts : {}) };
		const arcSource = ARC_SOURCES.indexOf(o.arcSource) >= 0 ? o.arcSource : AstroConst.MOON;
		const datetime = `${o.datetime || ''}`.trim() || todayStr();
		// [基线锚审计 病3·镜像型] 缺省回退 transitOrbDefault()(schema globalCurrent 同源;曾静态 1:
		// 全局 3° 时挂载拨 3 想同步页面被剪空,无头却按 1° 算——两端各执一词)。
		const asporb = (o.asporb !== undefined && o.asporb !== null && `${o.asporb}` !== '' && Number.isFinite(Number(o.asporb))) ? Number(o.asporb) : transitOrbDefault();
		// [Q-174/T-114] 南北交逆移:页面有该开关、Python webpredictsrv 也读,挂载与无头此前都表达不了。
		const nodeRetrograde = (o.nodeRetrograde === true || o.nodeRetrograde === 1 || o.nodeRetrograde === '1');
		const params = { ...natalParams(chartObj), datetime, asporb, arcSource, nodeRetrograde };
	return params;
}

// ── 取数层替换后的 builder（原版 [107..126] 的 request 段由 result 入参顶替；formatArcSnapshot 调用逐字）──
export function buildPlanetaryArcSnapshotText(chartObj, opts, result){
	if(!chartObj){ return ''; }
	if(!result){ return ''; }
	const intro = opts?.panelSnapshot
		? '行星弧：以所选天体的二次推运移动量为弧推进全盘。'
		: '行星弧(默认月亮弧)：以所选天体的二次推运移动量为弧推进全盘，看向运星对本命的相位。';
	return formatArcSnapshot(result, '行星弧（Planetary Arc）', intro, chartObj);
}
