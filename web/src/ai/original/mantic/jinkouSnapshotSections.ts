// @ts-nocheck
/** jinkouSnapshot 扩展分节与辅助格式函数（拆自 jinkouSnapshot.ts）。 */
import { JINKOU_SIXIANG_SHU_COLS, JINKOU_SIXIANG_WUXING_COLS } from "./jinkouDoc";
import { ZSList, zhangShengBranchOf } from "../../../platform/liureng/LRZhangSheng.js";

export function fmtValue(value){
	if(value === undefined || value === null || value === ''){
		return '无';
	}
	if(value instanceof Array){
		return value.join('、') || '无';
	}
	return `${value}`;
}

const MD_DASH = '—';

export function pushMdRows(lines, header, rows){
	lines.push(`| ${header.join(' | ')} |`);
	lines.push(`| ${header.map(()=>'---').join(' | ')} |`);
	rows.forEach((cells)=>{
		lines.push(`| ${cells.map((c)=>(c === undefined || c === null || c === '' ? MD_DASH : `${c}`)).join(' | ')} |`);
	});
}

function cleanKey(key){
	const txt = `${key || ''}`;
	const idx = txt.indexOf('(');
	if(idx >= 0){
		return txt.substring(0, idx);
	}
	return txt;
}

export function appendMapSection(lines, title, obj){
	lines.push(`[${title}]`);
	if(!obj || typeof obj !== 'object'){
		lines.push('无');
		lines.push('');
		return;
	}
	const keys = Object.keys(obj);
	if(keys.length === 0){
		lines.push('无');
		lines.push('');
		return;
	}
	for(let i=0; i<keys.length; i++){
		const key = keys[i];
		lines.push(`${cleanKey(key)}：${fmtValue(obj[key])}`);
	}
	lines.push('');
}

