// @ts-nocheck
/**
 * 星阙原版 `components/direction/AstroDirectMain.js` —— 逐字移植（本仓 web/src/ai/original/astro/，task-19）。
 *
 * 原版来源：astrostudyui/src/components/direction/AstroDirectMain.js
 * 原版 sha256：54dbf645278112db3212b9ca6745695773ee34d9bd678b025b7961b7ada05122
 * 原版行数：2069
 *
 * 逐字移植两部分：
 *  ① components/direction/AstroDirectMain.js [66][85..441]（第 66 行 safeHelperLines 被 builder 尾部调用）：AI_EXPORT_PLANET_INFO / CORE_PD_SUPPORTED_BASE_IDS /
 *     msg / msgWithHouse / degreeText / primaryDirectionMethodText / primaryDirectionTimeKeyText /
 *     extDirectionBaseText / directionObjText / isBoundDirectionRow / baseDirectionObjectId /
 *     isCoreUnsupportedDirectionRow / appendBirthAndChartInfo / **buildPrimaryDirectSnapshotText**；
 *  ② components/astro/AstroHelper.js [34..69]：**splitDegree**（原版经 AstroHelper.splitDegree 调用；
 *     与 utils/astroAiSnapshot 里的同名函数实现不同，故此处逐字搬入而非替换）。
 * 登记改动：
 *  A. import 改指本仓既有移植（astroConst/astroText/planetHouseInfo/astroAiSnapshot/primaryDirectionSync）；
 *  B. `AstroHelper.splitDegree(` → 本地 `splitDegree(`（函数体见上，逐字）；
 *  C. `buildPrimaryDirectSnapshotText` 加 `export`（原版为文件内私有；函数体一字未改）；
 *  D. **取数层替换**：原版数据来自 `chartObj.predictives.primaryDirection`（后端 /predict/pd 原始元组），
 *     本仓由 primaryDirectPersist.ts 把原生 `PdEventRow[]` 还原成同一元组形状（[arc, promittor,
 *     significator, ·, dateUTC]，第 4 位 builder 不读）；
 *  E. `readPdSphereStamp(obj.params)` → 本地 shim 恒 null（本仓无 3D 主限天球「最近选中行」盖章，
 *     原版该段只在用户于 3D 球上选行后才出现 → 本仓等价于未选，零输出）。
 *
 * 重新生成：node scripts/ai-oracle/port-primary-original.mjs
 */

import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import { appendPlanetHouseInfoById } from './planetHouseInfo';
import { buildCurrentMomentLines, buildMethodNoteLines } from './astroAiSnapshot';
import { getPdMethodLabel, getPdTimeKeyLabel, pdSolarArcRegressiveApplies, PD_FRAME_LABELS, PD_FRAMEWORK_LABELS } from './primaryDirectionSync';
import {parsePrimaryStarPoint} from '../../../direction/primaryStarPoint';
import {projectionChoiceLabel} from '../../../direction/pdProjectionChoices';

// [登记 E] 原版 components/../utils/pdSphereStamp 的 readPdSphereStamp(obj.params)：
// 读「3D 主限天球上用户最近选中行」的盖章文本。本仓主限天球面板无该盖章机制（选中态只在页面本地），
// 因此恒返回 null —— 与原版「用户未在 3D 球上选行」完全等价，该段零输出。
function readPdSphereStamp(_params: any){
	return null;
}

// ── 以下为 components/astro/AstroHelper.js [34..69] 的 splitDegree（逐字搬入，登记 B）──
export function splitDegree(degree){
	let res = [];
	let degstr = degree + '';
	degstr = degstr.toLowerCase();
	let parts = degstr.split('e');
	let deg = parseFloat(degree + '');
	res[0] = parseInt(degree + '');
	let neg = false;
	if(deg < 0){
		neg = true;
		deg = Math.abs(deg);
		res[0] = Math.abs(res[0]);
	}

	if(parts.length === 2 && parseInt(parts[1]) < 0){
		res[0] = 0;
		deg = 0;
	}
	let minute = (deg - res[0]) * 60;
	res[1] = parseInt(Math.floor(minute) + '');
	let sec = (minute - res[1]) * 60;
	res[2] = parseInt(Math.round(sec) + '');
	if(res[2] === 60){
		res[1] = res[1] + 1;
		res[2] = 0;
	}
	if(res[1] === 60){
		res[0] = res[0] + 1;
		res[1] = 0;
	}
	if(neg){
		res[0] = 0 - res[0];
		res[3] = ['-'];
	}
	return res;
}

