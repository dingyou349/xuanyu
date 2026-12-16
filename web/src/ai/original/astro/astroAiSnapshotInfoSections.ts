// @ts-nocheck
/** astroAiSnapshot 基础信息、宫头、星与虚点、信息段与相位段（拆自原版 utils/astroAiSnapshot.js）。 */
import { buildTimeBasisLine } from "./timeBasisLine";
import * as AstroConst from "../../../renderers/astroClassical/astroConst";
import { derivedWholeSignLabelOf, rulerOfSign, polarMcOf, POLAR_MC_NOTE } from "../../../renderers/astroClassical/wholeSignRulers";
import { getObjectsMapPure as getObjectsMap } from "../../../renderers/astroClassical/fortuneChartPrimitives";
import {
	PLANET_HOUSE_INFO_NOTE,
	EMPTY_CELL,
	gfmTableLines,
	msg,
	msgWithHouse,
	round3,
	formatSignDegree,
	formatRetrogradeText,
	lonToSignDegree,
	fieldValue,
	resolveOnlyRulerExaltReception,
	keepReceptionLine,
	keepMutualLine,
	asNameList,
	ruleshipText,
	aspectText,
	buildClassicalCalibreLine,
} from "./astroAiSnapshotHelpers";

export function buildBaseInfoLines(chartObj, fields, options){
	const lines = [];
	const chart = chartObj && chartObj.chart ? chartObj.chart : {};
	const params = chartObj && chartObj.params ? chartObj.params : {};
	const lon = fieldValue(fields, 'lon') || params.lon || '';
	const lat = fieldValue(fields, 'lat') || params.lat || '';
	const zone = params.zone !== undefined && params.zone !== null ? params.zone : fieldValue(fields, 'zone');

	if(lon || lat){
		lines.push(`经度：${lon}， 纬度：${lat}`);
	}
	if(params.birth){
		lines.push(params.birth + (chart.dayofweek ? ` ${chart.dayofweek}` : ''));
	}
	if(zone !== undefined && zone !== null){
		lines.push(`时区：${zone} ，${chart.isDiurnal ? '日生盘' : '夜生盘'}`);
	}
	if(chart.nongli && chart.nongli.birth){
		lines.push(`真太阳时：${chart.nongli.birth}`);
	}
	// 跨技法时间基准自声明:星盘按输入钟面时刻与时区换算世界时起盘(上一行真太阳时仅为八字口径参考)
	if(options && options.withTimeBasis){
		lines.push(buildTimeBasisLine({ timeAlg: 1, lateZiHourUseNextDay: fieldValue(fields, 'lateZiHourUseNextDay'), after23NewDay: fieldValue(fields, 'after23NewDay') }));
	}
	// 用户拍板·v2.2.1: AI 必须明确知道排盘按哪种规则计算,否则可能用错语义解读四柱。
	const after23 = fieldValue(fields, 'after23NewDay');
	const lateZi = fieldValue(fields, 'lateZiHourUseNextDay');
	if(after23 !== undefined || lateZi !== undefined){
		const a23 = after23 === 0 || after23 === '0' || after23 === false ? 0 : 1;
		const lzh = lateZi === 0 || lateZi === '0' || lateZi === false ? 0 : 1;
		const dayLabel = a23 === 1 ? '23点算第二天(日柱进位次日)' : '24点算第二天(日柱守今、24点才换日柱)';
		const hourLabel = lzh === 1 ? '晚子时按次日日柱计算(时干用次日日干起子时)' : '晚子时按当日柱计算(时干用今日日干起子时)';
		lines.push(`排盘规则：日柱开关【${dayLabel}】+ 时柱开关【${hourLabel}】。本盘四柱按此规则计算。`);
	}

	// [V6-W2] 🔴 取值源统一为「请求参数优先、后端 echo 兜底」(与 buildPredictiveBirthLines:1795 同序):
	// fields 数字值就是发出去的排盘入参 —— 标注与计算恒同源;此前 chart echo 优先,与同文件推运行
	// 双标准并存(echo 缺失/命名不一时标注口径漂)。
	const zodiacal = AstroConst.ZODIACAL[fieldValue(fields, 'zodiacal')] || chart.zodiacal;
	// [Q-148/T-55] 派生盘(调波/龙盘/十三分/十二分)宫位被强制为「变换后上升整宫」:
	// fields/echo 里的分宫制不是这张盘实际用的,标注必须说真话(数值不动)。
	const hsys = derivedWholeSignLabelOf(chart) || AstroConst.HouseSys[fieldValue(fields, 'hsys')] || chart.hsys;
	if(zodiacal || hsys){
		const ayanKey = fieldValue(fields, 'siderealAyanamsa', '') || (chart && chart.siderealAyanamsa) || '';
		const zodiacalTxt = zodiacal ? AstroConst.zodiacalDisplayText(zodiacal, ayanKey) : msg(zodiacal);
		lines.push(`${zodiacalTxt}，${msg(hsys)}`);
	}
	if(polarMcOf(chart)){
		lines.push(POLAR_MC_NOTE);
	}
	// [0f] 古典口径自陈:AI 此前拿到的是按口径**算好的数**,但快照从不声明用的哪套界表/三分/空亡/
	// 焦伤阈——模型无法自陈口径,也无从解释「为何界主与常见表不同」。仅列非默认键:默认态零增行,
	// 旧快照 parity 逐字节不破。
	const calibre = buildClassicalCalibreLine(fields);
	if(calibre){
		lines.push(calibre);
	}
	lines.push(PLANET_HOUSE_INFO_NOTE);

	if(chart.dayerStar){
		lines.push(`日主星：${msg(chart.dayerStar)}`);
	}
	if(chart.timerStar){
		lines.push(`时主星：${msg(chart.timerStar)}`);
	}
	// FIX-16 命主星 1R(派生 ASC→落座→该星主→该星落宫;庙主查表走 wholeSignRulers.rulerOfSign 单源,与 AstroInfo 格局速览同函数)。
	// 排盘信息层显式标识,AI 不必再去主宰星链推导。
	const objectMapForRuler = getObjectsMap(chartObj);
	const asc = objectMapForRuler.Asc;
	if(asc && asc.sign){
		const rulerId = rulerOfSign(asc.sign);
		const rulerObj = rulerId ? objectMapForRuler[rulerId] : null;
		if(rulerObj){
			const housePart = rulerObj.house ? `落${msg(rulerObj.house)}` : '';
			const signPart = rulerObj.sign ? `（${msg(rulerObj.sign)}）` : '';
			lines.push(`命主星：${msg(rulerId)} ${housePart}${signPart}`);
		}
	}
	return lines;
}

