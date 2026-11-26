// @ts-nocheck
/**
 * 星阙原版 `components/astro/AstroJaynesProgressions.js` —— 逐字移植（区间抽取 + 登记的取数层替换）。
 *
 * 原版来源：astrostudyui/src/components/astro/AstroJaynesProgressions.js
 * 原版 sha256：1eea952279e0d006fcc86d0185e7715a918e5281a2549b274a03250fb58accee
 * 原版行数：246
 *
 * 逐字移植：today/typeLabel/safeHelperLines/methodTab[17..30]、opts 归一[36..39]、
 * **正文组装[48..119]**（methods/sec 归一、[本命盘配置]、[时段盘 赤纬平行反平行]、二次/三次/小推运三法小节、
 * 尾部 [当前时点]/[方法说明]）+ MINOR_VARIANT_OPTIONS（AstroProgChart.js[21..25] 逐字）。
 * **取数层替换（登记）**：原版 [40..47] 是 `result=null; try{ await request(ServerRoot+'/astroextra/jaynesprog') }catch{}`；
 * 本仓改为**入参 result**：← 原生 `astro_predictive_native` 的赤纬推运回包
 * （`{natalDeclinations, methods:[{method,natalDeclinations,declinations,parallels,progressedDate}]}`，字段与原生一致）。
 * 除该取数段外其余一字未改。
 *
 * 重新生成：node scripts/ai-oracle/port-minor-original.mjs
 */
import * as AstroText from '../../../renderers/astroClassical/astroText';
import { buildStarAndLotPositionLines, buildHouseCuspLines, buildPredictiveBirthLines, buildCurrentMomentLines, buildMethodNoteLines } from './astroAiSnapshot';
import { fmtNum } from '../../../renderers/astroClassical/AstroExtraCommon';

// ── 原版 components/astro/AstroProgChart.js[21..25]（逐字节，被正文引用）──
export const MINOR_VARIANT_OPTIONS = [
	{ value: 'synodic', label: '朔望月每年（标准·默认）' },
	{ value: 'sidereal', label: '恒星月每年' },
	{ value: 'engine', label: '引擎历史值（≈无推进）' },
];

function today(){
	const dt = new Date();
	return `${dt.getFullYear()}-${`${dt.getMonth() + 1}`.padStart(2, '0')}-${`${dt.getDate()}`.padStart(2, '0')}`;
}

function typeLabel(t){ return t === 'contraparallel' ? '反平行' : '平行'; }

// [YB v42] 补厚 helper 容错:个别测试套件整模块 mock astroAiSnapshot 且只保留部分导出,
// 缺失导出经 import 拿到 undefined → 直接调用会炸掉整个 builder;生产环境恒为函数,此守卫零行为差。
const safeHelperLines = (fn, ...args)=>(typeof fn === 'function' ? fn(...args) : []);

function methodTab(method){
	return method.method === 'secondary' ? '二次推运' : (method.method === 'tertiary' ? '三次推运' : '小推运');
}

