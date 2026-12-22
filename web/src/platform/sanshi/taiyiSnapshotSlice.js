/* [vendored-sanshi] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/taiyi/TaiYiCalc.js
 * 原版 sha256: a9e6986a4aba622addf8b630406f709051a51a5dc0f6dcc903e3937468010348
 * 区间: 46-49 / 339-391 / 393-410（逐字切片，区间 sha256 见 meta.files）
 * 归一化 0 处声明变更，逐条见 web/tests/fixtures/sanshi-original-source-oracle.json（meta.files["taiyiSnapshotSlice.js"]）
 * 正文与原版逐字一致；还原校验: web/tests/sanshi-original-source-parity.test.ts
 */// ── vendored-imports-begin ──
import { buildTaiyiSnapshotLines } from './core/TaiYiCore.js';
// ── vendored-body-begin ──
export const TIME_BASIS_OPTIONS = [
	{ value: 'direct', label: '直接时间' },
	{ value: 'trueSolar', label: '真太阳时' },
];
export function taiyiCalibreLines(pan){
	const o = (pan && pan.options) || {};
	const out = [];
	if(o.yearBound === 'lunar' && o.jiStyle !== 5){
		out.push(`年月计交界：${o.yearBoundLabel}（年计积年、月计积月与五福、游神、阳九、百六、太岁禽星同用农历年）`);
	}
	if(o.dayConst === 'literal' && o.jiStyle === 2){
		out.push(`日计积日：${o.dayConstLabel}（统宗、金镜、淘金歌照原常数推，不对日辰；太乙局仍以书中实例为锚）`);
	}
	return out;
}
export function buildTaiyiSnapshotText(pan){
	if(!pan){
		return '';
	}
	const lines = [];
	lines.push('[起盘信息]');
	lines.push(`日期：${pan.dateStr} ${pan.timeStr}`);
	if(pan.realSunTime){
		lines.push(`真太阳时：${pan.realSunTime}`);
	}
	if(pan.lunarText){
		lines.push(`农历：${pan.lunarText}`);
	}
	if(pan.jiedelta){
		lines.push(`${pan.jiedelta}`);
	}
	lines.push(`干支：年${pan.ganzhi.year || ''} 月${pan.ganzhi.month || ''} 日${pan.ganzhi.day || ''} 时${pan.ganzhi.time || ''}`);
	lines.push(`命式：${pan.zhao}`);
	lines.push(`起盘方式：${pan.options ? pan.options.styleLabel : ''}`);
	lines.push(`古法公式：${pan.options ? (pan.options.methodLabel || pan.options.accumLabel) : ''}`);
	if(pan.options && pan.options.methodSource && pan.options.methodSource !== '命法不适用'){
		lines.push(`古法出处：${pan.options.methodSource}`);
	}
	lines.push(`时间基准：${pan.options ? pan.options.timeBasisLabel : ''}`);
	lines.push(`换日：${pan.options ? pan.options.daySwitchLabel : ''}`);
	lines.push(...taiyiCalibreLines(pan));
	if(pan.reignYear){
		lines.push(`历史年号：${pan.reignYear}`);
	}
	if(pan.calendarEra || pan.jiyuan){
		lines.push(`太乙纪元：${pan.calendarEra || pan.jiyuan}`);
	}
	lines.push(`命法：${pan.options ? pan.options.sexLabel : ''}`);
	lines.push(`博弈分析：${pan.options ? pan.options.gameTheoryLabel : ''}`);
	lines.push('');
	lines.push('[太乙盘]');
	buildTaiyiSnapshotLines(pan).forEach((line)=>lines.push(line));
	if(pan.sections && pan.sections.length){
		pan.sections.forEach((section)=>{
			lines.push('');
			lines.push(`[${section.title}]`);
			(section.rows || []).forEach((row)=>{
				lines.push(`${row.label}：${formatSnapshotValue(row.value)}`);
			});
		});
	}
	lines.push('');
	lines.push('[十六宫标记]');
	(pan.palace16 || []).forEach((item)=>{
		const txt = item.items && item.items.length > 0 ? item.items.join('、') : '—';
		lines.push(`${item.palace}：${txt}`);
	});
	return lines.join('\n');
}
function formatSnapshotValue(value){
	if(value === undefined || value === null || value === ''){
		return '—';
	}
	if(Array.isArray(value)){
		return value.map((item)=>formatSnapshotValue(item)).filter((item)=>item && item !== '—').join('、') || '—';
	}
	if(typeof value === 'object'){
		return Object.keys(value).map((key)=>{
			const item = formatSnapshotValue(value[key]);
			if(!item || item === '—'){
				return '';
			}
			return `${key}：${item}`;
		}).filter(Boolean).join('；') || '—';
	}
	return `${value}`.replace(/得None/g, '未得').replace(/None/g, '未得');
}
