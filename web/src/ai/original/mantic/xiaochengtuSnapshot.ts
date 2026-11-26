/**
 * 星阙原版「小成图」AI 快照（逐字抽取，非改写）。
 *
 * 原版来源（相对 astrostudyui/src）：components/xiaochengtu/XiaoChengTuMain.js
 *   :59-60   段表注释（ask/qigua/butu/tuidao/sixiang/yingqi/stock）
 *   :61-135  buildXiaoChengTuSnapshotText（pan, qi, opts；纯文本组装）
 *   :137-150 buildXiaoChengTuSnapshotForCase（无头重算：卦为冻结值，只 buildPan 后复用上面）
 * 原版文件 sha256（raw 字节）：63F9FC431E3F31C68EF73E62CCFA7089D8476AE04B93843691A230A0F9F517AB
 * 落库处（原版）：XiaoChengTuMain.js:182-183 / :311-312（saveModuleAISnapshot('xiaochengtu', t, meta)）
 *
 * 归一化声明（0 处语义变更）：
 *   1. 原版依赖 core/xiaochengtuPan 与 core/xiaochengtuConst；本仓已有逐字随包件
 *      platform/xiaochengtu/{xiaochengtuPan.js,xiaochengtuConst.js}（批次 6，含 tests/xiaochengtu-original-source-parity.test.ts），
 *      此处经其稳定门面 platform/xiaochengtu/adapter 取用同名符号（一一对应，无副本）。
 *   2. 原版模块级常量 LUOSHU_ROWS（XiaoChengTuMain.js:25）由 adapter 同名导出提供。
 *   3. JS→TS：@ts-nocheck，函数体/注释/空行逐字节照抄；仅 import 行改写。
 *
 * 取数层替换事实登记：原版取 this.getPan()/this.state.qi/this.state.settings + buildQiKeTimeLines(activeFields())；
 *   本仓 renderers/XiaoChengTuPanel.tsx 用同一本地引擎 buildXiaoChengTuView 产出的真实 pan/qi/yongGong/piKoujing/askEvent/kline 传入。
 *   本面板无「占时」输入（小成图起卦不吃占时；原版注释亦明示），timeLines 恒为 []——
 *   [起卦] 段只出本卦/之卦/动爻与起卦步骤，不伪造时刻行。
 * 严禁造假：无 pan/qi → 返回 ''（面板不落库）；文本只来自真实盘面字段与随包古籍常量。
 */
// @ts-nocheck
import { LUOSHU_ROWS, klineOpt } from "../../../platform/xiaochengtu/adapter";
import {
  DI_PAN, GONG_INFO, ZHONG_GONG_NOTE, SI_XIANG_BASE, PI_KOUJING_LABEL,
} from "../../../platform/xiaochengtu/xiaochengtuConst.js";
import {
  buildPan, tuiDao, zhengTuiText, shuZhan, siXiangOfHex, sanFen, liangFen, yingQiTui,
  fuDu, zhangDie, klineYongGong,
} from "../../../platform/xiaochengtu/xiaochengtuPan.js";