// ══════════════════════════════════════════════════════════════════════════════
// [v2 排版批量·表化] 七函数(宫头/星与虚点/相位/行星/希腊点/12分度/主宰星链·宫神星)逐条行改 GFM 表。
// 铁律:值表达式逐字复用(零信息丢失),仅排版骨架换 表头+分隔行+数据行;段头 [X] 零变更;
// 空值 cell 用 '—'(em dash,不进 fact token 正则),值本身为空串('')时保留空 cell 以区分「行存在但值空」;
// 绝不输出 undefined/NaN/null 字面量;列固定不因盘裁列;某实体全属性缺 → 不出该行。
// 等价证明:astroV2FactEquivalence.test.js(L1 逆变换/fact-tuple-set/逐实体属性字典)对照改前基线 fixture。
// ══════════════════════════════════════════════════════════════════════════════

export function buildHouseCuspLines(chartObj){
	const chart = chartObj && chartObj.chart ? chartObj.chart : {};
	const houses = chart.houses || [];
	const rows = [];
	for(let i=0; i<houses.length; i++){
		const h = houses[i];
		if(!h || h.lon === undefined || h.lon === null){
			continue;
		}
		rows.push([msg(h.id), lonToSignDegree(h.lon)]);
	}
	return gfmTableLines(['宫位', '宫头'], rows);
}

