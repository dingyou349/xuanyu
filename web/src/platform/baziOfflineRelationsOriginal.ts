// @ts-nocheck
// Source-exact port: Windows baziLunarLocal.js lines 124-197 and 555-620
// Separate implementation from golden oracle and native Rust.
const GAN_HE_RULES = [
	{ key: '甲己合土', cells: ['甲', '己'] },
	{ key: '乙庚合金', cells: ['乙', '庚'] },
	{ key: '丙辛合水', cells: ['丙', '辛'] },
	{ key: '丁壬合木', cells: ['丁', '壬'] },
	{ key: '戊癸合火', cells: ['戊', '癸'] },
];

const GAN_CONG_RULES = [
	{ key: '甲庚冲', cells: ['甲', '庚'] },
	{ key: '乙辛冲', cells: ['乙', '辛'] },
	{ key: '丙壬冲', cells: ['丙', '壬'] },
	{ key: '丁癸冲', cells: ['丁', '癸'] },
];

const ZHI_HE6_RULES = [
	{ key: '子丑合土', cells: ['子', '丑'] },
	{ key: '寅亥合木', cells: ['寅', '亥'] },
	{ key: '卯戌合火', cells: ['卯', '戌'] },
	{ key: '辰酉合金', cells: ['辰', '酉'] },
	{ key: '巳申合水', cells: ['巳', '申'] },
	{ key: '午未合土', cells: ['午', '未'] },
];

const ZHI_HE3_RULES = [
	{ key: '申子辰合水', cells: ['申', '子', '辰'] },
	{ key: '亥卯未合木', cells: ['亥', '卯', '未'] },
	{ key: '寅午戌合火', cells: ['寅', '午', '戌'] },
	{ key: '巳酉丑合金', cells: ['巳', '酉', '丑'] },
];

const ZHI_HUI_RULES = [
	{ key: '寅卯辰会木', cells: ['寅', '卯', '辰'] },
	{ key: '巳午未会火', cells: ['巳', '午', '未'] },
	{ key: '申酉戌会金', cells: ['申', '酉', '戌'] },
	{ key: '亥子丑会水', cells: ['亥', '子', '丑'] },
];

const ZHI_CONG_RULES = [
	{ key: '子午冲', cells: ['子', '午'] },
	{ key: '丑未冲', cells: ['丑', '未'] },
	{ key: '寅申冲', cells: ['寅', '申'] },
	{ key: '卯酉冲', cells: ['卯', '酉'] },
	{ key: '辰戌冲', cells: ['辰', '戌'] },
	{ key: '巳亥冲', cells: ['巳', '亥'] },
];

const ZHI_XING_RULES = [
	{ key: '寅巳申三刑', cells: ['寅', '巳', '申'] },
	{ key: '丑戌未三刑', cells: ['丑', '戌', '未'] },
	{ key: '子卯刑', cells: ['子', '卯'] },
	{ key: '辰辰自刑', cells: ['辰', '辰'] },
	{ key: '午午自刑', cells: ['午', '午'] },
	{ key: '酉酉自刑', cells: ['酉', '酉'] },
	{ key: '亥亥自刑', cells: ['亥', '亥'] },
];

const ZHI_CUAN_RULES = [
	{ key: '子未穿', cells: ['子', '未'] },
	{ key: '丑午穿', cells: ['丑', '午'] },
	{ key: '寅巳穿', cells: ['寅', '巳'] },
	{ key: '卯辰穿', cells: ['卯', '辰'] },
	{ key: '申亥穿', cells: ['申', '亥'] },
	{ key: '酉戌穿', cells: ['酉', '戌'] },
];

const ZHI_PO_RULES = [
	{ key: '子酉破', cells: ['子', '酉'] },
	{ key: '丑辰破', cells: ['丑', '辰'] },
	{ key: '寅亥破', cells: ['寅', '亥'] },
	{ key: '卯午破', cells: ['卯', '午'] },
	{ key: '巳申破', cells: ['巳', '申'] },
	{ key: '未戌破', cells: ['未', '戌'] },
];

function makeRelationItem(pillar, zhu){
	const source = pillar || {};
	return {
		cell: source.cell || '',
		zhu: zhu || source.zhu || '',
		polar: source.polar,
		element: source.element,
		relative: source.relative,
	};
}
function collectRelationSources(four, part){
	const keys = [
		['year', '年'],
		['month', '月'],
		['day', '日'],
		['time', '时'],
		['tai', '胎'],
		['ming', '命'],
		['shen', '身'],
	];
	return keys.map(([key, label])=>{
		const item = four && four[key] ? four[key] : {};
		const node = part === 'stem' ? item.stem : item.branch;
		return makeRelationItem(node, label);
	}).filter((item)=>item.cell);
}

