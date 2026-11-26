// @ts-nocheck
/**
 * 星阙原版 `components/astro/AstroExtraReturns.js` —— 逐字移植（区间抽取 + 登记的取数层替换）。
 *
 * 原版来源：astrostudyui/src/components/astro/AstroExtraReturns.js
 * 对照安装版 3.13：只汇总土星、木星和月交点，各取前五回。
 *
 * 逐字移植：astroAiSnapshot 三 helper 包装[12..14]、BODIES[20..24]、bodyMeta[25]、
 * **正文组装[39..73]**（三体返照逐体一行 + 逆行三过合并 + 尾部 helper）。
 * **取数层替换（登记）**：原版 [27..36] `fetchReturns()` 走 `await request(ServerRoot+'/astroextra/planetreturn')`；
 * 循环内 [45] `const r = await fetchReturns(chartObj, b.key, 5);` 是本键唯一取数点，改为
 * `const r = (results && results[b.key]) || null;` —— results 由原生端点预取（每体 5 回，含
 * `returns:[{which,date,time,passes,natalLon}]`）后按体名传入。除该行外文案/顺序/合并逻辑一字未改。
 *
 * 不使用旧版 port-minor-original.mjs 覆盖新版正文。
 */
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as astroAiSnapshot from './astroAiSnapshot';

const birthHeaderLines = (c) => (typeof astroAiSnapshot.buildPredictiveBirthHeaderLines === 'function' ? astroAiSnapshot.buildPredictiveBirthHeaderLines(c) : []);
const currentMomentLines = (c, x) => (typeof astroAiSnapshot.buildCurrentMomentLines === 'function' ? astroAiSnapshot.buildCurrentMomentLines(c, x) : []);
const methodNoteLines = (k) => (typeof astroAiSnapshot.buildMethodNoteLines === 'function' ? astroAiSnapshot.buildMethodNoteLines(k) : []);

const BODIES = [
	{ key: 'Saturn', cn: '土星返照', period: '≈29.5 年', glyph: AstroConst.SATURN },
	{ key: 'Jupiter', cn: '木星返照', period: '≈11.9 年', glyph: AstroConst.JUPITER },
	{ key: 'Node', cn: '月交返照', period: '≈18.6 年', glyph: AstroConst.NORTH_NODE },
];
function bodyMeta(k){ return BODIES.find((b) => b.key === k) || BODIES[0]; }
function returnPasses(x){ return Array.isArray(x && x.passes) ? x.passes : []; }
function nodeTypeText(chartObj){
	const p = (chartObj && chartObj.params) || {};
	return (p.westNodeType === 'true' || p.guolaoNodeType === 'true') ? '真交点' : '平交点';
}

// ── 取数层替换后的 builder（原版 [40..72]，已含原函数右括号；唯一取数行由 results 入参顶替）──
export function buildExtraReturnsSnapshotText(chartObj, results){
	if(!chartObj){ return ''; }
	const bodyLines = [];
	for(let i = 0; i < BODIES.length; i++){
		const b = BODIES[i];
		// bug 修:导出此前只取 4 回而 UI 取 5 回(组件 state.count=5)→ 对齐 5。
		const r = (results && results[b.key]) || null;
		const rows = (r && r.returns) || [];
		if(!rows.length){ continue; }
		// bug 修:导出此前缺各回 time 与本命黄经 natalLon(UI 逐行/页脚均有)→ 补进每行;
		// 既有「第N回 日期」字段顺序不变,新字段(时刻表+本命黄经,口径同 UI toFixed(1))追加在行尾。
		// [Q-366/T-345] 逆行三过:同一回列出全部过程(顺→逆→顺),单过仍是一个日期
		const datesTxt = rows.map((x) => {
			if(x.found === false){ return `第${x.which}回 范围内未找到`; }
			const ps = returnPasses(x).length > 1 ? returnPasses(x) : null;
			return ps ? `第${x.which}回 ${ps.map((pp) => `${pp.date}${pp.retrograde ? '(逆)' : ''}`).join('/')}` : `第${x.which}回 ${x.date}`;
		}).join('，');
		const timesTxt = rows.map((x) => `第${x.which}回 ${x.found === false ? '-' : (x.time || '-')}`).join('，');
		const natalLonTxt = (r && r.natalLon !== undefined && r.natalLon !== null) ? `；本命黄经 ${Number(r.natalLon).toFixed(1)}°` : '';
		const nodeTxt = b.key === 'Node' ? `（${nodeTypeText(chartObj)}）` : '';
		bodyLines.push(`${b.cn}${nodeTxt}（${b.period}）：${datesTxt}；时刻：${timesTxt}${natalLonTxt}`);
	}
	if(!bodyLines.length){ return ''; }
	const lines = [];
	// [YB] 头部盘主生辰([起盘信息];无数据 helper 自返 [],不产空段头)。
	lines.push(...birthHeaderLines(chartObj));
	lines.push('[多重回归]');
	lines.push(...bodyLines);
	// [YB] 尾部 [当前时点]+[方法说明](返照日期表即周期节点,按导出时刻自查,不另加定位行)。
	const tail = [...currentMomentLines(chartObj), ...methodNoteLines('extrareturns')];
	if(tail.length){
		lines.push('');
		lines.push(...tail);
	}
	return lines.join('\n');
}
