/* [vendored-dice] generated 产物 · 骰子占纯逻辑（原版 DiceMain.js 逐字提取 + 移动端可测试性注入）
 * 原版路径: components/dice/DiceMain.js
 * 原版 sha256: ceda7b7a2035d34748f374161bb2fcaaf9f2c3a9731282bed7403dc9765f59b3
 * 另有 utils/helper.js 的 randomNum 逐字提取（原版 sha256: 6858007fd2e1c0af9c1b8a2b6fbe5b25799651fc5ba67280b1cc201086b5b99b）。
 * 本文件为生成产物（scripts/generate-horary-dice-oracle.cjs），请勿手改；
 * 星体行 / 相位段 / 快照全文 / 抽签段 / 星池常量一字未改，仅前置 `export ` 与包裹容器；
 * mobileShims = [randomNumWithSource, rollDice]（可测试性注入，不改算法）；
 * 逐字复核见 web/tests/dice-original-source-parity.test.ts。
 */
// ── vendored-body-begin ──
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import * as AstroText from '../../renderers/astroClassical/astroText.js';

export const ALL_PLANETS = [
	AstroConst.SUN, AstroConst.MOON, AstroConst.MERCURY, AstroConst.VENUS, 
	AstroConst.MARS, AstroConst.JUPITER, AstroConst.SATURN, 
	AstroConst.URANUS, AstroConst.NEPTUNE, AstroConst.PLUTO,
	AstroConst.NORTH_NODE, AstroConst.SOUTH_NODE, AstroConst.DARKMOON, AstroConst.PURPLE_CLOUDS
];

export const TRAD_PLANETS = [
	AstroConst.SUN, AstroConst.MOON, AstroConst.MERCURY, AstroConst.VENUS, 
	AstroConst.MARS, AstroConst.JUPITER, AstroConst.SATURN, 
	AstroConst.NORTH_NODE, AstroConst.SOUTH_NODE, AstroConst.DARKMOON, AstroConst.PURPLE_CLOUDS
];



