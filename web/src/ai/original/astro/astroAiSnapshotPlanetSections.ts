// @ts-nocheck
/** astroAiSnapshot 行星、希腊点、12分度、主宰星链与宫神星表段（拆自原版 utils/astroAiSnapshot.js）。 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst";
import { buildWholeSignRulerRows, buildHouseSystemRulerRows, resolveHouseSystem, WHOLE_SIGN_RULERS_HEADERS, HOUSE_SYSTEM_RULERS_HEADERS } from "../../../renderers/astroClassical/wholeSignRulers";
import { getObjectsMapPure as getObjectsMap } from "../../../renderers/astroClassical/fortuneChartPrimitives";
import {
	EMPTY_CELL,
	WHOLE_SIGN_RULERS_HEAD,
	RULER_CALIBRE_LINE,
	HOUSE_SYSTEM_RULERS_COLLAPSED,
	gfmTableLines,
	msg,
	msgWithHouse,
	round3,
	formatSignDegree,
	lonToSignDegree,
	asNameList,
	getStarsMap,
	dignityText,
	formatSpeed,
	formatStarsLines,
} from "./astroAiSnapshotHelpers";

// [v2 排版批量·表化] 每星 ~24 属性 → 一段五块:◆位置与速度 / ◆坐标 / ◆尊贵与主宰 / ◆映点与东西 各成一表,
// ◆汇合恒星 保持 kv 行组(不定长列表不进表,星名行=v1 星曜行原文,恒星行值零变化)。
// 每 cell 值表达式与 v1 对应行冒号后逐字一致(坐标 cell 含 ˚ 同 v1);v1 行缺 → cell '—';
// v1 行存在但值为空串(如 东出星：)→ cell 保留空串。块内全行皆缺的星不出该行,块零行不出块。
export function buildPlanetSection(chartObj){
	const lines = [];
	const chart = chartObj && chartObj.chart ? chartObj.chart : {};
	const objectMap = getObjectsMap(chartObj);
	const starsMap = getStarsMap(chartObj);
	const orientOccident = chart.orientOccident || {};
	const nakshatras = (chart && chart.nakshatras) || chartObj.nakshatras || {};

	const posRows = [];
	const coordRows = [];
	const dignityRows = [];
	const antisciaRows = [];
	const starGroups = [];

	AstroConst.LIST_OBJECTS.forEach((id)=>{
		const obj = objectMap[id];
		if(!obj){
			return;
		}
		const name = msgWithHouse(id, chartObj);

		// ◆ 位置与速度 —— FIX-12 落座 cell 内联 29°歧度 / 燃烧之路 / 压抑之路 临界标(字面量原样保留,
		// 参 AstroPlanet.js:181,193,196)。落座列同 v1 无条件产出(星曜存在即有行)。
		let signDegCell = `${formatSignDegree(obj.sign, obj.signlon)}`;
		const extras = [];
		if(typeof obj.signlon === 'number' && Math.floor(obj.signlon) === 29){ extras.push('位于歧度'); }
		if(obj.isViaCombust){ extras.push('位于燃烧之路'); }
		if(obj.isViaRepression){ extras.push('位于压抑之路'); }
		if(extras.length){ signDegCell += '；' + extras.join('；'); }
		// FIX-7 月宿 nakshatra(印度盘场景关键;参 AstroPlanet.js:155,205)。lord 中文化用 AstroConst.NAK_LORD_CN
		// (含 7 行星 + Rahu/Ketu),勿用 AstroMsg(那是星历字体 glyph,会输出 'A/B/C')。
		const nak = nakshatras[id];
		let nakCell = EMPTY_CELL;
		if(nak && nak.index){
			const lordCn = AstroConst.NAK_LORD_CN && AstroConst.NAK_LORD_CN[nak.lord] ? AstroConst.NAK_LORD_CN[nak.lord] : (nak.lord || '');
			nakCell = `第${nak.index}宿 ${nak.name || ''}${nak.label ? `（${nak.label}）` : ''} 第${nak.pada || '?'}步·宿主${lordCn}`;
		}
		posRows.push([
			name,
			signDegCell,
			obj.house ? msg(obj.house) : EMPTY_CELL,
			nakCell,
			obj.meanSpeed !== undefined ? round3(obj.meanSpeed) : EMPTY_CELL,
			obj.lonspeed !== undefined ? formatSpeed(obj) : EMPTY_CELL,
		]);

		// ◆ 坐标(cell 含 ˚,与 v1 行值逐字一致)
		const coordCells = [
			obj.lon !== undefined ? `${round3(obj.lon)}˚` : EMPTY_CELL,
			obj.lat !== undefined ? `${round3(obj.lat)}˚` : EMPTY_CELL,
			obj.ra !== undefined ? `${round3(obj.ra)}˚` : EMPTY_CELL,
			obj.decl !== undefined ? `${round3(obj.decl)}˚` : EMPTY_CELL,
			obj.altitudeTrue !== undefined ? `${round3(obj.altitudeTrue)}˚` : EMPTY_CELL,
			obj.altitudeAppa !== undefined ? `${round3(obj.altitudeAppa)}˚` : EMPTY_CELL,
			obj.azimuth !== undefined ? `${round3(obj.azimuth)}˚` : EMPTY_CELL,
		];
		if(coordCells.some((c)=>c !== EMPTY_CELL)){
			coordRows.push([name, ...coordCells]);
		}

		// ◆ 尊贵与主宰
		let dignityCell = EMPTY_CELL;
		if(obj.selfDignity){
			let dg = dignityText(obj.selfDignity);
			if(obj.hayyiz && obj.hayyiz !== 'None'){
				dg += `，${msg(obj.hayyiz)}`;
			}
			if(obj.isVOC){
				dg += '，空亡';
			}
			dignityCell = dg;
		}
		let governCell = EMPTY_CELL;
		if(obj.governSign){
			governCell = msg(obj.governSign);
			if(obj.governPlanets && obj.governPlanets.length){
				governCell += ` , ${asNameList(obj.governPlanets)}`;
			}
		}
		const dignityCells = [
			dignityCell,
			obj.score !== undefined ? `${obj.score}` : EMPTY_CELL,
			(obj.ruleHouses && obj.ruleHouses.length) ? asNameList(obj.ruleHouses) : EMPTY_CELL,
			obj.exaltHouse ? msg(obj.exaltHouse) : EMPTY_CELL,
			governCell,
			obj.moonPhase !== undefined ? msg(obj.moonPhase) : EMPTY_CELL,
			obj.sunPos !== undefined ? msg(obj.sunPos) : EMPTY_CELL,
		];
		if(dignityCells.some((c)=>c !== EMPTY_CELL)){
			dignityRows.push([name, ...dignityCells]);
		}

		// ◆ 映点与东西(occ 存在时 东出/西入 cell 同 v1 可为空串)
		const occ = orientOccident[id];
		const antisciaCells = [
			obj.antisciaPoint ? formatSignDegree(obj.antisciaPoint.sign, obj.antisciaPoint.signlon) : EMPTY_CELL,
			obj.cantisciaPoint ? formatSignDegree(obj.cantisciaPoint.sign, obj.cantisciaPoint.signlon) : EMPTY_CELL,
			occ ? asNameList((occ.oriental || []).map((x)=>x.id)) : EMPTY_CELL,
			occ ? asNameList((occ.occidental || []).map((x)=>x.id)) : EMPTY_CELL,
		];
		if(obj.antisciaPoint || obj.cantisciaPoint || occ){
			antisciaRows.push([name, ...antisciaCells]);
		}

		const stars = starsMap[id] || [];
		if(stars.length){
			starGroups.push({ name, stars });
		}
	});

	if(posRows.length){
		lines.push('◆ 位置与速度');
		lines.push(...gfmTableLines(['星曜', '落座', '落宫', '月宿', '平均速度', '当前速度'], posRows));
	}
	if(coordRows.length){
		lines.push('◆ 坐标');
		lines.push(...gfmTableLines(['星曜', '黄经', '黄纬', '赤经', '赤纬', '真地平纬度', '视地平纬度', '地坪经度'], coordRows));
	}
	if(dignityRows.length){
		lines.push('◆ 尊贵与主宰');
		lines.push(...gfmTableLines(['星曜', '禀赋', '分值', '入垣宫', '擢升宫', '宰制星座', '月限', '太阳关系'], dignityRows));
	}
	if(antisciaRows.length){
		lines.push('◆ 映点与东西');
		lines.push(...gfmTableLines(['星曜', '映点', '反映点', '东出星', '西入星'], antisciaRows));
	}
	if(starGroups.length){
		lines.push('◆ 汇合恒星');
		starGroups.forEach((group)=>{
			lines.push(group.name);
			lines.push(...formatStarsLines(group.stars));
		});
	}

	return lines;
}

// [v2 排版批量·表化] 希腊点 → 表(点位|落座|落宫) + ◆汇合恒星 kv 行组(同 buildPlanetSection 约定)。
export function buildLotsSection(chartObj){
	const lines = [];
	const objectMap = getObjectsMap(chartObj);
	const starsMap = getStarsMap(chartObj);

	const rows = [];
	const starGroups = [];
	AstroConst.LOTS.forEach((id)=>{
		const obj = objectMap[id];
		if(!obj){
			return;
		}
		const name = msgWithHouse(id, chartObj);
		rows.push([name, formatSignDegree(obj.sign, obj.signlon), obj.house ? msg(obj.house) : EMPTY_CELL]);
		const stars = starsMap[id] || [];
		if(stars.length){
			starGroups.push({ name, stars });
		}
	});

	lines.push(...gfmTableLines(['点位', '落座', '落宫'], rows));
	if(starGroups.length){
		lines.push('◆ 汇合恒星');
		starGroups.forEach((group)=>{
			lines.push(group.name);
			lines.push(...formatStarsLines(group.stars));
		});
	}

	return lines;
}

// 星座庙主(传统七政),按 0=白羊…11=双鱼 顺序。仅用于 12分度/主宰链段,使用 AstroConst 行星常量,
// 不引 divination/data/signs(避免小写 key 与 chart id 格式失配)。
const TRAD_SIGN_RULERS = [
	AstroConst.MARS, AstroConst.VENUS, AstroConst.MERCURY, AstroConst.MOON,
	AstroConst.SUN, AstroConst.MERCURY, AstroConst.VENUS, AstroConst.MARS,
	AstroConst.JUPITER, AstroConst.SATURN, AstroConst.SATURN, AstroConst.JUPITER,
];

function norm360Lon(x){
	let v = Number(x) % 360;
	if(v < 0){
		v += 360;
	}
	return v;
}

// 取星体绝对黄经:优先 obj.lon,缺则用 sign+signlon 还原(对序列化里没带 lon 的盘兜底)。
function objAbsLon(obj){
	if(obj && obj.lon !== undefined && obj.lon !== null && !Number.isNaN(Number(obj.lon))){
		return Number(obj.lon);
	}
	if(obj && obj.sign !== undefined && obj.signlon !== undefined && obj.signlon !== null){
		const idx = AstroConst.LIST_SIGNS.indexOf(obj.sign);
		if(idx >= 0){
			return idx * 30 + Number(obj.signlon);
		}
	}
	return null;
}

function dodecaLonOf(lon){
	const L = norm360Lon(lon);
	return norm360Lon(Math.floor(L / 30) * 30 + (L % 30) * 12);
}

function rulerIdOfLon(lon){
	return TRAD_SIGN_RULERS[Math.floor(norm360Lon(lon) / 30) % 12];
}

// 12 分度(Dodekatemoria):每星本命黄经 → floor(度/30)*30 + (度%30)*12 落入的分度座。
// [v2 排版批量·表化] 表(曜|本命|12分度),两位置 cell 值与 v1 行内片段逐字一致。
export function buildDodecaSection(chartObj){
	const objectMap = getObjectsMap(chartObj);
	const rows = [];
	AstroConst.LIST_OBJECTS.forEach((id)=>{
		const lon = objAbsLon(objectMap[id]);
		if(lon === null){
			return;
		}
		const natal = lonToSignDegree(lon);
		const dodeca = lonToSignDegree(dodecaLonOf(lon));
		if(!natal || !dodeca){
			return;
		}
		rows.push([msg(id), natal, dodeca]);
	});
	return gfmTableLines(['曜', '本命', '12分度'], rows);
}

// 主宰星链(dispositor chains):七政各落星座的庙主,顺链至「落自家星座」的终极主宰(或互容成环)。
export function buildDispositorSection(chartObj){
	const lines = [];
	const objectMap = getObjectsMap(chartObj);
	const TRAD = [AstroConst.SUN, AstroConst.MOON, AstroConst.MERCURY, AstroConst.VENUS, AstroConst.MARS, AstroConst.JUPITER, AstroConst.SATURN];
	TRAD.forEach((id)=>{
		if(objAbsLon(objectMap[id]) === null){
			return;
		}
		const chain = [id];
		let cur = id;
		let guard = 0;
		while(guard < 12){
			const lon = objAbsLon(objectMap[cur]);
			if(lon === null){
				break;
			}
			const ruler = rulerIdOfLon(lon);
			if(!ruler || ruler === cur){
				break;
			}
			chain.push(ruler);
			if(chain.indexOf(ruler) !== chain.length - 1){
				break;
			}
			cur = ruler;
			guard += 1;
		}
		lines.push(`${msg(id)}：${chain.map((k)=>msg(k)).join(' → ')}`);
	});
	// [Windows #79] 宫主/主宰口径 = 整宫制(自上升星座起算),与 [起盘信息] 行星后的 nR 标记同源(后端 perchart 同样自 Asc 座起数 12 宫取庙主)。
	// 此前此处挂的是「当前分宫制宫头星座」的宫神星表 —— 与同一份快照里的 nR 口径互相打架,AI 按四分仪宫头定主宰
	// (4/10 宫与整宫制不同)。分宫制表迁出成独立段 [分宫制宫神星表](行星力量/落宫口径)。派生单源 utils/wholeSignRulers。
	const wsRows = buildWholeSignRulerRows(chartObj);
	if(wsRows.length){
		lines.push(RULER_CALIBRE_LINE);
		lines.push(WHOLE_SIGN_RULERS_HEAD);
		lines.push(...gfmTableLines(WHOLE_SIGN_RULERS_HEADERS, wsRows.map(rulerRowCells)));
	}
	return lines;
}

// 宫主表行 → 表 cell(整宫/分宫两表同一编码):宫主对象整体缺 → '—';宫主对象在但缺落宫/落座 → 空串 cell
// (对应 v1「落  座」空位编码,astroV2FactEquivalence L1 逆变换看死)。
function rulerRowCells(r){
	if(!r.rulerFound){
		return [`${r.house}宫`, msg(r.sign), msg(r.ruler), EMPTY_CELL, EMPTY_CELL];
	}
	return [`${r.house}宫`, msg(r.sign), msg(r.ruler), r.rulerHouseId ? msg(r.rulerHouseId) : '', r.rulerSign ? msg(r.rulerSign) : ''];
}

// [分宫制宫神星表]:当前分宫制(Alcabitus/Regiomontanus…)宫头星座的宫主表(houseRows)——行星力量/角续果/实际落宫口径,
// 不是主宰依据。标题带当前分宫制名;上升整宫制盘(hsys 0)与 [主宰星链] 的整宫表逐行相同 → 折叠成一行说明。
// 福点整宫制(24)从福点起算 ≠ 上升整宫制,不折叠。chart.houses 空 → [] 不产段(buildSectionText 契约)。
export function buildHouseSystemRulerSection(chartObj, fields){
	const rows = buildHouseSystemRulerRows(chartObj);
	if(!rows.length){
		return [];
	}
	const hs = resolveHouseSystem(chartObj, fields);
	if(hs.isAscWholeSign && buildWholeSignRulerRows(chartObj).length){
		return [HOUSE_SYSTEM_RULERS_COLLAPSED];
	}
	const label = hs.label ? msg(hs.label) : '';
	return [
		`◆ 当前分宫制${label ? `(${label})` : ''}宫神星表(houseRows)`,
		...gfmTableLines(HOUSE_SYSTEM_RULERS_HEADERS, rows.map(rulerRowCells)),
	];
}

// 非破坏地补出 buildFacts 需要的 objectMap/houseMap(不改原 chartObj)。
export function chartObjWithFactsMaps(chartObj){
	if(!chartObj || !chartObj.chart){
		return chartObj;
	}
	let objectMap = chartObj.objectMap;
	if(!objectMap && Array.isArray(chartObj.chart.objects)){
		objectMap = {};
		chartObj.chart.objects.forEach((o)=>{ if(o && o.id){ objectMap[o.id] = o; } });
	}
	let houseMap = chartObj.houseMap;
	if(!houseMap && Array.isArray(chartObj.chart.houses)){
		houseMap = {};
		chartObj.chart.houses.forEach((h)=>{ if(h && h.id){ houseMap[h.id] = h; } });
	}
	return Object.assign({}, chartObj, { objectMap, houseMap });
}

