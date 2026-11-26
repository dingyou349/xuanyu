/**
 * 星阙原版「小六壬」AI 快照（逐字抽取，非改写）。
 *
 * 原版来源（相对 astrostudyui/src）：components/xiaoliuren/XiaoLiuRenMain.js
 *   :29-30   段表注释（ask/qike/sanchuan/shengke/jiushen/huajie）
 *   :31-79   buildXiaoLiuRenSnapshotText（ke, askEvent, snapOpts）
 *   :81-93   buildXiaoLiuRenSnapshotForCase（无头重算；课为冻结值只自 payload 取）
 * 原版文件 sha256（raw 字节）：F2CC995E216B913E65BD7A6B089E7E8646E46CE3F469320C4739BED4EC18E0DE
 * 落库处（原版）：XiaoLiuRenMain.js:141-142 / :258-260（saveModuleAISnapshot('xiaoliuren', t, meta)）
 *
 * 归一化声明（0 处语义变更）：
 *   1. 原版 builder 依赖 core/xiaoliurenKe.teLi 与 core/xiaoliurenConst 的
 *      DAO_NINE/DAO_RING/MAIN_RING/DAO_YI/STAGE_ROLES/ACROSS_NOTE/BING_FU_DISCREPANCY_NOTE；
 *      两者已逐字随包于本目录 xiaoliuren/（各自头注带原版 sha256）。
 *   2. JS→TS：@ts-nocheck，函数体/注释/空行逐字节照抄；仅 import 行改写。
 *
 * 取数层替换事实登记：
 *   原版 ke 来自页面本地 qiKe({m,d,h,school})（冻结值），snapOpts.timeLines 来自页面 SpaceTimePanel，
 *   numsFrom 由三数输入方式（占时/手录）标记。本仓 renderers/OtherDivinationSourcePanel.tsx 的起课
 *   由 Rust 原生端点 cnyibu/interpretation-history（family=xiaoliuren, method=qiKe）真实计算：
 *   - 三传 chuan 与 analysis（stages/pairs/teLi/baiJie/across）直接取该真实回包；
 *   - nums 取用户输入的三数（同一冻结输入），school 取同一次请求的流派；
 *   - 本面板无占时时刻控件（三数手录起课），timeLines 恒为 []，numsFrom 记为 'manual'。
 *   非原生环境（!isTauri）面板整体不取数 → 不落库。
 * 严禁造假：chuan 缺失或非 3 传 → builder 返回 ''（面板不写、不覆盖旧值）。
 */
// @ts-nocheck
import { teLi } from "./xiaoliuren/xiaoliurenKe.js";
import {
  DAO_NINE, DAO_RING, MAIN_RING, DAO_YI, STAGE_ROLES, ACROSS_NOTE, BING_FU_DISCREPANCY_NOTE,
} from "./xiaoliuren/xiaoliurenConst.js";

// ── 原版 components/xiaoliuren/XiaoLiuRenMain.js:29-93（逐字节） ──
// AI 段表(与 AI 导出段表逐字一致的段头真值):
// ask/qike/sanchuan/shengke/jiushen/huajie。主流六宫无五行生克(shengke 段如实标注)。
export function buildXiaoLiuRenSnapshotText(ke, askEvent, snapOpts){
	if(!ke || !Array.isArray(ke.chuan)){ return ''; }
	const a = ke.analysis || {};
	const out = [];
	out.push('[问事]');
	out.push(askEvent ? `所问:${askEvent}` : '(未录问事)');
	out.push('');
	out.push('[起课]');
	((snapOpts && snapOpts.timeLines) || []).forEach((l)=>out.push(l));
	// [Q-208/T-167] 三数来源必须留痕:同一组三数既可由占时农历月日时得,也可全手录 —— 快照不标,
	// AI 与载档后的人都无从分辨(存档也另带 numsFrom,载回不丢)。缺 numsFrom 的旧档不标,不臆断。
	const numsFrom = snapOpts && snapOpts.numsFrom;
	const fromTxt = numsFrom === 'time' ? ',取自占时' : (numsFrom === 'manual' ? ',手录' : '');
	out.push(`流派:${ke.school === 'dao' ? '道门九宫' : '主流六宫'};三数:${(ke.nums || []).join('、')}(月/日/时${fromTxt},作一顺数自大安起)`);
	out.push('');
	out.push('[三传]');
	ke.chuan.forEach((c, i)=>{
		const nine = DAO_NINE[c];
		const extra = ke.school === 'dao' && nine ? `(${nine.gua}${nine.wuxing})` : '';
		out.push(`第${['一', '二', '三'][i]}传 ${c}${extra} —— ${STAGE_ROLES[i]}`);
	});
	out.push('');
	out.push('[生克]');
	if(ke.school !== 'dao'){
		out.push('主流六宫不调取五行生克(判读以各宫吉凶直断)。');
	}else if((a.pairs || []).length){
		a.pairs.forEach((p)=>{ out.push(`${p.relText} → ${p.duan || p.rel}`); });
		if(a.across && !(snapOpts && snapOpts.showOneThree === false)){ out.push(`一↔三:${a.across.rel}(${ACROSS_NOTE})`); }
	}else{
		out.push('相邻两传无生克(比和或无关)。');
	}
	out.push('');
	out.push('[九神]');
	const ring = ke.school === 'dao' ? DAO_RING : MAIN_RING;
	ring.forEach((n)=>{
		const nine = DAO_NINE[n];
		const yi = DAO_YI[n];
		out.push(`${n}${ke.school === 'dao' && nine ? `(${nine.gua}${nine.wuxing})` : ''}:${yi || '—'}`);
	});
	if(ke.school === 'dao'){ out.push(BING_FU_DISCREPANCY_NOTE); }
	out.push('');
	out.push('[化解]');
	const bj = (a.baiJie || []);
	if(bj.length){ bj.forEach((b)=>{ out.push(`${b.victim}被${b.aggressor}克 → 拜${b.bai}化解`); }); }
	else{ out.push('本课无被克之传,无需拜解。'); }
	const tl = teLi(ke.chuan);
	if(tl.length){ out.push(...tl.map((t)=>`特例:${t.text}`)); }
	return out.join('\n').trim();
}

/** 无头重算(AI 挂载「按设置重算」;课为冻结值只自 payload 取,绝不按时重起)。 */
export function buildXiaoLiuRenSnapshotForCase(payload, opts){
	try{
		const p = payload && typeof payload === 'object' ? payload : {};
		const nums = p.nums;
		if(!Array.isArray(nums) || nums.length !== 3){ return ''; }
		const school = (opts && opts.school) || (p.options && p.options.school) || 'main';
		const ke = qiKe({ m: nums[0], d: nums[1], h: nums[2], school });
		const showOneThree = (opts && opts.showOneThree != null) ? opts.showOneThree
			: ((p.options && p.options.showOneThree != null) ? p.options.showOneThree : true);
		return ke ? buildXiaoLiuRenSnapshotText(ke, p.askEvent || '', { showOneThree }) : '';
	}catch(e){ return ''; }
}