export function msg(id){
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

export function buildChartObjectLines(chartObj){
	const lines = [];
	const chart = chartObj && chartObj.chart ? chartObj.chart : null;
	if(!chart){
		return lines;
	}
	const houses = chart.houses || [];
	const objects = chart.objects || [];
	if(houses.length === 0){
		return lines;
	}
	// [Q-455/T-418] 逆行列:盘面星体带 ℞ 标(lonspeed<0)而快照此前不带 → AI 不知逆行;无速度字段的星(角点/虚点)为 —。
	lines.push('| 宫位 | 星体 | 度 | 座 | 分 | 逆行 |');
	lines.push('| --- | --- | --- | --- | --- | --- |');
	houses.forEach((house)=>{
		const inHouse = objects.filter((obj)=>obj.house === house.id);
		if(inHouse.length === 0){
			lines.push(`| ${msg(house.id)} | 无 | — | — | — | — |`);
			return;
		}
		inHouse.forEach((obj, k)=>{
			const sd = splitDegree(obj.signlon);
			const retro = Number.isFinite(Number(obj.lonspeed)) && Number(obj.lonspeed) < 0 ? '逆' : '—';
			lines.push(`| ${k === 0 ? msg(house.id) : '—'} | ${msg(obj.id)} | ${sd[0]} | ${msg(obj.sign)} | ${sd[1]} | ${retro} |`);
		});
	});
	return lines;
}

export function buildChartAspectLines(chartObj){
	const chart = chartObj && chartObj.chart ? chartObj.chart : null;
	const normal = chart && chart.aspects && chart.aspects.normalAsp ? chart.aspects.normalAsp : null;
	if(!normal){
		return [];
	}
	const round3 = (v)=>(v === undefined || v === null || Number.isNaN(Number(v)) ? '' : `${Math.round(Number(v) * 1000) / 1000}`);
	const rows = [];
	const ids = (chart.objects || []).map((o)=>o.id).filter((id)=>normal[id]);
	Object.keys(normal).forEach((id)=>{ if(ids.indexOf(id) < 0){ ids.push(id); } });
	ids.forEach((id)=>{
		const one = normal[id];
		if(!one){ return; }
		const subject = msg(id);
		(one.Applicative || []).forEach((asp)=>rows.push(`| ${subject} | ${asp.asp}˚ | ${msg(asp.id)} | 入相 | ${round3(asp.orb)} |`));
		(one.Exact || []).forEach((asp)=>rows.push(`| ${subject} | ${asp.asp}˚ | ${msg(asp.id)} | 离相 | ${round3(asp.orb)} |`));
		(one.Separative || []).forEach((asp)=>rows.push(`| ${subject} | ${asp.asp}˚ | ${msg(asp.id)} | 离相 | ${round3(asp.orb)} |`));
		(one.None || []).forEach((asp)=>rows.push(`| ${subject} | ${asp.asp}˚ | ${msg(asp.id)} | — | ${round3(asp.orb)} |`));
	});
	if(!rows.length){
		return [];
	}
	return ['| 主体 | 相位 | 对象 | 相态 | 误差 |', '| --- | --- | --- | --- | --- |', ...rows];
}

export function buildDiceSnapshotText(params, result, text){
	const lines = [];
	const diceChart = result && result.diceChart ? result.diceChart : null;
	const skyChart = result && result.chart ? result.chart : null;

	lines.push('[起盘信息]');
	lines.push(`日期：${params.date} ${params.time}`);
	lines.push(`时区：${params.zone}`);
	lines.push(`经纬度：${params.lon} ${params.lat}`);
	// [Q-145/T-52] 说清作用域:tradition 只决定**掷出的那颗星**从哪个池里抽;后端 PerChart 不读该键,
	//   背景盘面恒按完整星集绘制 —— 此前一句「传统模式:无三王星」让人以为整盘都不含三王星。
	lines.push(`掷星星池：${params.tradition ? '传统七政 + 交点 / 虚点(不含三王星)' : '含三王星的完整星集'}(背景盘面仍按完整星集绘制)`);
	lines.push(`问题：${text || '未填写'}`);

	lines.push('');
	lines.push('[骰子结果]');
	lines.push(`行星：${msg(result ? result.planet : null)}`);
	lines.push(`星座：${msg(result ? result.sign : null)}`);
	lines.push(`宫位：${msg('House' + ((result && result.house !== undefined && result.house !== null) ? (result.house + 1) : ''))}`);

	lines.push('');
	lines.push('[骰子盘宫位与星体]');
	lines.push(...buildChartObjectLines(diceChart));

	lines.push('');
	lines.push('[天象盘宫位与星体]');
	lines.push(...buildChartObjectLines(skyChart));

	// [Q-455/T-418] 两盘相位段(有相位数据才产段;缺数据时既有输出逐字不变)。
	const diceAsp = buildChartAspectLines(diceChart);
	if(diceAsp.length){
		lines.push('');
		lines.push('[骰子盘相位]');
		lines.push(...diceAsp);
	}
	const skyAsp = buildChartAspectLines(skyChart);
	if(skyAsp.length){
		lines.push('');
		lines.push('[天象盘相位]');
		lines.push(...skyAsp);
	}

	return lines.join('\n');
}



export function randomNum(exp){
	let expn = exp > 0 ? exp : 4;
	let p = Math.pow(10, expn);
	let num = Math.floor(Math.random()*p);
	return num;
}

// ── 投掷：原版 DiceMain.genParams 抽签段（行 274-282）逐字提取 ──
// 抽签段原在 genParams（class 方法）内，故此处以对象字面量方法承载，缩进与调用口径
// （this.state.tradition / randomNum(3)）与原版同；返回值三键取原版 params 字面量里的同式表达式。
export const DiceRollCore = {
	genParamsRoll(randomNum){
// [block-start genparams-roll]
		let ran = randomNum(3);
		let ranPlanet = ran % ALL_PLANETS.length;
		let planet = ALL_PLANETS[ranPlanet];
		if(this.state.tradition){
			ranPlanet = ran % TRAD_PLANETS.length;
			planet = TRAD_PLANETS[ranPlanet];
		}
		let ranSign = randomNum(3) % 12;
		let ranHouse = randomNum(3) % 12;
// [block-end genparams-roll]
		return { planet, sign: AstroConst.LIST_SIGNS[ranSign], house: ranHouse };
	},
};

// ── 移动端可测试性注入（非原版逐字）──
// 原版 randomNum 直取 Math.random()（不可复现）。此处以同式换入外部随机源：
// `Math.floor(random()*10^exp)` 与原版 `Math.floor(Math.random()*10^exp)` 逐点等价（见 parity 测试）。
export function randomNumWithSource(exp, random){
	let expn = exp > 0 ? exp : 4;
	let p = Math.pow(10, expn);
	let num = Math.floor((typeof random === 'function' ? random() : Math.random()) * p);
	return num;
}

// 移动端投掷入口：state = { tradition }（原版 genParams 只从此处读 state）；random 缺省 = 原版 randomNum。
export function rollDice(state, random){
	const source = typeof random === 'function' ? random : null;
	const rng = (exp) => (source ? randomNumWithSource(exp, source) : randomNum(exp));
	return DiceRollCore.genParamsRoll.call({ state: state || {} }, rng);
}