function relationMapByRules(items, rules, minUniqueCount){
	const result = {};
	rules.forEach((rule)=>{
		const matched = [];
		const requiredCount = {};
		rule.cells.forEach((cell)=>{
			requiredCount[cell] = (requiredCount[cell] || 0) + 1;
		});
		Object.keys(requiredCount).forEach((cell)=>{
			const found = items.filter((item)=>item.cell === cell);
			if(found.length >= requiredCount[cell]){
				matched.push(...found);
			}
		});
		const need = minUniqueCount || rule.cells.length;
		const matchedUniqueCount = Array.from(new Set(matched.map((item)=>item.cell))).length;
		const selfRule = Object.keys(requiredCount).length === 1 && rule.cells.length > 1;
		if((selfRule && matched.length >= rule.cells.length) || (!selfRule && matchedUniqueCount >= need)){
			result[rule.key] = matched;
		}
	});
	return result;
}

export function buildStemBranchRelations(four){
	const stems = collectRelationSources(four, 'stem');
	const branches = collectRelationSources(four, 'branch');
	return {
		ganHe: relationMapByRules(stems, GAN_HE_RULES),
		ganCong: relationMapByRules(stems, GAN_CONG_RULES),
		ziHe6: relationMapByRules(branches, ZHI_HE6_RULES),
		ziHe3: relationMapByRules(branches, ZHI_HE3_RULES, 2),
		ziHui: relationMapByRules(branches, ZHI_HUI_RULES),
		ziXing: relationMapByRules(branches, ZHI_XING_RULES),
		ziCong: relationMapByRules(branches, ZHI_CONG_RULES),
		ziCuan: relationMapByRules(branches, ZHI_CUAN_RULES),
		ziPo: relationMapByRules(branches, ZHI_PO_RULES),
	};
}

// v3.12.0 source-exact cross-chart rules; reuse the single-chart rule tables above.
function pairRuleHits(a, b, groups){
	const out = [];
	if(!a || !b){ return out; }
	groups.forEach(([kind, rules])=>{
		rules.forEach((rule)=>{
			const cells = rule.cells;
			const hit = cells.length === 2
				? ((cells[0] === a && cells[1] === b) || (cells[0] === b && cells[1] === a))
				: (a !== b && cells.indexOf(a) >= 0 && cells.indexOf(b) >= 0);
			if(hit){ out.push({ kind, key: rule.key }); }
		});
	});
	return out;
}
export function pairStemRelations(a, b){
	return pairRuleHits(a, b, [['ganHe', GAN_HE_RULES], ['ganCong', GAN_CONG_RULES]]);
}
export function pairBranchRelations(a, b){
	return pairRuleHits(a, b, [['ziCong', ZHI_CONG_RULES], ['ziHe6', ZHI_HE6_RULES], ['ziHe3', ZHI_HE3_RULES], ['ziXing', ZHI_XING_RULES], ['ziCuan', ZHI_CUAN_RULES]]);
}
// 两组地支合起来才齐的三合局 / 三会局 / 三刑:三支齐全、任一方自己凑不齐(两人各出至少一支)。
// listA / listB = [{ cell, label }];返回 [{ kind, key, fromA, fromB }](fromA / fromB = 该方出的那几项)。
export function crossBranchFormations(listA, listB){
	const A = (Array.isArray(listA) ? listA : []).filter((x)=>x && x.cell);
	const B = (Array.isArray(listB) ? listB : []).filter((x)=>x && x.cell);
	const has = (list, c)=>list.some((x)=>x.cell === c);
	const out = [];
	[['ziHe3', ZHI_HE3_RULES], ['ziHui', ZHI_HUI_RULES], ['ziXing', ZHI_XING_RULES]].forEach(([kind, rules])=>{
		rules.forEach((rule)=>{
			const cells = rule.cells;
			if(cells.length !== 3){ return; }
			if(!cells.every((c)=>has(A, c) || has(B, c))){ return; }
			if(cells.every((c)=>has(A, c)) || cells.every((c)=>has(B, c))){ return; }
			out.push({ kind, key: rule.key, fromA: A.filter((x)=>cells.indexOf(x.cell) >= 0), fromB: B.filter((x)=>cells.indexOf(x.cell) >= 0) });
		});
	});
	return out;
}
