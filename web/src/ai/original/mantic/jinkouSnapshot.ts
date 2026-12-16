/**
 * 卜术族 AI 快照构建器 · 逐字提取自星阙原版（任务 task-17）
 *
 * 来源（相对 astrostudyui/src）：components/jinkou/JinKouMain.js
 * 源文件 sha256：1675a0ca7935259854a3d2914d99ce3e6f79a21835d2b6f2944d5c341039daed
 * 提取符号：fmtValue, MD_DASH, pushMdRows, cleanKey, appendMapSection, buildJinKouSnapshotText
 * 生成命令：node scripts/ai-oracle/extract-mantic-snapshots.mjs jinkou
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。
// [task-17 续] 解开提取时的跨模块依赖（本仓同构实现）：
//   JINKOU_SIXIANG_*_COLS ← 原版 components/jinkou/JinKouDoc.js（本目录 jinkouDoc.ts 逐字提取，sha256 a180a86d…）
//   ZSList / ZhangSheng   ← 原版 components/liureng/LRZhangSheng.js（本仓 platform/liureng/LRZhangSheng.js 逐字端口）
import { isZhangShengGanKey, zhangShengKeyLabel } from "../../../platform/liureng/LRZhangSheng.js";
import { fmtValue, pushMdRows, appendJinKouExtendedSections } from "./jinkouSnapshotSections";

export function buildJinKouSnapshotText(params, liureng, runyear, jinkouData, wuxing, guirengType, gender){
	const lines = [];
	const nongli = liureng && liureng.nongli ? liureng.nongli : {};
	// [Q-427/T-393] 性别「未知」(-1)时计算按男排(行年 / 旬法皆以 gender≠0 取男表),快照却写「女」——
	//   同一份快照里「行年:男」与「性别:女」并存。与八字页口径统一:未知写「未知(按男排)」。
	const xingbie = `${gender}` === '1' ? '男' : (`${gender}` === '0' ? '女' : '未知(按男排)');
	const guirenType = jinkouData && jinkouData.source === 'kinjinkou' ? 'kinjinkou 贵人歌诀' : (guirengType === 0 ? '六壬法贵人' : (guirengType === 1 ? '遁甲法贵人' : '星占法贵人'));
	const briefKong = (txt)=>{
		const val = `${txt || ''}`;
		const hasEmpty = val.indexOf('空亡') >= 0;
		const hasSiKong = val.indexOf('四大空亡') >= 0;
		if(hasEmpty && hasSiKong){
			return '空&四空';
		}
		if(hasEmpty){
			return '空';
		}
		if(hasSiKong){
			return '四空';
		}
		return '';
	};
	const findRow = (name)=>{
		if(!jinkouData || !jinkouData.rows){
			return null;
		}
		for(let i=0; i<jinkouData.rows.length; i++){
			const row = jinkouData.rows[i];
			if(row && row.label === name){
				return row;
			}
		}
		return null;
	};
	const appendBriefRow = (name, withShenjiang)=>{
		const row = findRow(name);
		if(!row){
			lines.push(`${name}：无`);
			return;
		}
		const main = fmtValue(row.content);
		const shenjiang = withShenjiang && row.shenjiang && row.shenjiang !== '-' ? `（${row.shenjiang}）` : '';
		const power = row.power && row.power !== '—' ? row.power : '无';
		const kong = briefKong(row.kong);
		let line = `${name}：${main}${shenjiang}；（${power}）`;
		if(kong){
			line = `${line}；${kong}`;
		}
		lines.push(line);
	};

	lines.push('[起盘信息]');
	if(params){
		// 逐字段 fmtValue —— 原先整体判 params 非空后就裸插值，任一字段缺失即把字面量
		// 「undefined」写进快照、直送 AI 提示词。与本函数其余各行同律用 fmtValue（缺 → 无）。
		lines.push(`日期：${fmtValue(params.date)} ${fmtValue(params.time)}`);
		lines.push(`时区：${fmtValue(params.zone)}`);
		lines.push(`经纬度：${fmtValue(params.lon)} ${fmtValue(params.lat)}`);
	}
	if(nongli && nongli.birth){
		lines.push(`真太阳时：${nongli.birth}`);
	}
	if(liureng && liureng.fourColumns){
		const cols = liureng.fourColumns;
		lines.push(`四柱：${fmtValue(cols.year && cols.year.ganzi)}年 ${fmtValue(cols.month && cols.month.ganzi)}月 ${fmtValue(cols.day && cols.day.ganzi)}日 ${fmtValue(cols.time && cols.time.ganzi)}时`);
	}
	lines.push(`贵人体系：${guirenType}`);
	// 土之长生随流派(申/寅);默认「水土同宫·申」时不写此括注 → 既有快照逐字零回归。
	const soilNote = wuxing === '土' && jinkouData && jinkouData.schools && jinkouData.schools.soilChangSheng === 'yin'
		? '（火土同宫·寅）' : '';
	lines.push(isZhangShengGanKey(wuxing) ? `十二长生：${zhangShengKeyLabel(wuxing)}` : `十二长生五行：${fmtValue(wuxing)}${soilNote}`);
	// 昼夜依「真实地平」时才写口径行(有盘可依);无盘回落时支粗判,不写 → 既有快照零回归。
	if(jinkouData && jinkouData.dayBasis === 'horizon'){
		lines.push(`昼夜：${jinkouData.isDay ? '昼占' : '夜占'}（${fmtValue(jinkouData.dayBasisText)}）`);
	}
	lines.push(`问测人性别：${xingbie}`);
	lines.push('');

	lines.push('[金口诀速览]');
	if(jinkouData && jinkouData.ready){
		lines.push(`地分：${fmtValue(jinkouData.topInfo.diFen)}`);
		// [X1·P2-14] 月将/占时与中栏顶行同源入快照(此前 AI 看不到这两个排盘参数)。
		if(jinkouData.topInfo.yuejiang){ lines.push(`月将：${fmtValue(jinkouData.topInfo.yuejiang)}`); }
		if(jinkouData.topInfo.zhanshi){ lines.push(`占时：${fmtValue(jinkouData.topInfo.zhanshi)}`); }
		lines.push(`空亡：${fmtValue(jinkouData.topInfo.xunKong)}`);
		lines.push(`四大空亡：${fmtValue(jinkouData.topInfo.siDaKong)}`);
		if(jinkouData.yongYao && jinkouData.yongYao.label){
			lines.push(`用爻：${jinkouData.yongYao.label}${jinkouData.yongYao.sign ? `(${jinkouData.yongYao.sign})` : ''}`);
		}
		appendBriefRow('人元', false);
		appendBriefRow('贵神', true);
		appendBriefRow('将神', true);
		appendBriefRow('地分', false);
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[金口诀四位]');
	if(jinkouData && jinkouData.ready){
		lines.push(`地分：${fmtValue(jinkouData.topInfo.diFen)}`);
		// [X1·P2-14] 月将/占时与中栏顶行同源入快照(此前 AI 看不到这两个排盘参数)。
		if(jinkouData.topInfo.yuejiang){ lines.push(`月将：${fmtValue(jinkouData.topInfo.yuejiang)}`); }
		if(jinkouData.topInfo.zhanshi){ lines.push(`占时：${fmtValue(jinkouData.topInfo.zhanshi)}`); }
		lines.push(`空亡：${fmtValue(jinkouData.topInfo.xunKong)}`);
		lines.push(`四大空亡：${fmtValue(jinkouData.topInfo.siDaKong)}`);
		if(jinkouData.yongYao && jinkouData.yongYao.label){
			lines.push(`用爻判定：${jinkouData.yongYao.reason || ''}；取${jinkouData.yongYao.label}${jinkouData.yongYao.sign ? `(${jinkouData.yongYao.sign})` : ''}`);
		}
		// 四位(人元/贵神/将神/地分)→ GFM 表:位/天干/内容/神将/状态/空亡/纳音(纳音缺 → —)。
		const siWeiRows = jinkouData.rows.map((row)=>[
			row.label, fmtValue(row.gan), fmtValue(row.content), fmtValue(row.shenjiang), fmtValue(row.power), fmtValue(row.kong), row.nayin ? fmtValue(row.nayin) : '',
		]);
		pushMdRows(lines, ['位', '天干', '内容', '神将', '状态', '空亡', '纳音'], siWeiRows);
		// [审计修] 四位类象参考行(右栏「四位」tab 渲染有快照无;固定类象表,与渲染同文)。
		lines.push('四位类象：四人元=尊、客、天、君、祖、外；三贵神=上、主、宰相、臣、父、官禄；二月将=中、己身、妻财、亲戚、内；一地分=下、田宅、子孙、奴仆、鞍马、六畜');
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[金口诀三盘]');
	if(jinkouData && jinkouData.ready && jinkouData.plates && jinkouData.plates.length){
		// 三盘逐地分 → GFM 表:地分/天盘/将神/神盘/贵神。
		const plateRows = jinkouData.plates.map((row)=>[
			fmtValue(row.di), fmtValue(row.tian), fmtValue(row.jiang), fmtValue(row.shen), fmtValue(row.gui),
		]);
		pushMdRows(lines, ['地分', '天盘', '将神', '神盘', '贵神'], plateRows);
	}else{
		lines.push((jinkouData && jinkouData.platesNote) || '无');
	}
	lines.push('');

	lines.push('[四位神煞]');
	if(jinkouData && jinkouData.shenshaRows && jinkouData.shenshaRows.length){
		for(let i=0; i<jinkouData.shenshaRows.length; i++){
			const row = jinkouData.shenshaRows[i];
			lines.push(`${row.label}：${fmtValue(row.value)}`);
		}
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[用神强弱]');
	lines.push(jinkouData && jinkouData.yongStrength ? jinkouData.yongStrength.text : '无');
	lines.push('');

	lines.push('[发用·五动三动]');
	const jkDongSnap = jinkouData && jinkouData.dong ? jinkouData.dong : { wu: [], san: [] };
	const jkAllDong = [].concat(jkDongSnap.wu || [], jkDongSnap.san || []);
	if(jkAllDong.length){
		// 五动/三动 → GFM 表:动象/起→落/逢空/断语(逢空缺、断语缺 → —)。
		const dongRows = jkAllDong.map((d)=>[`${d.type}动`, `${d.from}→${d.to}`, d.kong ? '逢空' : '', d.text || '']);
		pushMdRows(lines, ['动象', '起→落', '逢空', '断语'], dongRows);
	}else{
		lines.push('四位无显著动象');
	}
	lines.push('');

	lines.push('[格局]');
	if(jinkouData && jinkouData.geju && jinkouData.geju.length){
		for(let i=0; i<jinkouData.geju.length; i++){
			lines.push(`${jinkouData.geju[i].name}：${jinkouData.geju[i].text || ''}`);
		}
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[四位生克]');
	if(jinkouData && jinkouData.relations && jinkouData.relations.length){
		// 四位生克 → GFM 表:主/关系/宾/断语(断语缺 → —)。
		const relRows = jinkouData.relations.map((r)=>[r.from, r.rel, r.to, r.text || '']);
		pushMdRows(lines, ['主', '关系', '宾', '断语'], relRows);
	}else{
		lines.push('无');
	}
	if(jinkouData && jinkouData.bihe && jinkouData.bihe.length){
		for(let i=0; i<jinkouData.bihe.length; i++){
			lines.push(jinkouData.bihe[i].text);
		}
	}
	lines.push('');

	lines.push('[应期]');
	if(jinkouData && jinkouData.yingQi){
		lines.push(`${jinkouData.yingQi.scope}：${jinkouData.yingQi.text}`);
		const yqm = jinkouData.yingQi.methods || [];
		for(let i=0; i<yqm.length; i++){
			lines.push(`${yqm[i].fa}（${yqm[i].when}）：${yqm[i].text}`);
		}
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[太岁月建]');
	if(jinkouData && jinkouData.nianYueRi && jinkouData.nianYueRi.length){
		// 太岁月建 → GFM 表:名/地支/入课/断语(未入课 → —)。
		const nyrRows = jinkouData.nianYueRi.map((it)=>[it.name, it.zhi, it.hit ? '入课' : '', it.text]);
		pushMdRows(lines, ['名', '地支', '入课', '断语'], nyrRows);
	}else{
		lines.push('无');
	}
	if(jinkouData && jinkouData.jishi && jinkouData.jishi.hit){
		lines.push(`忌时：${jinkouData.jishi.text}`);
	}
	lines.push('');

	lines.push('[地支关系]');
	if(jinkouData && jinkouData.branchRelations && jinkouData.branchRelations.length){
		for(let i=0; i<jinkouData.branchRelations.length; i++){
			const b = jinkouData.branchRelations[i];
			// [审计修] 补关系说明句 b.desc(右栏渲染有快照无)。
			lines.push(`${b.aLabel}${b.a} ${b.type} ${b.bLabel}${b.b}${b.desc ? `：${b.desc}` : ''}`);
		}
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[相关神煞]');
	if(jinkouData && jinkouData.relevantShensha && jinkouData.relevantShensha.length){
		for(let i=0; i<jinkouData.relevantShensha.length; i++){
			const it = jinkouData.relevantShensha[i];
			lines.push(`${it.position}·${it.name}：${it.desc || ''}`);
		}
	}else{
		lines.push('无');
	}
	lines.push('');

	appendJinKouExtendedSections(lines, jinkouData, runyear, xingbie, liureng, wuxing);
	return lines.join("\n").trim();
}
