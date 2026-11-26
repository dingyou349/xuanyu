/**
 * 卜术族 AI 快照构建器 · 逐字提取自星阙原版（任务 task-17）
 *
 * 来源（相对 astrostudyui/src）：components/shenyishu/ShenYiShuMain.js
 * 源文件 sha256：39a3f36e14736ee3b1b1143a2adeb8a8317e67ba3686b472e223c9ade3693f99
 * 提取符号：fmtValue, buildSnapshotText
 * 生成命令：node scripts/ai-oracle/extract-mantic-snapshots.mjs shenyishu
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。
/*
 * 跨模块依赖（task-26 接线时补齐）：原版 ../../utils/humanReadableFields 的 formatHumanValue
 * 由本仓逐字移植件 web/src/ai/original/eastern/humanValueFormat.ts 提供（同源工具已 vendored），
 * 故此处不再是 UNRESOLVED —— 仅 import 路径归一化，函数体未改。
 */
import { formatHumanValue } from "../eastern/humanValueFormat";

function fmtValue(value){
	return formatHumanValue(value);
}

function buildSnapshotText(pan){
	if(!pan){
		return '暂无神易数数据';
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

export { buildSnapshotText as buildShenyishuSnapshotText };
