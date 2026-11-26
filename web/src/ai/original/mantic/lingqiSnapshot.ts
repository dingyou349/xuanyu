/**
 * 卜术族 AI 快照构建器 · 逐字提取自星阙原版（任务 task-17）
 *
 * 来源（相对 astrostudyui/src）：components/lingqi/lingqiSnapshot.js
 * 源文件 sha256：266362b3227c8fc0dfe5f06339716342dee174a1727ac8f800ba69a17a2b4790
 * 提取符号：LINGQI_CATEGORY_OPTIONS, lingqiCategoryLabel, LINGQI_ZHU_META, DEFAULT_LINGQI_ZHU_VISIBLE, lingqiCountsText, lingqiGuaTitle, buildLingqiSnapshotText, buildLingqiSnapshotForCase
 * 生成命令：node scripts/ai-oracle/extract-mantic-snapshots.mjs lingqi
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。
/*
 * 依赖补齐登记（2026-10-19 QA P1-1 接线）：原版跨模块依赖已按「逐字随包 + sha256 头」落盘于本目录 lingqi/ ——
 *   - findLingqiGua / lingqiOrdinalCn ← ./lingqi/lingqiJing.js
 *     （原版 components/lingqi/data/lingqiJing.js，sha256 738D8255…5E43，整文件逐字）
 *   - lingqiToSimp ← ./lingqi/lingqiT2S.js
 *     （原版 components/lingqi/data/lingqiT2S.js，sha256 434084BC…8817，整文件逐字）
 *   - sanCaiOf / splitVerse ← ./lingqi/lingqiCastSlice.js
 *     （原版 components/lingqi/core/lingqiCast.js 的 :83-124 与 :137-154 逐字节抽取；
 *      起卦随机源段依赖 node-forge，本快照链不需要故未抽取；原文件 sha256 25F50600…AE6D）
 * 本文件函数体/常量/注释仍逐字节未动，仅新增下面三条 import。
 */
import { findLingqiGua, lingqiOrdinalCn } from "./lingqi/lingqiJing.js";
import { lingqiToSimp } from "./lingqi/lingqiT2S.js";
import { sanCaiOf, splitVerse } from "./lingqi/lingqiCastSlice.js";

export const LINGQI_CATEGORY_OPTIONS = [
	{ value: 'general', label: '通用' },
	{ value: 'career', label: '仕途' },
	{ value: 'wealth', label: '求财' },
	{ value: 'marriage', label: '婚姻' },
	{ value: 'health', label: '疾病' },
	{ value: 'travel', label: '行人' },
	{ value: 'lawsuit', label: '官讼' },
	{ value: 'home', label: '家宅' },
];

export function lingqiCategoryLabel(value) {
	const hit = LINGQI_CATEGORY_OPTIONS.find((o) => o.value === value);
	return hit ? hit.label : '通用';
}

export const LINGQI_ZHU_META = [
	{ key: 'yan', label: '颜曰', source: '颜幼明注', era: '晋' },
	{ key: 'he', label: '何曰', source: '何承天注', era: '宋' },
	{ key: 'chen', label: '陈曰', source: '陈师凯解', era: '元' },
	{ key: 'liu', label: '刘曰', source: '刘基注', era: '明' },
];

export const DEFAULT_LINGQI_ZHU_VISIBLE = { yan: true, he: true, chen: true, liu: true, ke: true, shi: true };

export function lingqiCountsText(counts) {
	const cs = Array.isArray(counts) ? counts : [];
	if (cs.length !== 3) { return ''; }
	if (cs[0] === 0 && cs[1] === 0 && cs[2] === 0) { return '十二棋皆覆'; }
	const CNN = ['〇', '一', '二', '三', '四'];
	return `${CNN[cs[0]]}上${CNN[cs[1]]}中${CNN[cs[2]]}下`;
}

export function lingqiGuaTitle(gua) {
	if (!gua) { return ''; }
	if (gua.id === 125) { return `${lingqiToSimp(gua.name)}卦(十二棋皆覆,不入一百二十四卦之数)· ${lingqiToSimp(gua.xiang)}之象`; }
	return `${lingqiOrdinalCn(gua.id)} · ${lingqiToSimp(gua.name)}卦(${lingqiCountsText(gua.counts)})· ${lingqiToSimp(gua.xiang)}之象`;
}

