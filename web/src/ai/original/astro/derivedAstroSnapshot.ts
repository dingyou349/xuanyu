// @ts-nocheck
/**
 * 星阙原版 `utils/derivedAstroSnapshot.js` —— 逐字移植（task-14）。
 *
 * 原版来源：astrostudyui/src/utils/derivedAstroSnapshot.js
 * 原版 sha256：aa767811d9aa10e19b2aed7532bff9e41058c90a32f22d913a8fbaaa22d0f38a
 * 原版行数：54
 *
 * 移植口径：正文（含原版注释）沿用原版，适配本仓快照存储：
 *   1) `import { saveModuleAISnapshotLazy } from './moduleAiSnapshot'`
 *      → `import { saveTechniqueSnapshotLazy } from '../../techniqueSnapshots'`（本仓同语义快照仓库）；
 *   2) 函数体内 `saveModuleAISnapshotLazy(` → `saveTechniqueSnapshotLazy(`，并在 meta 里补
 *      `tab: moduleKey`（本仓快照 meta 约定，便于 AI 面板显示来源页签）。
 *   3) 可选携带本命来源签名，供当前命盘的 AI 上下文校验。
 *
 * 覆盖键：hellenastro / dwadasamsa / harmonic / draconic / relocation（原版注释里的六键含聚合
 * astrochart_like；聚合键不落本仓快照，由 AI 侧按各键别名解析）。
 *
 * 重新生成：node scripts/ai-oracle/port-astro-original.mjs（本文件为手改版，脚本不含此项）
 */

// [审计修·派生盘快照重定源] 六个占星派生键(hellenastro/dwadasamsa/harmonic/draconic/relocation
// 及其聚合 astrochart_like)的导出/挂载正文曾恒为**本命盘**(astro 单例)冒充分盘 —— 派生盘只活在
// 各页组件 state,全仓无一处把它存进快照。本 util 提供统一「出盘即存本键模块快照」:
// 正文 = 整张派生盘(与本命同一 buildAstroSnapshotContent,段名 ⊆ 各键既有 preset)+ 可选专属段。
// 导出侧 extractContentByKey 对这五键改「模块快照优先,无则回落 astro 单例」(旧快照可用,零硬断)。
import { buildAstroSnapshotContent } from './astroAiSnapshot';
import { saveTechniqueSnapshotLazy } from '../../techniqueSnapshots';
import { relocationExtrasFingerprint } from '../../relocationSettings';

// 页面里 result.chart 可能是 {chart:{...},params:{...}} 包装,也可能是裸 chart —— 归一成 builder 形状。
export function coerceDerivedChartObj(raw){
	if(!raw || typeof raw !== 'object'){
		return null;
	}
	if(raw.chart && typeof raw.chart === 'object'){
		return raw;
	}
	if(Array.isArray(raw.objects) || Array.isArray(raw.houses)){
		return { chart: raw, params: raw.params || {} };
	}
	return null;
}

function fv(fields, key){
	if(!fields || !fields[key]){
		return '';
	}
	const v = fields[key].value !== undefined ? fields[key].value : fields[key];
	if(v && v.format){
		return key === 'date' ? v.format('YYYY-MM-DD') : v.format('HH:mm:ss');
	}
	return v == null ? '' : `${v}`;
}

// The source builder accepts field wrappers; mobile panels pass plain request
// values. Normalize both so non-default calculation settings reach its
// classical-calibre line as well as the regular birth fields.
function snapshotFields(fields){
	if(!fields || typeof fields !== 'object'){ return null; }
	return Object.fromEntries(Object.entries(fields).map(([key,value])=>[
		key, value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value,'value')
			? value : {value},
	]));
}

// 出盘即存(惰性构建不阻塞渲染):specialtyLines 为函数(返回行数组,含专属段头),缺省无专属段。
export function saveDerivedAstroSnapshot(moduleKey, rawChart, fields, specialtyLines, sourceSignature?: string){
	try{
		// This legacy panel publishes the base chart only. Optional details and
		// classical sections are supplied by the complete relocation workspace.
		const relocationParams = moduleKey === 'relocation'
			? Object.fromEntries(Object.entries(snapshotFields(fields) || {}).map(([key, field]) => [key, field.value])) : null;
		saveTechniqueSnapshotLazy(moduleKey, ()=>{
			const co = coerceDerivedChartObj(rawChart);
			const base = co ? `${buildAstroSnapshotContent(co, snapshotFields(fields)) || ''}`.trim() : '';
			let spec = '';
			try{
				const arr = typeof specialtyLines === 'function' ? (specialtyLines() || []) : [];
				spec = arr.filter(Boolean).join('\n').trim();
			}catch(e){ spec = ''; }
			return [base, spec].filter(Boolean).join('\n\n');
		}, {
			tab: moduleKey,
			...(sourceSignature ? {sourceSignature} : {}),
			...(relocationParams ? { relocationParams, relocationExtrasFingerprint: relocationExtrasFingerprint(relocationParams), partial: true } : {}),
			date: fv(fields, 'date'),
			time: fv(fields, 'time'),
			zone: fv(fields, 'zone'),
			lon: fv(fields, 'lon'),
			lat: fv(fields, 'lat'),
		});
	}catch(e){ /* 快照失败不影响页面主流程 */ }
}