export function buildStarAndLotPositionLines(chartObj){
	const objectMap = getObjectsMap(chartObj);
	const rows = [];
	const pushOne = (id)=>{
		const obj = objectMap[id];
		if(!obj || obj.sign === undefined || obj.signlon === undefined){
			return;
		}
		// 逆行列=原 retro 后缀字面量('；逆行')或 '—'。
		rows.push([msgWithHouse(id, chartObj), formatSignDegree(obj.sign, obj.signlon), formatRetrogradeText(obj) || EMPTY_CELL]);
	};

	AstroConst.LIST_OBJECTS.forEach((id)=>pushOne(id));
	AstroConst.LOTS.forEach((id)=>pushOne(id));

	return gfmTableLines(['点位', '位置', '逆行'], rows);
}

export function buildInfoSection(chartObj, fields, options = {}){
	const lines = [];
	const chart = chartObj && chartObj.chart ? chartObj.chart : {};
	const chartData = chartObj || {};
	const planetMap = getObjectsMap(chartObj);
	const onlyRulerExaltReception = resolveOnlyRulerExaltReception(options);

	lines.push(...buildBaseInfoLines(chartObj, fields));

	const anti = chart.antiscias || {};
	const antiLines = [];
	(anti.antiscia || []).forEach((item)=>{
		antiLines.push(`${msg(item[0])} 与 ${msg(item[1])} 成映点 误差${round3(item[2])}`);
	});
	(anti.cantiscia || []).forEach((item)=>{
		antiLines.push(`${msg(item[0])} 与 ${msg(item[1])} 成反映点 误差${round3(item[2])}`);
	});
	if(antiLines.length){
		lines.push('映点/反映点');
		lines.push(...antiLines);
	}

	const receptions = chartData.receptions || {};
	const normalReceptions = (receptions.normal || []).filter((item)=>keepReceptionLine(item, false, onlyRulerExaltReception));
	const abnormalReceptions = (receptions.abnormal || []).filter((item)=>keepReceptionLine(item, true, onlyRulerExaltReception));
	if(normalReceptions.length || abnormalReceptions.length){
		// FIX-15 「拒绝」标识(supplier 在 beneficiary 所在座为 exile/fall = 该 supplier 实际是 beneficiary 的「凶接纳」=拒绝);
		// 与 AstroInfo.genReceptionsDom 一致;abnormal 接纳尤须标识(承接星自身落陷)。
		const isReject = (item)=>{
			const dig = item && item.supplierRulerShip;
			if(!dig) return false;
			const arr = Array.isArray(dig) ? dig : [dig];
			return arr.some((d)=> d === 'exile' || d === 'fall');   // 全栈代码库只产 exile/fall(detriment 不存在,删死分支)
		};
		lines.push('接纳');
		lines.push('正接纳：');
		normalReceptions.forEach((item)=>{
			const rejMark = isReject(item) ? '（拒绝）' : '';
			lines.push(`${msgWithHouse(item.beneficiary, chartObj)} 被 ${msgWithHouse(item.supplier, chartObj)} 接纳 (${ruleshipText(item.supplierRulerShip)})${rejMark}`);
		});
		lines.push('邪接纳：');
		abnormalReceptions.forEach((item)=>{
			const rejMark = isReject(item) ? '（拒绝）' : '';
			lines.push(`${msgWithHouse(item.beneficiary, chartObj)} (${ruleshipText(item.beneficiaryDignity)}) 被 ${msgWithHouse(item.supplier, chartObj)} 接纳 (${ruleshipText(item.supplierRulerShip)})${rejMark}`);
		});
	}

	const mutuals = chartData.mutuals || {};
	const normalMutuals = (mutuals.normal || []).filter((item)=>keepMutualLine(item, onlyRulerExaltReception));
	const abnormalMutuals = (mutuals.abnormal || []).filter((item)=>keepMutualLine(item, onlyRulerExaltReception));
	if(normalMutuals.length || abnormalMutuals.length){
		lines.push('互容');
		lines.push('正互容：');
		normalMutuals.forEach((item)=>{
			lines.push(`${msgWithHouse(item.planetA.id, chartObj)} (${ruleshipText(item.planetA.rulerShip)}) 与 ${msgWithHouse(item.planetB.id, chartObj)} (${ruleshipText(item.planetB.rulerShip)}) 互容`);
		});
		lines.push('邪互容：');
		abnormalMutuals.forEach((item)=>{
			lines.push(`${msgWithHouse(item.planetA.id, chartObj)} (${ruleshipText(item.planetA.rulerShip)}) 与 ${msgWithHouse(item.planetB.id, chartObj)} (${ruleshipText(item.planetB.rulerShip)}) 互容`);
		});
	}

	const surround = chartData.surround || {};
	const attacks = surround.attacks || {};
	const attackLines = [];
	Object.keys(attacks).forEach((key)=>{
		const planet = attacks[key];
		const candidates = [];
		if(planet.MinDelta && planet.MinDelta.length === 2){
			candidates.push(planet.MinDelta);
		}
		if(planet.MarsSaturn && planet.MarsSaturn.length === 2){
			candidates.push(planet.MarsSaturn);
		}
		if(planet.SunMoon && planet.SunMoon.length === 2){
			candidates.push(planet.SunMoon);
		}
		if(planet.VenusJupiter && planet.VenusJupiter.length === 2){
			candidates.push(planet.VenusJupiter);
		}
		candidates.forEach((pair)=>{
			attackLines.push(
				`${msgWithHouse(key, chartObj)} 被 ${msgWithHouse(pair[0].id, chartObj)} (通过${aspectText(pair[0].aspect)}相位) 与 ${msgWithHouse(pair[1].id, chartObj)} (通过${aspectText(pair[1].aspect)}相位) 围攻`
			);
		});
	});
	if(attackLines.length){
		lines.push('光线围攻');
		lines.push(...attackLines);
	}

	const houses = surround.houses || {};
	const houseLines = [];
	Object.keys(houses).forEach((key)=>{
		const pair = houses[key];
		if(pair && pair.length === 2){
			houseLines.push(`${msgWithHouse(pair[0].id, chartObj)} 与 ${msgWithHouse(pair[1].id, chartObj)} 夹 ${msg(key)}`);
		}
	});
	if(houseLines.length){
		lines.push('夹宫');
		lines.push(...houseLines);
	}

	const planets = surround.planets || {};
	const planetLines = [];
	Object.keys(planets).forEach((key)=>{
		const pair = planets[key];
		if(key === 'BySunMoon' && pair && pair.id){
			planetLines.push(`${msgWithHouse(AstroConst.MOON, chartObj)} 与 ${msgWithHouse(AstroConst.SUN, chartObj)} 夹 ${msgWithHouse(pair.id, chartObj)}`);
			return;
		}
		if(pair && pair.SunMoon && pair.SunMoon.length === 2){
			planetLines.push(`${msgWithHouse(pair.SunMoon[0].id, chartObj)} 与 ${msgWithHouse(pair.SunMoon[1].id, chartObj)} 夹 ${msgWithHouse(key, chartObj)}`);
			return;
		}
		if(pair && pair.length === 2){
			planetLines.push(`${msgWithHouse(pair[0].id, chartObj)} 与 ${msgWithHouse(pair[1].id, chartObj)} 夹 ${msgWithHouse(key, chartObj)}`);
		}
	});
	if(planetLines.length){
		lines.push('夹星');
		lines.push(...planetLines);
	}

	const declParallel = chartData.declParallel || {};
	const parallelLines = [];
	(declParallel.parallel || []).forEach((ids, idx)=>{
		parallelLines.push(`平行星体${idx + 1}：${asNameList(ids)}`);
	});
	Object.keys(declParallel.contraParallel || {}).forEach((id)=>{
		const ids = declParallel.contraParallel[id] || [];
		if(ids.length){
			parallelLines.push(`相对 ${msg(id)} 星体：${asNameList(ids)}`);
		}
	});
	if(parallelLines.length){
		lines.push('纬照');
		lines.push(...parallelLines);
	}

	Object.keys(planetMap).forEach((id)=>{
		planetMap[id].__name = msg(id);
	});
	return lines;
}