// ── 以下为 components/direction/AstroDirectMain.js [85..441]（逐字）──
const safeHelperLines = (fn, ...args)=>(typeof fn === 'function' ? fn(...args) : []);

const AI_EXPORT_PLANET_INFO = {
	showHouse: 1,
	showRuler: 1,
};
const CORE_PD_SUPPORTED_BASE_IDS = new Set([
	AstroConst.SUN,
	AstroConst.MOON,
	AstroConst.MERCURY,
	AstroConst.VENUS,
	AstroConst.MARS,
	AstroConst.JUPITER,
	AstroConst.SATURN,
	AstroConst.URANUS,
	AstroConst.NEPTUNE,
	AstroConst.PLUTO,
	AstroConst.NORTH_NODE,
	AstroConst.PARS_FORTUNA,
	AstroConst.ASC,
	AstroConst.MC,
	AstroConst.VERTEX,
]);

function msg(id){
	if(id === undefined || id === null){
		return '';
	}
	if(AstroText.AstroTxtMsg[id]){
		return AstroText.AstroTxtMsg[id];
	}
	if(AstroText.AstroMsg[id]){
		return `${AstroText.AstroMsg[id]}`;
	}
	return `${id}`;
}

function msgWithHouse(chartObj, id){
	return appendPlanetHouseInfoById(
		msg(id),
		chartObj,
		id,
		AI_EXPORT_PLANET_INFO
	);
}

function degreeText(value, pdMethod){
	if(pdMethod === 'horosa_legacy'){
		const deg = splitDegree(value);
		return `${deg[0]}度${deg[1]}分`;
	}
	const num = Number(value);
	if(Number.isNaN(num)){
		return `${value || ''}`.trim();
	}
	const neg = num < 0 ? '-' : '';
	const abs = Math.abs(num);
	const d = Math.floor(abs);
	let m = Math.floor((abs - d) * 60);
	if(m >= 60){
		m = 0;
	}
	return `${neg}${d}度${m}分`;
}

// 方位法 / 时间换算的显示名统一走 primaryDirectionSync 的权威 label 字典(覆盖全部方位法与时间换算)，
// 供 AI 导出 / AI 挂载快照复用。此前这里只识别 horosa_legacy、其余一律回退 'Alchabitius'，
// 会把 Placidus / Regiomontanus / Meridian 等全部误标为 Alchabitius——已并入共享字典消除分叉。
function primaryDirectionMethodText(val){
	return getPdMethodLabel(val);
}

function primaryDirectionTimeKeyText(val){
	return getPdTimeKeyLabel(val);
}

// S/P 扩展本体的语义短名(N_Cusp3_0/N_Syzygy_0/N_Spirit_0 等;非扩展体返回 null 走 msgWithHouse)
function extDirectionBaseText(base){
	const b = `${base || ''}`;
	const mc = /^Cusp(\d+)$/.exec(b);
	if(mc){
		return `第${mc[1]}宫头`;
	}
	if(b === 'Syzygy'){
		return '产前朔望';
	}
	if(b === 'Spirit'){
		return '精神点';
	}
	return null;
}

