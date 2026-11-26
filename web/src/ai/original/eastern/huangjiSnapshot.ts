/**
 * 东方命理/数术族 AI 快照构建器 · 逐字提取自星阙原版（task-16）
 *
 * 来源（相对 astrostudyui/src）：components/huangji/HuangJiMain.js
 * 源文件 sha256：00221655030148f3612086071ed231795e0a19abf4b9b41747664828ca4e1083
 * 提取符号：fmtValue, buildSnapshotText
 * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs huangji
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

export function buildSnapshotText(pan, xinyi, opts){
	if(!pan){
		return '暂无皇极经世数据';
	}
	const lines = [];
	(pan.sections || []).forEach((section)=>{
		lines.push(`[${section.title}]`);
		(section.rows || []).forEach((row)=>{
			lines.push(`${row.label}：${fmtValue(row.value)}`);
		});
		lines.push('');
	});
	if(xinyi && xinyi.result){
		lines.push('[心易发微]');
		Object.keys(xinyi.result).forEach((key)=>{
			lines.push(`${key}：${fmtValue(xinyi.result[key])}`);
		});
	}
	// [经典原文] doctrine 段(默认关段:builder 恒产,导出层按设置控)：与右栏「典籍」renderClassics 同源 pan.classics。
	// 全书体量过大(百万字级)→ 快照口径=典籍 meta+章节目录(仅标题)+选中章节全文;正文原样引用零改写;无数据不产段。
	const classics = pan.classics && Array.isArray(pan.classics.sections) && pan.classics.sections.length ? pan.classics : null;
	if(classics){
		const meta = (classics.meta || []).find((item)=>item.key === classics.selectedKey);
		const rawIdx = opts && Number.isFinite(Number(opts.classicSectionIndex)) ? Number(opts.classicSectionIndex) : 0;
		const idx = Math.max(0, Math.min(rawIdx, classics.sections.length - 1));
		const selected = classics.sections[idx];
		lines.push('');
		lines.push('[经典原文]');
		if(meta){
			lines.push(`典籍：${fmtValue(meta.title)}（${fmtValue(meta.author)}）`);
			lines.push(`说明：${fmtValue(meta.description)}`);
		}
		lines.push(`章节目录（共${classics.sections.length}节，快照仅含选中章节全文）：${classics.sections.map((s)=>s.title).join('、')}`);
		if(selected){
			lines.push(`◆ ${selected.title}`);
			lines.push(`${selected.content || '本节无正文内容'}`);
		}
	}
	// [历史年表] 兜底段：后端 pan.sections 正常已含同名节(上方循环已出,避免重复段头);仅当缺失时按
	// pan.history 逐行「年份：事」补产(与右栏「年表」renderHistory 同源),防止老盘/缺节数据丢失该段。
	const hasHistorySection = (pan.sections || []).some((s)=>s && s.title === '历史年表');
	const historyRecords = Array.isArray(pan.history) ? pan.history : [];
	if(!hasHistorySection && historyRecords.length){
		lines.push('');
		lines.push('[历史年表]');
		lines.push('| 起始年 | 历时 | 朝代 | 称号 | 名 | 年号 |');
		lines.push('| --- | --- | --- | --- | --- | --- |');
		historyRecords.forEach((rec)=>{
			lines.push(`| ${fmtValue(rec.start_year)} | ${fmtValue(rec.duration)} | ${fmtValue(rec.dynasty)} | ${fmtValue(rec.title)} | ${fmtValue(rec.name)} | ${fmtValue(rec.era)} |`);
		});
	}
	return lines.join('\n').trim();
}

export { buildSnapshotText as buildHuangJiSnapshotText };
