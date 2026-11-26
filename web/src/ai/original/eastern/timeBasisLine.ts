/**
 * 东方命理/数术族 AI 快照构建器 · 逐字提取自星阙原版（task-16）
 *
 * 来源（相对 astrostudyui/src）：utils/timeBasisLine.js
 * 源文件 sha256：cd9bcde380bad0c9cc14aa2a2dd258fda3b68163659ff092ff2b4a519d4b70aa
 * 提取符号：TIME_ALG_LABEL, timeBasisLabel, yesNo, buildTimeBasisLine
 * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs timebasis
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。

const TIME_ALG_LABEL = Object.freeze({ '0': '真太阳时(经度+均时差校正)', '1': '钟表时(按输入钟面时刻,无真太阳时校正)', '2': '春分定卯时(尚无独立换算,按钟表时刻)', '3': '平太阳时(仅经度校正,无均时差)' });

export function timeBasisLabel(timeAlg){
	if(timeAlg === undefined || timeAlg === null || `${timeAlg}` === ''){
		return TIME_ALG_LABEL['1'];
	}
	return TIME_ALG_LABEL[`${timeAlg}`] || `${timeAlg}`;
}

function yesNo(v, fallback){
	if(v === undefined || v === null || `${v}` === ''){
		return fallback;
	}
	return (v === 0 || v === '0' || v === false) ? '否' : '是';
}

export function buildTimeBasisLine({ timeAlg, lateZiHourUseNextDay, after23NewDay, zone, note } = {}){
	const parts = [`时间基准：${timeBasisLabel(timeAlg)}`];
	parts.push(`晚子时归次日：${yesNo(lateZiHourUseNextDay, '否')}`);
	parts.push(`23 点换日：${yesNo(after23NewDay, '否')}`);
	if(zone !== undefined && zone !== null && `${zone}` !== ''){
		parts.push(`时区：${zone}`);
	}
	if(note !== undefined && note !== null && `${note}` !== ''){
		parts.push(`${note}`);
	}
	return parts.join('；');
}

