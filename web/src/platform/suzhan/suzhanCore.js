/* [generated-suzhan] 宿占纯逻辑函数体（原版 SuZhanMain.js 逐字提取）
 * 原版路径: components/suzhan/SuZhanMain.js
 * v3.11.3 原版 sha256: 90e39d52a4a1ff2151746fef9529f45bac9fc21b3867753ac8e506c73f9030e7
 * v3.15.0 宫宿表原版 sha256: 1d03d2e47bcb54db780db1c8c7f7ef967bcaf12a3569d41004b24473ddc529bd
 * 本文件为生成产物（scripts/generate-suzhan-original-source-oracle.cjs），请勿手改；
 * 函数体一字未改，仅前置 `export `；逐字复核见 web/tests/suzhan-vendored-sha256.test.ts。
 */
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import * as AstroText from '../../renderers/astroClassical/astroText.js';
import * as SZConst from './SZConst.js';
import * as Su28Helper from './Su28Helper.js';
import { SU28_MODE_LABEL } from './guolaoData.js';

const SIMPLE_TOKEN_MAP = {
	A: '日',
	B: '月',
	C: '水',
	D: '金',
	E: '火',
	F: '木',
	G: '土',
	H: '天王',
	I: '海王',
	J: '冥王',
	K: '北交',
	L: '南交',
	p: '福点',
	v: '暗月',
	w: '紫气',
	y: '凯龙',
	z: '月亮朔望点',
	Y: '月亮平均远地点',
	$: '月亮平均近地点',
	a: '白羊',
	b: '金牛',
	c: '双子',
	d: '巨蟹',
	e: '狮子',
	f: '处女',
	g: '天秤',
	h: '天蝎',
	i: '射手',
	j: '摩羯',
	k: '水瓶',
	l: '双鱼',
	0: '上升',
	1: '天顶',
	2: '天底',
	3: '下降',
	4: '谷神星',
	5: '智神星',
	6: '婚神星',
	7: '灶神星',
	8: '人龙星',
};

const signDegMin = splitDegree;

export function splitDegree(degree){
	let d = Number(degree);
	if(Number.isNaN(d)){
		return [0, 0];
	}
	if(d < 0){
		d += 360;
	}
	const deg = Math.floor(d % 30);
	const min = Math.floor(((d % 30) - deg) * 60);
	return [deg, min];
}

export function isEncodedToken(text){
	return /^[A-Za-z0-9${}]$/.test((text || '').trim());
}

export function msg(id){
	if(id === undefined || id === null){
		return '';
	}
	if(AstroText.AstroTxtMsg[id]){
		return AstroText.AstroTxtMsg[id];
	}
	if(AstroText.AstroMsg[id]){
		const val = AstroText.AstroMsg[id];
		if(!isEncodedToken(val)){
			return `${val}`;
		}
	}
	const one = `${id}`.trim();
	if(one.length === 1 && SIMPLE_TOKEN_MAP[one]){
		return SIMPLE_TOKEN_MAP[one];
	}
	return `${id}`;
}

export function chartTypeName(type){
	const map = {};
	map[SZConst.SZChart_NoExternChart] = '无外盘';
	map[SZConst.SZChart_SignChart] = '星座外盘';
	map[SZConst.SZChart_FengYeChart] = '分野外盘';
	map[SZConst.SZChart_BaGuaChart] = '八卦外盘';
	map[SZConst.SZChart_DunJiaChart] = '遁甲外盘';
	map[SZConst.SZChart_TaiYiChart] = '太乙外盘';
	map[SZConst.SZChart_FangWeiChart] = '方位外盘';
	map[SZConst.SZChart_NiXiangChart] = '逆向外盘';
	return map[type] || `${type}`;
}

export function chartShapeName(shape){
	return shape === SZConst.SZChart_Circle ? '圆形盘' : '方形盘';
}

