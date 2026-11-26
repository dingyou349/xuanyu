/**
 * 东方命理/数术族 AI 快照构建器 · 逐字提取自星阙原版（task-16）
 *
 * 来源（相对 astrostudyui/src）：utils/baziShenShaLocal.js
 * 源文件 sha256：77240e69d7313c67ad1cf792c60179ea51bd290cc2cd1b3d1bf8958e8aad2934
 * 提取符号：SHENSHA_GROUP_TAGS, SHENSHA_NATURE_GROUPS, SHENSHA_SOURCE_GROUPS, filterShenShaByGroups
 * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs bazishensha
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。

export const SHENSHA_GROUP_TAGS = {
	天乙贵人: ['ji'], 太极贵人: ['ji'], 文昌贵人: ['ji'], 国印贵人: ['ji'], 福星贵人: ['ji'],
	天德贵人: ['ji', 'yue'], 月德贵人: ['ji', 'yue'], 天德合: ['ji', 'yue'], 月德合: ['ji', 'yue'],
	德秀贵人: ['ji', 'yue'], 天医: ['ji', 'yue'], 地医: ['ji', 'yue'], 天马: ['ji', 'yue'],
	天喜: ['ji'], 红鸾: ['ji'], 金舆: ['ji'], 三奇: ['ji'],
	学堂: ['ji', 'ri'], 词馆: ['ji', 'ri'], 禄神: ['ji', 'ri'], 暗禄: ['ji', 'ri'],
	驿马: ['ji'], 将星: ['ji'], 华盖: ['ji'],
	羊刃: ['xiong', 'ri'], 红艳: ['xiong', 'ri'], 流霞: ['xiong', 'ri'], 沐浴: ['xiong', 'ri'], 八专: ['xiong', 'ri'],
	劫煞: ['xiong'], 灾煞: ['xiong'], 亡神: ['xiong'], 桃花: ['xiong'],
	孤辰: ['xiong'], 寡宿: ['xiong'], 病符: ['xiong'], 小耗: ['xiong'], 大耗: ['xiong'],
	太岁: ['xiong'], 丧门: ['xiong'], 吊客: ['xiong'], 破碎: ['xiong'],
	血支: ['xiong', 'yue'], 月厌: ['xiong', 'yue'], 月破: ['xiong', 'yue'],
	阴差阳错: ['xiong', 'ri'], 十恶大败: ['xiong', 'ri'], 九丑: ['xiong', 'ri'], 四废: ['xiong', 'ri'],
};

const SHENSHA_NATURE_GROUPS = ['ji', 'xiong'];

const SHENSHA_SOURCE_GROUPS = ['yue', 'ri'];

export function filterShenShaByGroups(names, groups){
	if(!Array.isArray(names) || !names.length || !groups){ return names; }
	const off = ['ji', 'xiong', 'yue', 'ri'].filter((k) => groups[k] === false);
	if(!off.length){ return names; }
	const dimOk = (tags, dim) => {
		const own = tags.filter((t) => dim.indexOf(t) >= 0);
		if(!own.length){ return true; }              // 该维度无标签 → 不设限
		return own.some((t) => groups[t] !== false); // 维度内:任一所属组开着即通过
	};
	return names.filter((n) => {
		const tags = SHENSHA_GROUP_TAGS[n];
		if(!tags){ return true; }                     // 未入表者恒显(既有口径,不在本次改动范围)
		return dimOk(tags, SHENSHA_NATURE_GROUPS) && dimOk(tags, SHENSHA_SOURCE_GROUPS);
	});
}