// ── 原版 components/xiaochengtu/XiaoChengTuMain.js:59-150（逐字节） ──
// AI 段表(与 AI 导出段表逐字一致的段头真值):
// ask/qigua/butu/tuidao/sixiang/yingqi/stock(stock 仅股市模式出)。
export function buildXiaoChengTuSnapshotText(pan, qi, opts){
	if(!pan || !qi){ return ''; }
	const o = opts || {};
	const g0 = Number(o.yongGong) || 1;
	const out = [];
	out.push('[问事]');
	out.push(o.askEvent ? `所问:${o.askEvent}` : '(未录问事)');
	out.push('');
	out.push('[起卦]');
	((o.timeLines) || []).forEach((l)=>out.push(l));
	out.push(`本卦:${qi.ben.name};之卦:${qi.zhi.name};动爻:${(qi.dongYaos || []).join('、') || '无'}`);
	(qi.steps || []).forEach((s)=>{ out.push(`${s.label}:${s.detail} → ${s.value}`); });
	out.push('');
	out.push('[佈局]');
	LUOSHU_ROWS.forEach((row)=>{
		out.push(row.map((g)=>(g === 5 ? '五(中)' : `${g}${pan.tianPan[g] || '—'}`)).join(' | '));
	});
	out.push(ZHONG_GONG_NOTE);
	out.push('');
	out.push('[推导]');
	// [X1·P2-27] 九宫八方各有所主:用宫宫主事项入快照(GONG_INFO 判读依据此前零消费)。
	if(GONG_INFO[g0]){ out.push(`用宫所主:${g0}宫${GONG_INFO[g0].gua}(${GONG_INFO[g0].fangwei}·${GONG_INFO[g0].yue}),宫主${GONG_INFO[g0].zhu}`); }
	const td = tuiDao(pan, g0);
	if(td){
		out.push(`用宫 ${g0}(${DI_PAN[g0]}):${zhengTuiText(td)}`);
		if(td.pang){ out.push(`伏位旁推:${zhengTuiText(td.pang) || '—'}`); }
	}else{ out.push('用宫非法,不可推导。'); }
	out.push('');
	out.push('[四象]');
	// 「闢」一象之辞两传本相反,随口径(默认正传=乙本原文);升降与情伪一并入判读。
	const kj = o.piKoujing === 'yiwen' ? 'yiwen' : 'zheng';
	const sxB = siXiangOfHex(qi.ben, kj);
	const sxZ = siXiangOfHex(qi.zhi, kj);
	const sxLine = (tag, name, s)=>`${tag}${name}:${s.type}(${SI_XIANG_BASE[s.type] || ''}·${s.yi};上${s.sheng.up}下${s.sheng.lo};${s.dePei ? '得配' : '失配'}为${s.qingWei}:${s.ci})`;
	if(sxB){ out.push(sxLine('本卦', qi.ben.name, sxB)); }
	if(sxZ){ out.push(sxLine('之卦', qi.zhi.name, sxZ)); }
	out.push(`闢卦细判口径:${PI_KOUJING_LABEL[kj]}`);
	out.push('');
	out.push('[应期]');
	const sz = shuZhan(pan, g0);
	if(sz && sz.sum != null){ out.push(`数占:正推链宫数相加 = ${sz.sum}(问数以数应)`); }
	else if(sz && sz.fuWei){ out.push('伏位不动,数占无链和;参旁推。'); }
	else{ out.push('—'); }
	// 通用应期:三分法(旬)/两分法(半月),应期卦取用宫天盘卦(与股市幅度/涨跌分治)。
	const ygGua = pan.tianPan[g0];
	const sf = ygGua ? sanFen(ygGua) : null;
	const lf = ygGua ? liangFen(ygGua) : null;
	if(sf){ out.push(`三分定旬:用宫得${ygGua}卦 → ${sf.xun}旬`); }
	if(lf){ out.push(`两分定半月(升降):用宫得${ygGua}卦 → ${lf.ban}月(${lf.yy})`); }
	// [XCT-2] 应期推演链(系古籍载例归纳:正推得日卦→三分定旬→旁推得月卦→两分定支→定月)。
	const yq = yingQiTui(pan, g0);
	if(yq && yq.summary){
		out.push(`应期推演(系载例归纳):${yq.summary}`);
		(yq.steps || []).forEach((s)=>{ out.push(`  ${s.label}:${s.text}`); });
	}
	if(qi.mode === 'stock'){
		out.push('');
		out.push('[股市]');
		// [X1·P2-28] 研判法则接线(YAN_PAN_RULES 此前零消费):开盘=用宫天盘卦、收盘=正推末卦,各以两分/三分断之。
		const openGua = pan.tianPan[g0];
		const tdS = tuiDao(pan, g0);
		const closeGua = tdS && !tdS.fuWei && tdS.steps && tdS.steps.length ? tdS.steps[tdS.steps.length - 1].tianGua : (tdS && tdS.pang ? tdS.pang.gua : openGua);
		if(openGua){ out.push(`研判·开盘:用宫天盘${openGua} → ${zhangDie(openGua) || '—'}(幅度${(fuDu(openGua) || {}).fudu || '—'})`); }
		if(closeGua){ out.push(`研判·收盘:正推末卦${closeGua} → ${zhangDie(closeGua) || '—'}(幅度${(fuDu(closeGua) || {}).fudu || '—'})`); }
		const fd = fuDu(qi.ben.up);
		const zd = zhangDie(qi.ben.up);
		if(fd){ out.push(`幅度三分:${fd.gua} 主爻位 ${fd.zhuYao} · 幅度${fd.fudu}`); }
		if(zd){ out.push(`涨跌两分:上卦${qi.ben.up} → ${zd}`); }
		if(o.kline && o.kline.body){
			const ky = klineYongGong(o.kline);
			out.push(ky ? `K线定用宫:${ky.key} → ${ky.gua}宫(${ky.gong})` : 'K线十字星判空,不定用宫。');
		}
	}
	return out.join('\n').trim();
}

/** 无头重算(AI 挂载;卦=冻结值只自 payload 取,绝不重起)。 */
export function buildXiaoChengTuSnapshotForCase(payload, opts){
	try{
		const p = payload && typeof payload === 'object' ? payload : {};
		if(!p.qi || !p.qi.ben){ return ''; }
		const pan = buildPan(p.qi);
		if(!pan){ return ''; }
		const text = buildXiaoChengTuSnapshotText(pan, p.qi, { ...(p.options || {}), ...(opts || {}), askEvent: p.askEvent || '' });
		// [Q-212/T-156 ③] 起课时间挂载补算的卦:首行如实说明起法(年支序+农历月+日为上数、加时支序为下数的两数式;天地数纳甲、无动爻),
		// 页面五种起法无此法,亦非梅花时间卦;已存卦(payload.qi 来自页面)不加此行。
		const head = p.qiSource === 'timepoint' ? '起法说明：本卦为挂载补算——按起课时间「年支序＋农历月＋日」为上数、加时支序为下数的两数式起卦（天地数纳甲、无动爻），不是页面起法，也不是梅花时间卦。\n' : '';
		return text ? head + text : text;
	}catch(e){ return ''; }
}