export function houseStartModeName(mode){
	return mode === SZConst.SZHouseStart_ASC ? 'ASC起盘' : '八字公式起盘';
}

export function resolveHouseStartMode(fields){
	if(fields && fields.houseStartMode && fields.houseStartMode.value !== undefined && fields.houseStartMode.value !== null){
		return parseInt(fields.houseStartMode.value, 10) === SZConst.SZHouseStart_ASC
			? SZConst.SZHouseStart_ASC : SZConst.SZHouseStart_Bazi;
	}
	return SZConst.SZHouseStart_Bazi;
}

export function computeAscSignIndex(rootObj, chart, fields){
	const objects = chart && chart.objects ? chart.objects : [];
	const asc = objects.find((obj)=>obj.id === AstroConst.ASC);
	const sun = objects.find((obj)=>obj.id === AstroConst.SUN);
	if(!asc){
		return -1;
	}
	const ascIdx = Math.floor(Number(asc.ra) / 30);
	const mode = resolveHouseStartMode(fields);
	if(mode === SZConst.SZHouseStart_ASC){
		return ascIdx;
	}
	const bazi = (chart && chart.nongli && chart.nongli.bazi)
		|| (rootObj && rootObj.nongli && rootObj.nongli.bazi);
	if(!bazi || !sun){
		return ascIdx;
	}
	const timezi = bazi.time && bazi.time.branch ? bazi.time.branch.cell : null;
	const timesig = timezi ? SZConst.ZiSign[timezi] : null;
	const tmsigidx = timesig ? AstroConst.LIST_SIGNS.indexOf(timesig) : -1;
	if(tmsigidx < 0){
		return ascIdx;
	}
	const sunidx = Math.floor(Number(sun.ra) / 30);
	return (sunidx - tmsigidx - 5 + 24) % 12;
}

export function palaceLabel(signIdx, hnum){
	const sign = AstroConst.LIST_SIGNS[signIdx];
	const zi = SZConst.SignZi[sign] || '';
	const area = (SZConst.SZSigns[signIdx] && SZConst.SZSigns[signIdx].length >= 2)
		? `${SZConst.SZSigns[signIdx][0]}${SZConst.SZSigns[signIdx][1]}`
		: '';
	const signName = AstroText.AstroMsgCN[sign] || msg(sign);
	return `${zi}—${area}—${signName}座—第${hnum}宫`;
}

export function raSignIndex(obj){
	const ra = Number(obj && obj.ra);
	if(!Number.isFinite(ra)){ return -1; }
	return Math.floor((((ra % 360) + 360) % 360) / 30);
}

export function buildHouseObjectLines(chart){
	const lines = [];
	const houses = chart.houses || [];
	const objects = chart.objects || [];
	if(houses.length === 0){
		return lines;
	}
	lines.push('| 宫位 | 星体 | 度 | 座 | 分 | 宿 |');
	lines.push('| --- | --- | --- | --- | --- | --- |');
	houses.forEach((house)=>{
		const inHouse = objects.filter((obj)=>obj.house === house.id);
		if(inHouse.length === 0){
			lines.push(`| ${msg(house.id)} | 无 | — | — | — | — |`);
			return;
		}
		inHouse.forEach((obj, k)=>{
			const sd = splitDegree(obj.signlon);
			lines.push(`| ${k === 0 ? msg(house.id) : '—'} | ${msg(obj.id)} | ${sd[0]} | ${msg(obj.sign)} | ${sd[1]} | ${obj.su28 || '—'} |`);
		});
	});
	return lines;
}