export function appendJinKouExtendedSections(lines, jinkouData, runyear, xingbie, liureng, wuxing){
	// 阴盘三层（仅盘式=阴盘时附段；阳盘不产此段 → 既有快照逐字零回归）。
	if(jinkouData && jinkouData.yinPan && jinkouData.yinPan.wangScore && jinkouData.yinPan.wangScore.length){
		const yp = jinkouData.yinPan;
		const qinBy = {};
		(yp.liuqin || []).forEach((it)=>{ qinBy[it.wei] = it.qin; });
		const shenBy = {};
		(yp.liushen || []).forEach((it)=>{ shenBy[it.wei] = it.name; });
		lines.push('[阴盘·六亲六神旺衰]');
		lines.push(`以日干 ${fmtValue(yp.self)}（${fmtValue(yp.selfElem)}）为我；${yp.scoreNote}`);
		lines.push('| 位 | 五行 | 六亲 | 六神 | 旺衰 | 分值 | 依据 |');
		lines.push('| --- | --- | --- | --- | --- | --- | --- |');
		yp.wangScore.forEach((s)=>{
			lines.push(`| ${s.wei} | ${fmtValue(s.elem)} | ${fmtValue(qinBy[s.wei])} | ${fmtValue(shenBy[s.wei])} | ${fmtValue(s.level)} | ${s.score > 0 ? `+${s.score}` : s.score} | ${s.detail.length ? s.detail.join('、') : '—'} |`);
		});
		lines.push('');
	}

	// 专题起式（仅左栏选定专题/测年月日/行年时附段；未选则整段不产 → 既有快照逐字零回归）。
	if(jinkouData && (jinkouData.topic || jinkouData.shiJian || jinkouData.xingNian)){
		lines.push('[专题起式]');
		const tp = jinkouData.topic;
		if(tp){
			lines.push(`专题：${fmtValue(tp.title)}——${fmtValue(tp.note)}`);
			if(tp.ready === false){
				lines.push(`待补：${fmtValue(tp.needText)}`);
			}else{
				if(tp.result){ lines.push(`结论：${tp.result}`); }
				if(tp.rows && tp.rows.length){
					lines.push('| 方位 | 将神 | 将名 | 将干 |');
					lines.push('| --- | --- | --- | --- |');
					tp.rows.forEach((r)=>{
						lines.push(`| ${r.fang} | ${fmtValue(r.jiangZi)} | ${fmtValue(r.jiangName)} | ${fmtValue(r.gan)} |`);
					});
				}
			}
		}
		const jue = jinkouData.topicJue;
		if(jue && jue.items && jue.items.length){
			lines.push(`断诀（${jue.kind}）：`);
			jue.items.forEach((it)=>{
				lines.push(`- ${it.wei}${it.zhi ? `·${it.zhi}` : ''}：${fmtValue(it.xiang)}`);
			});
			(jue.notes || []).forEach((n)=>{ lines.push(`- ${n}`); });
		}
		const sj = jinkouData.shiJian;
		if(sj){
			lines.push(`${sj.title}：月将加于 ${fmtValue(sj.addAt)}，数至 ${fmtValue(sj.diFen)}，得将神 ${fmtValue(sj.jiangZi)}（${fmtValue(sj.jiangName)}）；${sj.note}`);
		}
		const xn = jinkouData.xingNian;
		if(xn){
			lines.push(`金口诀行年（旬法）：${xn.gender}·${xn.age}岁 → 行年 ${xn.ganZhi}（${xn.zhi}）；生年 ${xn.birthGanZi} 属 ${xn.xunHead} 旬，一岁起 ${xn.startGanZi}。`);
			if(xn.ge){ lines.push(`- 灾福歌：${xn.ge}`); }
		}
		lines.push('');
	}

	// 四象所属图 / 四象五行图（右栏「用神」页有、快照此前全缺 → AI 看不到用户看的取象表）。
	if(jinkouData && jinkouData.sixiangShu && jinkouData.sixiangShu.length){
		lines.push('[四象所属]');
		lines.push(`| 位 | 干支 | ${JINKOU_SIXIANG_SHU_COLS.map((c)=>c.label).join(' | ')} |`);
		lines.push(`| --- | --- | ${JINKOU_SIXIANG_SHU_COLS.map(()=>'---').join(' | ')} |`);
		jinkouData.sixiangShu.forEach((r)=>{
			lines.push(`| ${r.label} | ${fmtValue(r.ganzhi)} | ${JINKOU_SIXIANG_SHU_COLS.map((c)=>fmtValue(r[c.key])).join(' | ')} |`);
		});
		lines.push('');
	}
	if(jinkouData && jinkouData.sixiangWuxing && jinkouData.sixiangWuxing.rows && jinkouData.sixiangWuxing.rows.length){
		const sw = jinkouData.sixiangWuxing;
		lines.push('[四象五行]');
		if(sw.mainElem){ lines.push(`主象：${fmtValue(sw.mainElem)}${sw.tianqiText ? `　${sw.tianqiText}` : ''}`); }
		lines.push(`| 位 | 五行 | ${JINKOU_SIXIANG_WUXING_COLS.map((c)=>c.label).join(' | ')} |`);
		lines.push(`| --- | --- | ${JINKOU_SIXIANG_WUXING_COLS.map(()=>'---').join(' | ')} |`);
		sw.rows.forEach((r)=>{
			lines.push(`| ${r.label}${r.kong ? '·空' : ''} | ${fmtValue(r.elem)} | ${JINKOU_SIXIANG_WUXING_COLS.map((c)=>fmtValue(r[c.key])).join(' | ')} |`);
		});
		lines.push('');
	}
	// 方位神煞（飞天五鬼 / 喜神）：右栏「神煞」页有。
	if(jinkouData && jinkouData.fangWeiShensha && jinkouData.fangWeiShensha.length){
		lines.push('[方位神煞]');
		jinkouData.fangWeiShensha.forEach((it)=>{
			lines.push(`${fmtValue(it.name)}：${fmtValue(it.fang)}${it.desc ? `——${it.desc}` : ''}`);
		});
		lines.push('');
	}
	// 合占扣题 + 课分内外：右栏「用神」页有。
	if(jinkouData && (jinkouData.hezhan || jinkouData.neiwai)){
		lines.push('[合占扣题与内外]');
		const hz = jinkouData.hezhan;
		if(hz){
			lines.push(`取用：${fmtValue(hz.usePosition)}　时段：${fmtValue(hz.timeLabel)}${hz.askLabel ? `　所问：${hz.askLabel}` : ''}`);
			// chain 是纯字符串数组（每条自带「取事：/时段：/取用：」前缀），不是对象。
			(hz.chain || []).forEach((c)=>{ if(`${c || ''}`.trim()){ lines.push(`- ${c}`); } });
		}
		const nw = jinkouData.neiwai;
		if(nw && nw.rows && nw.rows.length){
			lines.push(`课分内外：${nw.rows.map((r)=>`${r.side}·${r.label}${r.yong ? '(用)' : ''}=${fmtValue(r.content)}`).join('　')}`);
		}
		lines.push('');
	}
	// 二遁人元 / 次客法 / 移星换将：右栏「专题」页恒产出，AI 此前全看不到。
	if(jinkouData && (jinkouData.erDun || (jinkouData.cike && jinkouData.cike.length) || jinkouData.yiXing)){
		lines.push('[二遁与次客]');
		const ed = jinkouData.erDun;
		if(ed){
			lines.push(`二遁人元：原人元 ${fmtValue(ed.yuan)} → 二遁 ${fmtValue(ed.gan)}、三遁 ${fmtValue(ed.thirdGan)}；衣色 ${fmtValue(ed.se)}、住宅物象 ${fmtValue(ed.xiang)}。`);
		}
		(jinkouData.cike || []).forEach((c)=>{
			const extra = [
				c.guiName ? `次课贵神＝${c.guiName}` : '',
				c.altTimeZi ? `代时之支＝${c.altTimeZi.filter(Boolean).join('、')}` : '',
				c.altDayGan ? `换日干＝${c.altDayGan.filter(Boolean).join('、')}` : '',
				c.altDiFen ? `新地分＝${c.altDiFen}` : '',
				c.jiangZi ? `将神＝${c.jiangZi}` : '',
			].filter(Boolean).join('；');
			lines.push(`- ${fmtValue(c.method)}：${fmtValue(c.note)}${extra ? `（${extra}）` : ''}`);
		});
		const yx = jinkouData.yiXing;
		if(yx){ lines.push(`- 移星换将：${fmtValue(yx.note)}（前日干 ${fmtValue(yx.prevDayGan)}、后日干 ${fmtValue(yx.nextDayGan)}）`); }
		lines.push('');
	}

	lines.push('[贵神月将象意]');
	if(jinkouData && jinkouData.xiangyi){
		const gs = jinkouData.xiangyi.guishen;
		const yj = jinkouData.xiangyi.yuejiang;
		if(gs){ lines.push(`贵神·${gs.name}（${gs.shiti || ''}）：${gs.desc || ''}`); }
		if(yj){ lines.push(`将神·${yj.name}：${yj.desc || ''}`); }
		if(!gs && !yj){ lines.push('无'); }
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[分类用神]');
	if(jinkouData && jinkouData.categoryRules){
		const qc = jinkouData.categoryRules.filter((c)=>c.texts && c.texts.length);
		if(qc.length){
			for(let i=0; i<qc.length; i++){
				lines.push(`${qc[i].name}（用神：${qc[i].yongHint || ''}）`);
				for(let j=0; j<qc[i].texts.length; j++){
					lines.push(`- ${qc[i].texts[j]}`);
				}
			}
		}else{
			lines.push('细则完善中');
		}
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[行年]');
	if(runyear){
		lines.push(`行年干支：${fmtValue(runyear.year)}`);
		lines.push(`年龄：${fmtValue(runyear.age)}岁`);
		lines.push(`性别：${xingbie}`);
	}else{
		lines.push('无');
	}
	lines.push('');

	appendMapSection(lines, '旬日', liureng ? liureng.xun : null);
	appendMapSection(lines, '旺衰', liureng ? liureng.season : null);
	appendMapSection(lines, '基础神煞', liureng ? liureng.gods : null);
	appendMapSection(lines, '干煞', liureng ? liureng.godsGan : null);
	appendMapSection(lines, '月煞', liureng ? liureng.godsMonth : null);
	appendMapSection(lines, '支煞', liureng ? liureng.godsZi : null);
	appendMapSection(lines, '岁煞', liureng && liureng.godsYear ? liureng.godsYear.taisui1 : null);

	lines.push('[十二长生]');
	if(wuxing){
		// 十二长生 → GFM 表:阶段/地支。土之长生随流派(申/寅),故优先取引擎 phaseTable,
		// 缺省回落共用 wxphase(=默认水土同宫,既有快照逐字零回归)。
		const zsPhase = jinkouData && jinkouData.phaseTable ? jinkouData.phaseTable : null;
		const zsRows = ZSList.map((item)=>[item, fmtValue((zsPhase && zsPhase[item]) || zhangShengBranchOf(wuxing, item))]);
		pushMdRows(lines, ['阶段', '地支'], zsRows);
	}else{
		lines.push('无');
	}

	// [YA v42] A 类硬缺:分析 tab「数理 · 太玄数」(renderTaixuan)显示了却不入快照。
	// 取数与 UI 同源(jinkouData.taixuan,行文案同 renderTaixuan 的 value 拼法);无数据不产段。
	const jkTaixuan = jinkouData && jinkouData.taixuan && jinkouData.taixuan.length ? jinkouData.taixuan : [];
	if(jkTaixuan.length){
		lines.push('');
		lines.push('[数理]');
		for(let i=0; i<jkTaixuan.length; i++){
			const t = jkTaixuan[i];
			lines.push(`${t.label}：${t.tokens || '—'}　太玄数 ${t.num}`);
		}
	}
}