function directionObjText(text, chartObj){
	if(!text){
		return '';
	}
	const parts = `${text}`.split('_');
	if(parts.length < 2){
		return `${text}`;
	}
	const bodyText = (b)=>extDirectionBaseText(b) || msgWithHouse(chartObj, b);
	const star = parsePrimaryStarPoint(text);
	if(star){
		const name = msgWithHouse(chartObj, star.name) || star.name;
		const suffix = star.degree ? `的${star.degree}度${star.head === 'D' ? '右' : star.head === 'S' ? '左' : ''}相位处` : '';
		return `恒星 ${name}${suffix}`;
	}
	if(parts[0] === 'T'){
		return `${msgWithHouse(chartObj, parts[2])}的${msgWithHouse(chartObj, parts[1])}界`;
	}
	if(parts[0] === 'A'){
		return `${bodyText(parts[1])}的映点`;
	}
	if(parts[0] === 'C'){
		return `${bodyText(parts[1])}的反映点`;
	}
	if(parts[0] === 'D'){
		return `${bodyText(parts[1])}的${parts[2]}度右相位处`;
	}
	if(parts[0] === 'S'){
		return `${bodyText(parts[1])}的${parts[2]}度左相位处`;
	}
	if(parts[0] === 'N'){
		if(parts[2] && parts[2] !== '0'){
			return `${bodyText(parts[1])}的${parts[2]}度相位处`;
		}
		return `${bodyText(parts[1])}`;
	}
	// P2 扩展迫星七前缀(与表格 convertText 语义同源,纯文本版;绝不裸 ID 出快照/导出)
	if(parts[0] === 'PD'){
		return `${bodyText(parts[1])}的赤纬平行点`;
	}
	if(parts[0] === 'PC'){
		return `${bodyText(parts[1])}的反平行点`;
	}
	if(parts[0] === 'MP' || parts[0] === 'RP'){
		const axis = { '0': 'MC', '90': 'ASC', '180': 'IC', '270': 'DSC' }[parts[2]] || parts[2];
		return `${bodyText(parts[1])}的${parts[0] === 'MP' ? '世界平行' : '急动平行'}·${axis}`;
	}
	if(parts[0] === 'LT'){
		return `${`${parts[1]}`.replace(/^Pars /, '')}点`;
	}
	if(parts[0] === 'HC'){
		const mh = /^Cusp(\d+)$/.exec(`${parts[1] || ''}`);
		return `第${mh ? mh[1] : parts[1]}宫头`;
	}
	return `${text}`;
}

function isBoundDirectionRow(pd){
	if(!pd || !pd.length){
		return false;
	}
	const promittor = pd[1] ? `${pd[1]}` : '';
	const significator = pd[2] ? `${pd[2]}` : '';
	return promittor.indexOf('T_') === 0 || significator.indexOf('T_') === 0;
}

function baseDirectionObjectId(text){
	const parts = `${text || ''}`.split('_');
	if(parts.length < 3){
		if(parts.length === 2 && (parts[0] === 'A' || parts[0] === 'C')){
			return parts[1];
		}
		return `${text || ''}`.trim();
	}
	if(parts[0] === 'T'){
		return `${parts[1] || ''}`.trim();
	}
	return parts.slice(1, parts.length - 1).join('_').trim();
}

function isCoreUnsupportedDirectionRow(pd){
	if(!pd || !pd.length){
		return false;
	}
	if(isBoundDirectionRow(pd)){
		return true;
	}
	const promBase = baseDirectionObjectId(pd[1]);
	const sigBase = baseDirectionObjectId(pd[2]);
	return !CORE_PD_SUPPORTED_BASE_IDS.has(promBase) || !CORE_PD_SUPPORTED_BASE_IDS.has(sigBase);
}

function appendBirthAndChartInfo(lines, chartObj){
	const obj = chartObj || {};
	const params = obj.params || {};
	const chart = obj.chart || {};
	lines.push('[出生时间]');
	if(params.birth){
		lines.push(`出生时间：${params.birth}${chart.dayofweek ? ` ${chart.dayofweek}` : ''}`);
	}else{
		lines.push('出生时间：无');
	}
	if(chart.nongli && chart.nongli.birth){
		lines.push(`真太阳时：${chart.nongli.birth}`);
	}

	lines.push('');
	lines.push('[星盘信息]');
	if(params.lon || params.lat){
		lines.push(`经纬度：${params.lon || ''} ${params.lat || ''}`.trim());
	}
	if(params.zone !== undefined && params.zone !== null){
		lines.push(`时区：${params.zone}`);
	}
	const zodiacalRaw = chart.zodiacal || AstroConst.ZODIACAL[`${params.zodiacal}`];
	const zodiacal = zodiacalRaw === AstroConst.SIDEREAL ? (AstroText.AstroTxtMsg[AstroConst.SIDEREAL] || zodiacalRaw) : zodiacalRaw;
	if(zodiacal){
		lines.push(`黄道：${zodiacal}`);
	}
	const hsys = AstroConst.HouseSys[`${params.hsys}`] || chart.hsys;
	if(hsys){
		lines.push(`宫制：${hsys}`);
	}
	if(chart.isDiurnal !== undefined && chart.isDiurnal !== null){
		lines.push(`盘型：${chart.isDiurnal ? '日生盘' : '夜生盘'}`);
	}
}

