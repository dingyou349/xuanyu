/**
 * 东方命理/数术族 AI 快照构建器 · 逐字提取自星阙原版（task-16）
 *
 * 来源（相对 astrostudyui/src）：components/cntradition/baziAgeText.js
 * 源文件 sha256：9b66986c8701dcf59627416d754df96d579dd7597a8b57af8eaaa37f5cf94900
 * 提取符号：baziAgeValue, baziAgeText
 * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs baziagetext
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。

export function baziAgeValue(age, ageStyle){
	const n = Number(age);
	return ageStyle === 'real' ? Math.max(0, n - 1) : n;
}

export function baziAgeText(age, ageStyle, legacySuffix = '周岁'){
	if(age === undefined || age === null || `${age}` === '' || !Number.isFinite(Number(age))){
		return '';
	}
	if(ageStyle === undefined || ageStyle === null || ageStyle === ''){
		return `${age}${legacySuffix}`;
	}
	return ageStyle === 'real' ? `${baziAgeValue(age, ageStyle)}周岁` : `${baziAgeValue(age, ageStyle)}岁`;
}