export function buildLingqiSnapshotText(st) {
	const s = st || {};
	const counts = Array.isArray(s.counts) && s.counts.length === 3 ? s.counts : null;
	if (!counts) { return ''; }
	const gua = findLingqiGua(counts[0], counts[1], counts[2]);
	if (!gua) { return ''; }
	const vis = { ...DEFAULT_LINGQI_ZHU_VISIBLE, ...(s.zhuVisible || {}) };
	const t = lingqiToSimp;
	const out = [];

	out.push('[起盘信息]');
	out.push(s.question ? `所问:${s.question}(问类:${lingqiCategoryLabel(s.category)})` : `(未录问事;问类:${lingqiCategoryLabel(s.category)})`);
	(s.timeLines || []).forEach((l) => out.push(l));
	if (s.wuDay) { out.push('古法提示:占时日干为戊 ——《灵棋经》卷首「六戊日不宜占卜」(仅提示,不碍成卦)。'); }
	out.push('');

	out.push('[棋势]');
	const sc = sanCaiOf(counts);
	sc.layers.forEach((ly) => {
		out.push(`${ly.label}位:${ly.value} 枚(${t(ly.xing)})—— ${ly.role}·${ly.realm}`);
	});
	const rels = sc.relations.filter((r) => r.kind);
	if (rels.length) {
		rels.forEach((r) => out.push(`层际:${r.between}为${t(r.label)}(${t(r.gloss)})`));
	} else {
		out.push('层际:无耦敌明文(耦=少阳配少阴,敌=太阳配老阴;本卦各层不成此两对)。');
	}
	out.push(`阴阳:阳数 ${sc.yang} 层、阴数 ${sc.yin} 层${sc.tendency ? `(${t(sc.tendency)})` : ''}`);
	if (gua.attr) { out.push(`格局:${t(gua.attr)}`); }
	out.push('');

	out.push('[卦象]');
	out.push(lingqiGuaTitle(gua));
	if (gua.note) { out.push(`(原书小注:${t(gua.note)})`); }
	out.push('');

	out.push('[繇辞]');
	out.push(`象曰:${t(gua.yao)}`);
	out.push('');

	out.push('[诸家注]');
	let zhuAny = false;
	LINGQI_ZHU_META.forEach((zm) => {
		if (!vis[zm.key]) { return; }
		const body = gua.zhu[zm.key];
		zhuAny = true;
		out.push(body ? `${zm.label}(${zm.source}):${t(body)}` : `${zm.label}(${zm.source}):本卦原书无此家注。`);
	});
	if (!zhuAny) { out.push('(注家显示已全部关闭)'); }
	out.push('');

	out.push('[课断]');
	if (!vis.ke) { out.push('(课断显示已关闭)'); }
	else { out.push(gua.ke ? `此课:${t(gua.ke)}` : '本卦原书无「此课」总断(或已并入他家注文)。'); }
	out.push('');

	out.push('[断诗]');
	if (!vis.shi) { out.push('(断诗显示已关闭)'); }
	else {
		out.push(`诗曰:${splitVerse(t(gua.shi)).join(' / ')}`);
		if (gua.shiEx) { out.push(`又曰:${splitVerse(t(gua.shiEx)).join(' / ')}`); }
	}
	return out.join('\n').trim();
}

export function buildLingqiSnapshotForCase(payload, opts) {
	try {
		const p = payload && typeof payload === 'object' ? payload : {};
		const counts = Array.isArray(p.counts) && p.counts.length === 3 ? p.counts : null;
		if (!counts) { return ''; }
		const o = p.options && typeof p.options === 'object' ? p.options : {};
		const g = opts && typeof opts === 'object' ? opts : {};
		// 齿轮三态归一:''/undefined=随档;1/'1'/true=显;0/'0'/false=隐(挂载设置 select 型口径)。
		const baseVis = { ...DEFAULT_LINGQI_ZHU_VISIBLE, ...(o.zhuVisible || {}) };
		['yan', 'he', 'chen', 'liu', 'ke', 'shi'].forEach((k) => {
			const v = g[`zhu_${k}`];
			if (v === undefined || v === null || v === '') { return; }
			baseVis[k] = (v === 1 || v === '1' || v === true);
		});
		return buildLingqiSnapshotText({
			counts,
			question: (g.question !== undefined && g.question !== '') ? g.question : (o.question || ''),
			category: (g.category !== undefined && g.category !== null && g.category !== '') ? g.category : (o.category || 'general'),
			zhuVisible: baseVis,
			wuDay: !!o.wuDay,
			timeLines: Array.isArray(o.timeLines) ? o.timeLines : [],
		});
	} catch (e) { return ''; }
}