// ── 取数层替换后的 builder（原版 [34..120]；[40..47] 的 request 段由 result 入参顶替）──
export function buildJaynesProgSnapshotText(chartObj, opts, result){
	if(!chartObj){ return ''; }
	const o = opts && typeof opts === 'object' ? opts : {};
	const targetDate = `${o.targetDate || ''}`.trim() || today();
	const targetTime = `${o.targetTime || ''}`.trim() || '12:00:00';
	const minorVariant = `${o.minorVariant || ''}`.trim() || 'synodic';
	result = result || null;
	if(!result){ return ''; }
	const methods = Array.isArray(result.methods) ? result.methods : [];
	const sec = methods.find((m) => m.method === 'secondary') || methods[0];
	if(!sec || !Array.isArray(sec.parallels) || sec.parallels.length === 0){ return ''; }
	const sym = (id) => (AstroText.AstroTxtMsg[id] || `${id}`);
	const lines = [];
	lines.push('[赤纬推运（Declination）]');
	// [Q-176/T-116b] 同上:表推到的是所选目标日期,不是「今日」。
	lines.push('赤纬推运：推运后看赤纬平行/反平行（下表为二次推运，推至所选目标日期）。');
	// 目标日期与推运时刻的映射必须写明(推运法本义:目标日期折算成推运时刻;只写派生时刻会被误读为没吃目标日期)。
	lines.push(`目标日期：${targetDate} ${targetTime}（各法推运时刻=按该法折算，见各小节）`);
	const natalStars = buildStarAndLotPositionLines(chartObj);
	const natalHouses = buildHouseCuspLines(chartObj);
	// [YB v42] 生辰行并入既有 [本命盘配置] 段头部(裸行版,不新开段;无生辰数据 → 输出与现状逐字一致)。
	const natalBirth = safeHelperLines(buildPredictiveBirthLines, chartObj);
	const natalDecls = Array.isArray(result.natalDeclinations) ? result.natalDeclinations : [];
	if(natalStars.length || natalHouses.length || natalBirth.length){
		lines.push('');
		lines.push('[本命盘配置]');
		if(natalBirth.length){ lines.push(...natalBirth); }
		if(natalStars.length){ lines.push('星与虚点'); lines.push(...natalStars); }
		if(natalHouses.length){ lines.push('宫位宫头'); lines.push(...natalHouses); }
		// [YB v42] UI 赤纬图有本命赤纬列,此前不入快照 → ◆ 子题段内纯增(平行/反平行的本命侧参照)。
		if(natalDecls.length){
			lines.push('');
			lines.push('◆ 本命赤纬');
			lines.push('| 点 | 赤纬 |');
			lines.push('| --- | --- |');
			natalDecls.forEach((d) => { lines.push(`| ${sym(d.id)} | ${fmtNum(d.decl, 2)}° |`); });
		}
	}
	lines.push('');
	lines.push('[时段盘 赤纬平行/反平行]');
	lines.push('| 推运点 | 类型 | 本命点 | 误差 |');
	lines.push('| --- | --- | --- | --- |');
	sec.parallels.slice(0, 80).forEach((p) => {
		lines.push(`| ${sym(p.a)} | ${typeLabel(p.type)} | ${sym(p.b)} | ${fmtNum(p.orb, 3)} |`);
	});
	// [YB v42] UI 有 二次/三次/小推运 三法 Tab + 推运赤纬表,此前导出只有二次推运平行表。
	// 单次 fetch 已带回全部三法(与组件同一接口同一回包),零额外成本 → 三法全量各出小节,
	// 段内纯增(◆ 子题并入既有 [时段盘 赤纬平行/反平行] 段,既有二次推运平行表逐字不动)。
	const pushMethodBlocks = (m, withParallels) => {
		if(!m){ return; }
		const label = methodTab(m);
		const when = m.progressedDate && m.progressedDate.datetime ? m.progressedDate.datetime : '';
		if(Array.isArray(m.declinations) && m.declinations.length){
			lines.push('');
			lines.push(`◆ ${label} 推运赤纬`);
			if(when){ lines.push(`推运时刻：${when}`); }
			// [Q-180] 小推运写明所用月长档(此前三法全出却不写档,AI 无从分辨「引擎历史值≈无推进」与标准朔望月)。
			if(m.method === 'minor'){ lines.push(`月长算法：${(MINOR_VARIANT_OPTIONS.find((x)=>x.value === minorVariant) || {}).label || minorVariant}`); }
			lines.push('| 点 | 赤纬 |');
			lines.push('| --- | --- |');
			m.declinations.forEach((d) => { lines.push(`| ${sym(d.id)} | ${fmtNum(d.decl, 2)}° |`); });
		}
		if(withParallels && Array.isArray(m.parallels) && m.parallels.length){
			lines.push('');
			lines.push(`◆ ${label} 赤纬平行/反平行`);
			lines.push('| 推运点 | 类型 | 本命点 | 误差 |');
			lines.push('| --- | --- | --- | --- |');
			m.parallels.slice(0, 80).forEach((p) => {
				lines.push(`| ${sym(p.a)} | ${typeLabel(p.type)} | ${sym(p.b)} | ${fmtNum(p.orb, 3)} |`);
			});
		}
	};
	pushMethodBlocks(sec, false);
	methods.forEach((m) => { if(m && m !== sec){ pushMethodBlocks(m, true); } });
	// [YB v42] 尾部补 [当前时点]/[方法说明](共享 helper;段头已登 preset)。
	lines.push('');
	lines.push(...safeHelperLines(buildCurrentMomentLines, chartObj));
	lines.push(...safeHelperLines(buildMethodNoteLines, 'jaynesprog'));
	while(lines.length && lines[lines.length - 1] === ''){ lines.pop(); }
	return lines.join('\n');
}
