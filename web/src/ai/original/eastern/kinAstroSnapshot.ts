/**
 * 东方命理/数术族 AI 快照构建器 · 逐字提取自星阙原版（task-16）
 *
 * 来源（相对 astrostudyui/src）：components/kinastro/KinAstroMain.js
 * 源文件 sha256：158acc4d03f261e28134bd2895304ee24827948f393ba871fd56a53296288ba3
 * 提取符号：fmtValue, textValue, buildSnapshotText
 * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs kinastro
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。
/*
 * UNRESOLVED：以下标识符来自原版跨模块导入，需在 web/src/ai/original/eastern/index.ts
 * 注入等价实现（本仓同构 helper），或证明该分支在本仓不可达后裁剪：
 *   - formatHumanValue ← ../../utils/humanReadableFields
 */

import { formatHumanValue } from "./humanValueFormat";

function fmtValue(value){
	return formatHumanValue(value);
}

function textValue(value){
	if(value === undefined || value === null || value === ''){
		return '—';
	}
	if(typeof value === 'object'){
		return fmtValue(value.text || value.verse || value.content || value.raw_key || value);
	}
	return fmtValue(value);
}

function buildSnapshotText(pan){
	if(!pan){
		return '暂无 kinastro 数据';
	}
	if(pan.snapshot){
		return pan.snapshot;
	}
	const lines = [];
	(pan.sections || []).forEach((section)=>{
		lines.push(`[${section.title}]`);
		(section.rows || []).forEach((row)=>{
			lines.push(`${row.label}：${fmtValue(row.value)}`);
		});
		lines.push('');
	});
	return lines.join('\n').trim();
}

export { buildSnapshotText as buildKinAstroSnapshotText };