export function buildSu28ObjectLines(chart, planetDisplay){
	const lines = [];
	const suHouses = chart && chart.fixedStarSu28 ? chart.fixedStarSu28 : [];
	const objects = chart && chart.objects ? chart.objects : [];
	const suMap = new Map();
	suHouses.forEach((su)=>{
		suMap.set(su.name, su);
	});

	let visibleSet = null;
	if(planetDisplay && planetDisplay.length){
		visibleSet = new Set(planetDisplay);
	}

	suHouses.forEach((su)=>{
		lines.push(`${su.name}`);
		let inSu = objects.filter((obj)=>{
			if(obj.su28 !== su.name){
				return false;
			}
			if(visibleSet){
				return visibleSet.has(obj.id);
			}
			return AstroConst.isTraditionPlanet(obj.id);
		});
		inSu = inSu.sort((a, b)=>{
			// 环形序须对称全序(同文件 buildHouseSuLines 同款):跨 0°RA 两向都判,
			// 旧版只判一侧 → 非对称比较器,Array.sort 行为未定义,宿内列序随实现漂移。
			if(a.ra > 300 && b.ra < 30){
				return -1;
			}
			if(b.ra > 300 && a.ra < 30){
				return 1;
			}
			return a.ra - b.ra;
		});
		if(inSu.length === 0){
			lines.push('星体：无');
			lines.push('');
			return;
		}
		inSu.forEach((obj)=>{
			let radeg = Number(obj.ra) - Number(su.ra);
			if(Number.isNaN(radeg)){
				radeg = Number(obj.signlon);
			}
			if(radeg < 0){
				radeg += 360;
			}
			const sd = splitDegree(radeg);
			lines.push(`星体：${msg(obj.id)} ${sd[0]}˚${obj.su28}${sd[1]}分`);
		});
		lines.push('');
	});

	return lines;
}

export function buildHouseSuLines(rootObj, chart, planetDisplay, fields){
	const lines = [];
	const houses = chart && chart.houses ? chart.houses : [];
	const objects = chart && chart.objects ? chart.objects : [];
	const ascSignIndex = computeAscSignIndex(rootObj, chart, fields);
	let visibleSet = null;
	if(planetDisplay && planetDisplay.length){
		visibleSet = new Set(planetDisplay);
	}

	if(!houses.length && !objects.length){
		return lines;
	}
	const start = ascSignIndex >= 0 ? ascSignIndex : 0;
	for(let k = 0; k < 12; k++){
		const signIdx = (start + k) % 12;
		lines.push(`宫位：${palaceLabel(signIdx, k + 1)}`);
		let inHouse = objects.filter((obj)=>{
			if(raSignIndex(obj) !== signIdx){
				return false;
			}
			if(visibleSet){
				return visibleSet.has(obj.id);
			}
			return AstroConst.isTraditionPlanet(obj.id);
		});
		inHouse = inHouse.sort((a, b)=>{
			// 环形序须对称全序:跨 0°RA 的宫,300°+ 侧在前、30°- 侧在后,两向都要判;
			// 旧版只判一侧(非对称比较器,Array.sort 行为未定义 → 宫内列序随实现漂移)。
			if(a.ra > 300 && b.ra < 30){ return -1; }
			if(b.ra > 300 && a.ra < 30){ return 1; }
			return a.ra - b.ra;
		});
		if(inHouse.length === 0){
			lines.push('二十八宿：无');
			lines.push('星曜：无');
			lines.push('');
			continue;
		}

		const suMap = new Map();
		inHouse.forEach((obj)=>{
			const su = obj.su28 || '未知宿';
			if(!suMap.has(su)){
				suMap.set(su, []);
			}
			suMap.get(su).push(obj);
		});

		const suKeys = Array.from(suMap.keys()).sort((a, b)=>{
			const ia = Su28Helper.Su28.indexOf(a);
			const ib = Su28Helper.Su28.indexOf(b);
			if(ia < 0 && ib < 0){
				return `${a}`.localeCompare(`${b}`);
			}
			if(ia < 0){
				return 1;
			}
			if(ib < 0){
				return -1;
			}
			return ia - ib;
		});

		suKeys.forEach((su)=>{
			const list = suMap.get(su) || [];
			lines.push(`二十八宿：${su}`);
			list.forEach((obj)=>{
				let radeg = Number(obj.ra);
				if(!Number.isNaN(radeg)){
					const suRef = (chart.fixedStarSu28 || []).find((it)=>it.name === su);
					if(suRef && suRef.ra !== undefined && suRef.ra !== null){
						radeg = Number(obj.ra) - Number(suRef.ra);
						if(radeg < 0){
							radeg += 360;
						}
					}else{
						radeg = Number(obj.signlon);
					}
				}else{
					radeg = Number(obj.signlon);
				}
				const sd = signDegMin(radeg);
				lines.push(`星曜：${msg(obj.id)} ${sd[0]}˚${su}${sd[1]}分`);
			});
		});
		lines.push('');
	}

	return lines;
}