// [v2 排版批量·表化] 三 ◆ 子块各成一表;事实五元组(主体,相位,对象,相态,误差)/(主体,相位,对象)零变化,
// 相态=入相/离相/正合(Exact 单列「正合」[Q-254/T-227];此前与 Separative 同折为「离相」),None 相态列 '—'。子块头照 v1 无数据也保留。
export function buildAspectSection(chartObj){
	const lines = [];
	const aspects = chartObj && chartObj.aspects ? chartObj.aspects : {};
	const normal = aspects.normalAsp || {};
	const immediate = aspects.immediateAsp || {};
	const signAsp = aspects.signAsp || {};

	const normalRows = [];
	AstroConst.LIST_POINTS.forEach((id)=>{
		const one = normal[id];
		if(!one){
			return;
		}
		const subject = msgWithHouse(id, chartObj);
		(one.Applicative || []).forEach((asp)=>{
			normalRows.push([subject, aspectText(asp.asp), msgWithHouse(asp.id, chartObj), '入相', round3(asp.orb)]);
		});
		// [Q-254/T-227] 正合(|orbDir|<0.3,不分入离)相态列写「正合」,不再折为「离相」(与右栏相位表同改)。
		(one.Exact || []).forEach((asp)=>{
			normalRows.push([subject, aspectText(asp.asp), msgWithHouse(asp.id, chartObj), '正合', round3(asp.orb)]);
		});
		(one.Separative || []).forEach((asp)=>{
			normalRows.push([subject, aspectText(asp.asp), msgWithHouse(asp.id, chartObj), '离相', round3(asp.orb)]);
		});
		(one.None || []).forEach((asp)=>{
			normalRows.push([subject, aspectText(asp.asp), msgWithHouse(asp.id, chartObj), EMPTY_CELL, round3(asp.orb)]);
		});
	});
	lines.push('◆ 标准相位');
	lines.push(...gfmTableLines(['主体', '相位', '对象', '相态', '误差'], normalRows));

	const immediateRows = [];
	AstroConst.LIST_OBJECTS.forEach((id)=>{
		const one = immediate[id];
		if(!one || one.length < 2){
			return;
		}
		const subject = msgWithHouse(id, chartObj);
		immediateRows.push([subject, aspectText(one[0].asp), msgWithHouse(one[0].id, chartObj), '离相', round3(one[0].orb)]);
		immediateRows.push([subject, aspectText(one[1].asp), msgWithHouse(one[1].id, chartObj), '入相', round3(one[1].orb)]);
	});
	lines.push('◆ 立即相位');
	lines.push(...gfmTableLines(['主体', '相位', '对象', '相态', '误差'], immediateRows));

	const signRows = [];
	AstroConst.LIST_OBJECTS.forEach((id)=>{
		const one = signAsp[id];
		if(!one || !one.length){
			return;
		}
		const subject = msgWithHouse(id, chartObj);
		one.forEach((asp)=>{
			signRows.push([subject, aspectText(asp.asp), msgWithHouse(asp.id, chartObj)]);
		});
	});
	lines.push('◆ 星座相位');
	lines.push(...gfmTableLines(['主体', '相位', '对象'], signRows));

	// [WP-5b] 相位参与对象扩展(段内增行不加段头;默认全关=响应无 extraAspects 字段=零增行)。
	const extra = chartObj && chartObj.extraAspects;
	if(extra && typeof extra === 'object'){
		const GROUP_CN = { cusps: '宫头相位(≤3°)', lots: '点位相位(点为受体·≤3°)', midpoints: '中点接触(日月四轴·硬相≤1.5°)' };
		['cusps', 'lots', 'midpoints'].forEach((g) => {
			const rows = Array.isArray(extra[g]) ? extra[g] : [];
			if(!rows.length){ return; }
			lines.push(`◆ ${GROUP_CN[g]}`);
			lines.push(...gfmTableLines(['行星', '相位', '对象', '误差'],
				rows.map((r) => [msg(r.planet), aspectText(r.asp), `${msg(r.target) || r.target}`, `${r.orb}˚`])));
		});
	}

	return lines;
}
