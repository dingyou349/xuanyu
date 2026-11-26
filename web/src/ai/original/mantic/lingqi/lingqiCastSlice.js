/**
 * 星阙原版灵棋经起卦核心的纯函数抽取段（供 AI 快照链使用；逐字节，0 处改写）。
 *
 * 原版来源（相对 astrostudyui/src）：components/lingqi/core/lingqiCast.js
 * 原版 sha256（raw 字节）：25F50600433EBD32B1295262E85CDB0BFC07C062F0B463CBB915BA481B1FAE6D
 * 抽取区间（1-based，闭区间）：
 *   :83-124  SHU_XING / SANCAI_ROLES / pairRelation / sanCaiOf（三才数性结构）
 *   :137-154 splitVerse（断诗按句切分）
 * 未抽取：:1-82 与 :125-136（sha256Hex/mulberry32/castLingqi/computeTimeSeed/resolveLingqiSeed/
 *   isWuDay —— 依赖 node-forge 与 crypto 的起卦随机源，本快照链不需要；起卦由 Rust 原生引擎完成）。
 * 归一化声明：仅抽取（未改一字）；文件头新增本注与 sha 登记。
 */
// ── :83-124 ──
// ── 三才数性结构(刘基后序明文,不推衍) ──
// 「四以一為少陽三為太陽二為少隂四為老隂」;0=十二棋皆覆之位,无爻。
export const SHU_XING = { 0: '覆', 1: '少陽', 2: '少隂', 3: '太陽', 4: '老隂' };
export const SANCAI_ROLES = [
	{ key: 'up', label: '上', role: '君', realm: '天' },
	{ key: 'mid', label: '中', role: '臣', realm: '人' },
	{ key: 'down', label: '下', role: '民', realm: '地' },
];

// 层际关系:仅标后序明文两对——「少陽與少隂為耦(得耦而悦)」「太陽與老隂為敵(得敵而争)」;
// 其余组合原文无明文,一律不标(不臆造)。
export function pairRelation(a, b) {
	const s = new Set([a, b]);
	if (s.size === 2 && s.has(1) && s.has(2)) { return { kind: 'ou', label: '耦', gloss: '得耦而悦' }; }
	if (s.size === 2 && s.has(3) && s.has(4)) { return { kind: 'di', label: '敵', gloss: '得敵而争' }; }
	return null;
}

// 结构总览:逐层数性 + 三组层际关系(上中/中下/上下)+ 阴阳多寡(陽=1,3;隂=2,4;覆不计)。
// 「陽多者道同而助,隂盛者志異而乖」(后序)——只在一侧严格居多时给原文语,均势不判。
export function sanCaiOf(counts) {
	const cs = Array.isArray(counts) ? counts : [0, 0, 0];
	const layers = cs.map((v, i) => ({
		...SANCAI_ROLES[i],
		value: v,
		xing: SHU_XING[v] || '',
	}));
	const rel = [
		{ between: '上中', ...(pairRelation(cs[0], cs[1]) || { kind: null, label: '', gloss: '' }) },
		{ between: '中下', ...(pairRelation(cs[1], cs[2]) || { kind: null, label: '', gloss: '' }) },
		{ between: '上下', ...(pairRelation(cs[0], cs[2]) || { kind: null, label: '', gloss: '' }) },
	];
	let yang = 0; let yin = 0;
	cs.forEach((v) => {
		if (v === 1 || v === 3) { yang += 1; }
		if (v === 2 || v === 4) { yin += 1; }
	});
	let tendency = '';
	if (yang > yin) { tendency = '陽多者道同而助'; }
	else if (yin > yang) { tendency = '隂盛者志異而乖'; }
	return { layers, relations: rel, yang, yin, tendency };
}

// ── :137-154 ──
// 诗句排版:按行界/全角空切段;某段恰为基准句长 2 倍时对半重切(源文本行界丢失所致的连排,
// 如「大降洪恩布九垓萬物一時沾聖化」14 字 = 7+7)。仅整倍且其余段等长时才切,不齐言者保持原样。
export function splitVerse(shi) {
	if (!shi) { return []; }
	const raw = `${shi}`.split(/[\n　]+/).map((s) => s.trim()).filter(Boolean);
	if (!raw.length) { return []; }
	const lens = raw.map((s) => s.length);
	const base = Math.min(...lens);
	if (base >= 4 && raw.every((s) => s.length === base || s.length === base * 2)) {
		const out = [];
		raw.forEach((s) => {
			if (s.length === base * 2) { out.push(s.slice(0, base), s.slice(base)); }
			else { out.push(s); }
		});
		return out;
	}
	return raw;
}