export function buildPrimaryDirectSnapshotText(chartObj){
	const lines = [];
	const obj = chartObj || {};
	const allPds = obj.predictives && Array.isArray(obj.predictives.primaryDirection) ? obj.predictives.primaryDirection : [];
	const showPdBounds = !(obj.params && (obj.params.showPdBounds === 0 || obj.params.showPdBounds === false));
	const pdMethod = obj.params?.pdProjection === 'horosa_legacy' ? 'horosa_legacy' : (obj.params?.pdMethod || 'core_alchabitius');
	const pdTimeKey = obj.params && obj.params.pdTimeKey ? obj.params.pdTimeKey : 'Ptolemy';
	const degreeLabel = pdMethod === 'horosa_legacy' ? '赤经' : 'Arc';
	// 与表格 convertToDataSource 口径一致:showPdBounds 只隐藏 core_alchabitius 的界限法行;
	// 新方位法的界(T_)行只在 pdTerms 勾选时产出,应随导出/挂载显示(否则用户勾了界、AI 导出却没有)。
	// 🔴 S/P 扩展行放行(与表格 isExtensionRow 同构):core 白名单是「历史默认体」集,
	// 用户勾选产生的扩展行(HC_/FS_/LT_/平行 PD_/PC_/MP_/RP_ 迫星、Cusp/恒星/阿点/朔望/精神点应星)
	// 被它误滤 = AI 导出/挂载快照永远缺扩展行(表格显示与 ground-truth 不一致)。
	const extParams = obj.params || {};
	const extSigKeys = Array.isArray(extParams.pdSignificators) ? extParams.pdSignificators : [];
	const isExtensionDirectionRow = (pd)=>{
		const prom = `${(pd && pd[1]) || ''}`;
		if(/^(HC|FS|FSD|FSS|LT|PD|PC|MP|RP)_/.test(prom)){ return true; }
		if(!extSigKeys.length){ return false; }
		const sigBase = `${(pd && pd[2]) || ''}`.split('_')[1] || '';
		if(extSigKeys.indexOf('Desc') >= 0 && sigBase === 'Desc'){ return true; }
		if(extSigKeys.indexOf('IC') >= 0 && sigBase === 'IC'){ return true; }
		if(extSigKeys.indexOf('Syzygy') >= 0 && sigBase === 'Syzygy'){ return true; }
		if(extSigKeys.indexOf('Spirit') >= 0 && sigBase === 'Spirit'){ return true; }
		if(extSigKeys.indexOf('Cusps') >= 0 && /^Cusp\d+$/.test(sigBase)){ return true; }
		if((extSigKeys.indexOf('Stars') >= 0 || extSigKeys.indexOf('Lots') >= 0)
			&& sigBase && !/^(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto)$/.test(sigBase)){
			return true;
		}
		return false;
	};
	const pds = allPds.filter((pd)=>{
		if(pdMethod === 'core_alchabitius' && isCoreUnsupportedDirectionRow(pd) && !isExtensionDirectionRow(pd)){
			return false;
		}
		if(!showPdBounds && pdMethod === 'core_alchabitius' && isBoundDirectionRow(pd)){
			return false;
		}
		return true;
	});

	appendBirthAndChartInfo(lines, obj);

	const pdParams = obj.params || {};
	const pdTypeText = Number(pdParams.pdtype) === 4 ? '场平面（Field Plane）' : Number(pdParams.pdtype) === 1 ? '世俗（In Mundo）' : '黄道（In Zodiaco）';
	const wantDirect = pdParams.pdDirect === 0 ? false : true;
	const wantConverse = !!pdParams.pdConverse;
	let pdDirText = '顺向 Direct';
	if(wantDirect && wantConverse){
		pdDirText = '顺向 Direct + 逆向 Converse';
	}else if(wantConverse){
		pdDirText = '逆向 Converse';
	}
	lines.push('');
	lines.push('[主限法设置]');
	lines.push(`推运方法：${primaryDirectionMethodText(pdMethod)}`);
	lines.push(`度数换算：${primaryDirectionTimeKeyText(pdTimeKey)}`);
	lines.push(`方向类型：${pdTypeText}`);
	lines.push(`向运方向：${pdDirText}`);
	lines.push(`映点迫星：${pdParams.pdAntiscia ? '是' : '否'}`);
	lines.push(`界迫星：${pdParams.pdTerms ? '是' : '否'}`);
	// 解耦九键设置行(AI 解读 ground-truth 与盘同口径;默认值也照实写,便于 LLM 对照)
	const projection=pdParams.pdProjection||'ptolemy';
	let projLabel = projectionChoiceLabel(projection,pdParams.pdGeometry==='classic'?'classic':'improved',{
		pdtype:Number(pdParams.pdtype)||0,pdFrame:pdParams.pdFrame||'alcabitius',
		pdParallel:pdParams.pdParallel===true||pdParams.pdParallel==='true'||Number(pdParams.pdParallel)===1,
	});
	// 已接入独立世俗计算的投影和时圈不标为核内回退。
	const PROJ_WITH_MUNDO = ['placidus', 'regiomontanus', 'campanus', 'topocentric'];
	const dedicatedFrame = (pdParams.pdProjection || 'ptolemy') === 'ptolemy'
		&& ['alcabitius', 'meridian', 'equal_hour_circle', 'porphyry', 'equal'].includes(pdParams.pdFrame || 'alcabitius');
	if(Number(pdParams.pdtype) === 1 && PROJ_WITH_MUNDO.indexOf(pdParams.pdProjection) < 0 && !dedicatedFrame){
		projLabel += '（世界主限下走核内基线）';
	}
	if(Number(pdParams.pdtype) === 4 && !['ptolemy','placidus','regiomontanus','campanus','morinus','in_zodiaco_abs','in_zodiaco_lon'].includes(pdParams.pdProjection)){
		projLabel += '（Field Plane 下走核内基线）';
	}
	const frameLabel = PD_FRAME_LABELS[pdParams.pdFrame] || pdParams.pdFrame || 'Alcabitius';
	const fwLabel = PD_FRAMEWORK_LABELS[pdParams.pdFramework] || pdParams.pdFramework || '相位主限';
	lines.push(`弧算法（投影）：${projLabel}`);
	lines.push(`盘面宫制（分宫）：${frameLabel}`);
	lines.push(`框架：${fwLabel}`);
	lines.push(`相位侧：${Number(pdParams.pdAspectSide)===1?'只出右旋':Number(pdParams.pdAspectSide)===2?'只出左旋':'两侧都出'}`);
	lines.push(`传统逆向：${pdParams.pdTradConverse===false||pdParams.pdTradConverse===0||pdParams.pdTradConverse==='0'||pdParams.pdTradConverse==='false'?'关':'开'}`);
	lines.push(`相位点黄纬：${['在黄道上','合冲带黄纬','余弦递减','线性递减','按宫位'][Number(pdParams.pdPromAspectLat)]||'在黄道上'}`);
	const pointOptionOn=(v:any)=>v===true||v===1||v==='1'||v==='true';
	for(const [key,label] of [['pdIgnoreSigLat','忽略应星黄纬'],['pdIgnorePromLat','忽略迫星黄纬'],['pdLunarParallax','月亮视差'],['pdTruePosition','真位置']]){
		lines.push(`${label}：${pointOptionOn(pdParams[key])?'开':'关'}`);
	}
	lines.push(`日期年长：${Number(pdParams.pdYearDays) === 1 ? '365 / 366' : '实际天数'}`);
	if(pdSolarArcRegressiveApplies(pdTimeKey)) lines.push(`逆向弧用出生前太阳：${Number(pdParams.pdSolarArcRegressive) === 1 ? '开' : '关'}`);
	if(pdParams.pdParallel){
		lines.push(`平行迫星：${pdParams.pdtype === 1 ? '世界平行' : '赤纬平行（映点法）'}`);
	}
	if(pdParams.pdRaptParallel){
		lines.push('急动平行迫星：是');
	}
	if(pdParams.termsVariant >= 1 && pdParams.termsVariant <= 4){   // [F4] 放行自定义(4)
		// [0h] 标签正名(旧「莉莉界」)+迦勒底(3)放行:主限法链此前三元限死 1/2,全局选迦勒底被静默降 0。
		lines.push(`界系：${({ 1: '托勒密界·校勘本', 2: '托勒密界·经典传本', 3: '迦勒底界', 4: '自定义界表' })[pdParams.termsVariant]}`);   // [R2-4] 补 4,否则快照出「界系：undefined」
	}
	if(pdParams.pdTimeKey === 'User' && pdParams.pdTimeKeyCustom){
		lines.push(`自定义钥匙率：${pdParams.pdTimeKeyCustom}°/年`);
	}
	if(Array.isArray(pdParams.pdSignificators) && pdParams.pdSignificators.length){
		lines.push(`应星扩展：${pdParams.pdSignificators.join('、')}`);
	}
	if(Array.isArray(pdParams.pdPromissorTypes) && pdParams.pdPromissorTypes.length){
		lines.push(`迫星扩展：${pdParams.pdPromissorTypes.join('、')}`);
	}
	lines.push(`显示界限法：${showPdBounds ? '是' : '否'}`);

	lines.push('');
	lines.push('[主限法表格]');
	lines.push(`| ${degreeLabel} | 迫星 | 应星 | 日期(UTC) |`);   // [Q-176/T-116e] 引擎给的是 UTC 墙钟,快照表头一并标明(AI 据此换算本地)
	lines.push('| --- | --- | --- | --- |');
	if(pds.length === 0){
		lines.push('| 无 | 无 | 无 | 无 |');
	}else{
		pds.forEach((pd)=>{
			const degree = degreeText(pd && pd[0], pdMethod);
			const promittor = directionObjText(pd && pd[1], obj);
			const significator = directionObjText(pd && pd[2], obj);
			const date = pd && pd[4] ? `${pd[4]}` : '';
			lines.push(`| ${degree || '无'} | ${promittor || '无'} | ${significator || '无'} | ${date || '无'} |`);
		});
	}
	// [YB v42] 尾部补 [当前时点]/[方法说明](共享 helper;段头已登 preset;只动 primarydirect 这一支 builder)。
	// extraLines 提示行:表中日期距今最近的 arc 行(帮 AI 从长表中锚定当下应期;解析不出日期则省略)。
	let nearestLine = '';
	if(pds.length){
		const nowMs = Date.now();
		let best = null;
		pds.forEach((pd)=>{
			const t = Date.parse(`${(pd && pd[4]) || ''}`.trim().replace(/\//g, '-'));
			if(Number.isNaN(t)){ return; }
			const dist = Math.abs(t - nowMs);
			if(!best || dist < best.dist){ best = { pd, dist }; }
		});
		if(best){
			const bpd = best.pd;
			nearestLine = `表中距今最近行：${degreeText(bpd && bpd[0], pdMethod) || '无'}（${directionObjText(bpd && bpd[1], obj) || '无'} → ${directionObjText(bpd && bpd[2], obj) || '无'}，${bpd && bpd[4] ? `${bpd[4]}` : '无'}）`;
		}
	}
	// [WP-5.5] 主限天球可选行:用户最近在 3D 球上选中/播放的向运(≤24h 有效,防跨日陈旧)。
	// 文本由 AstroPDSphere 从选中 row 既有字段拼好盖章,此处只读不再推导。
	// [挂载自检 F-11·P0] 只认同一张盘(签名=obj.params 的 date/time/lon/lat)的盖章:此前无签名,A 盘选过行 → B 盘快照也带 A 行。
	const sphereStamp = readPdSphereStamp(obj.params || {});
	if(sphereStamp){
		lines.push('');
		lines.push('[主限天球·当前动画所指]');
		lines.push(`${sphereStamp.txt}`);
	}
	lines.push('');
	lines.push(...safeHelperLines(buildCurrentMomentLines, obj, nearestLine ? [nearestLine] : []));
	lines.push(...safeHelperLines(buildMethodNoteLines, 'primarydirect'));
	while(lines.length && lines[lines.length - 1] === ''){ lines.pop(); }
	return lines.join('\n');
}