export function foldHouseSuLinesToTable(suLines){
	const rows = [];
	let cur = null;
	(suLines || []).forEach((line)=>{
		const t = `${line || ''}`;
		if(t.indexOf('宫位：') === 0){
			cur = { house: t.slice('宫位：'.length), su: [], stars: [] };
			rows.push(cur);
			return;
		}
		if(!cur){
			return;
		}
		if(t.indexOf('二十八宿：') === 0){
			cur.su.push(t.slice('二十八宿：'.length));
			return;
		}
		if(t.indexOf('星曜：') === 0){
			cur.stars.push(t.slice('星曜：'.length));
		}
	});
	if(!rows.length){
		return [];
	}
	const out = ['| 宫位 | 二十八宿 | 星曜 |', '| --- | --- | --- |'];
	rows.forEach((r)=>{
		out.push(`| ${r.house} | ${r.su.join('、') || '无'} | ${r.stars.join('、') || '无'} |`);
	});
	return out;
}

export function buildSuzhanSnapshotText(chartObj, fields, planetDisplay){
	const lines = [];
	const chart = chartObj && chartObj.chart ? chartObj.chart : {};

	lines.push('[起盘信息]');
	if(fields && fields.date && fields.time){
		lines.push(`日期：${fields.date.value.format('YYYY-MM-DD')} ${fields.time.value.format('HH:mm:ss')}`);
	}
	if(fields && fields.zone){
		lines.push(`时区：${fields.zone.value}`);
	}
	if(fields && fields.lon && fields.lat){
		lines.push(`经纬度：${fields.lon.value} ${fields.lat.value}`);
	}
	if(fields && fields.szchart){
		lines.push(`外盘：${chartTypeName(fields.szchart.value)}`);
	}
	if(fields && fields.szshape){
		lines.push(`盘型：${chartShapeName(fields.szshape.value)}`);
	}
	if(fields && fields.doubingSu28){
		lines.push(`宿法：${SU28_MODE_LABEL[fields.doubingSu28.value] || (fields.doubingSu28.value === 1 ? '斗柄定房法' : '荀爽距星(19年测)')}`);   // [Q-203] 九档同源取名
	}
	if(fields && fields.houseStartMode){
		lines.push(`人事十二宫起盘：${houseStartModeName(fields.houseStartMode.value)}`);
	}

	lines.push('');
	lines.push('[宿盘宫位与二十八宿星曜]');
	lines.push(...foldHouseSuLinesToTable(buildHouseSuLines(chartObj, chart, planetDisplay, fields)));

	return lines.join('\n');
}

export function fieldValue(fields, key, fallback = null){
	if(!fields || !fields[key] || fields[key].value === undefined || fields[key].value === null){
		return fallback;
	}
	return fields[key].value;
}

export function buildSuZhanCaseOptions(fields){
	return {
		szchart: fieldValue(fields, 'szchart', SZConst.SZChart.chart),
		szshape: fieldValue(fields, 'szshape', SZConst.SZChart.shape),
		doubingSu28: fieldValue(fields, 'doubingSu28', 0),
		houseStartMode: fieldValue(fields, 'houseStartMode', SZConst.SZChart.houseStartMode),
	};
}
