// Shared by the Liqi workbench and the local headless tool.
import { xuankong } from './xuankong.js';
import { xuankongLiufa } from './xuankongLiufa.js';
import { mingli } from './mingli.js';
import { sanhe } from './sanhe.js';
import { zibai } from './zibai.js';
import { qiankun } from './qiankun.js';
import { bazhai } from './bazhai.js';
import { jinsuo } from './jinsuo.js';
import { fuxing } from './fuxing.js';
import { jingyin } from './jingyin.js';
import { dagua } from './dagua.js';
import { xingshi } from './xingshi.js';
import { yearGods, dayCourse, zaoMing } from './zeri.js';
import { LUOPAN_TYPES, LUOPAN_TYPE_NOTE, LUOPAN_PARTS, TIANXING_JI, TIANXING_BAGUI, TIANXING_NOTE,
  TIANXING_BAGUI_USE, DIMU9_STARS, DIMU9_NOTE, HUANGQUAN_PAN_NOTE, JIEQI_NOTE, YIPAN_CONTENT,
  YAO384_NOTE, XIA_LUOPAN_NEI, XIA_LUOPAN_WAI, XIA_LUOPAN_NOTE, LUOPAN_USE_RULES, PAI_NEEDLE_USE } from './fengshuiLuopanData.js';
import { fenjinPick, chuanshanPick, jianCheck, magneticWizard, panxiangWizard,
  LIXIANG_STEPS, LIXIANG_TIYONG, XIANG_IMPORTANCE, JIAN_RULES, JIAN_DEG_RULES } from './luopanTools.js';
import { DECLINATION_CITY_COUNT } from './fengshuiDeclinationData.js';
import { LUOPAN_DEFAULT_LAYERS, NEEDLE_USE, SHAN_24, XIU28_RING, GONG_NAME as GONG_NAME_MAP } from './fengshuiData.js';
import { shanAtDeg, chuanshanAt, toudiAt, fenjinAt, gua64AtDeg, najiaYinYang } from './liqiCore.js';
import { implOf } from './liqi/registry.js';

export const FROM_OPTS = [{ value: 'xiang', label: '向卦' }, { value: 'zuo', label: '坐卦' }, { value: 'shuikou', label: '水口对宫' }];
export const NUM_GUA = { 1: '坎', 2: '坤', 3: '震', 4: '巽', 6: '乾', 7: '兑', 8: '艮', 9: '离' };

export function liqiDefaultState(now = new Date()) {
	const year = now.getFullYear();
	return {
		xiangShan: '午',
		yun: 9,
		year,
		zuoGua: '坎',
		ming: { year: null, isMale: true },
		shuiKou: '戌',
		waterFlow: 'leftToRight',
		sectors: {},
		waters: {},
		jian: false,
		tiVariant: 'shen',
		month: 0,
		zhaiMode: 'zhai',
		sanheDeep: { xiangFaType: '', zuoDeg: '', boshaVariant: 'shuangshan', zuoShanForBosha: '子', laiLong: '' },
		sands: {},
		bazhaiDeep: { doorGua: '', mainGua: '', stoveGua: '', zhaiType: 'jing', faMai: 'zuoshan', lunMing: true },
		xkDeep: { deg: '', yinYangZhai: 'yang', school: 'shen', jianBoundary: 3, wuHuangSplit: 'xiagua', shousha: {} },
		zbDate: { m: '', d: '', hour: '' },
		fx: { benGua: '坎', qiFrom: 'xiang' },
		fxWaters: {},
		jy: { long: '乾', xiang: '甲', water: '坤' },
		dg: { lower: '乾', upper: '乾', yunScheme: 'struct', xiangYun: '', zuoYun: '', deg: '',
		showDeep: false, longLower: '', longUpper: '', chouYao: 0 },
		xs: {
		longSheng: true, longStar: '', boHuan: false, guoXiaGood: false,
		xueType: '', dingXue: '', zhengXue: [], daoZhang: '',
		shaYouQing: null, guiSha: [], xiongSha: [],
		shuiCheng: '', laiShuiKai: false, quShuiGuan: false, xiangChaoJi: false, xiangChongSha: false,
	},
		zr: { year: year, zuoShan: '子', m: '', d: '', laiLong: '', zhuYear: '', zhuMale: true,
		showDeep: false, yongShi: '', hourGanZhi: '', zibaiA: 0, zibaiB: 0, chongFuStar: 0, chongFuGong: 0, dongCombo: '', yun: 9 },
		jsDeep: { yun: 9, year: year, gran: 'gong8' },
		jsShans: {},
		jsXings: {},
		lf: { yun: 9, zuoShan: '子', xiangShan: '午', year: year },
		ml: { mingYear: null, isMale: true, zhaiZuoGua: '坎' },
		lp: { deg: 0, zuoShan: '子', xiangShan: '午', layers: LUOPAN_DEFAULT_LAYERS,
		panType: 'zonghe', jianShan: '', jianDeg: 0, jianSchool: 'xuankong',
		city: '', trueDeg: '', decSource: 'book',
		isDanyuan: false, hasWater: null, hasMingtang: null, mingtangDominant: null,
		fourSidesSimilar: null, innerOuterMatch: null, outerStrong: null },
		regStates: {},
	};
}

export function computeLiqi(school, state, { geo = null } = {}) {
	const { regStates, xiangShan, yun, year, month, jian, tiVariant, zuoGua, ming, shuiKou, waterFlow, sectors, waters, zhaiMode, sanheDeep, sands, bazhaiDeep, xkDeep, zbDate, fx, fxWaters, jy, dg, xs, zr, jsDeep, jsShans, jsXings, lf, ml, lp } = { ...liqiDefaultState(), ...state };
	const impl = implOf(school);
	if (impl) { return impl.compute({ ...impl.defaults, ...(regStates[school] || {}) }, { geo }); }
	switch (school) {
		case 'xuankong': return xuankong(yun, xiangShan, { year, month: month || undefined, jian, tiVariant, deg: xkDeep.deg, yinYangZhai: xkDeep.yinYangZhai, school: xkDeep.school, jianBoundary: xkDeep.jianBoundary, wuHuangSplit: xkDeep.wuHuangSplit, shousha: xkDeep.shousha });
		case 'sanhe': return sanhe({ shuiKou, waterFlow, xiangFaType: sanheDeep.xiangFaType, zuoDeg: sanheDeep.zuoDeg, sands,
			boshaVariant: sanheDeep.boshaVariant, zuoShanForBosha: sanheDeep.zuoShanForBosha, laiLong: sanheDeep.laiLong });
		case 'zibai': return zibai({ year, month: month || undefined, date: (zbDate.m && zbDate.d) ? { y: year, m: +zbDate.m, d: +zbDate.d, hour: zbDate.hour !== '' ? +zbDate.hour : undefined } : undefined });
		case 'qiankun': return qiankun({ zuoGua, waters });
		case 'bazhai': return bazhai({ zuoGua, ming, mode: zhaiMode, doorGua: bazhaiDeep.doorGua || undefined, mainGua: bazhaiDeep.mainGua || undefined, stoveGua: bazhaiDeep.stoveGua || undefined, zhaiType: bazhaiDeep.zhaiType,
			faMai: bazhaiDeep.faMai, lunMing: bazhaiDeep.lunMing, yun });
		case 'jinsuo': return jinsuo({ sectors, yun: jsDeep.yun, year: jsDeep.year,
			shans: jsDeep.gran === 'shan24' ? jsShans : null, xings: jsXings });
		case 'fuxing': return fuxing({ benGua: fx.benGua, qiFrom: fx.qiFrom, waters: fxWaters });
		case 'jingyin': return jingyin(jy);
		case 'dagua': return dagua({ xiangLower: dg.lower, xiangUpper: dg.upper, yun, yunScheme: dg.yunScheme, xiangYunInput: dg.xiangYun, zuoYunInput: dg.zuoYun, deg: dg.deg,
			showDeep: dg.showDeep, longLower: dg.longLower, longUpper: dg.longUpper, chouYao: dg.chouYao, year });
		case 'xingshi': return xingshi(xs);
		// [Q-215/T-169] 月/日两框非空即渲染期取数:月 0/13、日 32(含键入「03」的首个「0」)使日期库抛错且无 try → 整页错误卡。
		// 改:月日在 1~12 / 1~31 内才起日课,否则视为未填;并包 try(同类紫白已包)。
		case 'zeri': { const _m = +zr.m, _d = +zr.d; const _ok = !!zr.m && !!zr.d && Number.isInteger(_m) && Number.isInteger(_d) && _m >= 1 && _m <= 12 && _d >= 1 && _d <= 31;
			let _course = null, _zm = null;
			if(_ok){ try{ _course = dayCourse(zr.year, _m, _d); }catch(e){ _course = null; } }
			if(_ok){ try{ _zm = zaoMing({ zuoShan: zr.zuoShan, y: zr.year, m: _m, d: _d,
				laiLong: zr.laiLong || undefined, zhuMing: zr.zhuYear ? { year: +zr.zhuYear, isMale: zr.zhuMale } : undefined,
				showDeep: zr.showDeep, yongShi: zr.yongShi, hourGanZhi: zr.hourGanZhi, yun: zr.yun,
				zibaiA: zr.zibaiA, zibaiB: zr.zibaiB, chongFuStar: zr.chongFuStar, chongFuGong: zr.chongFuGong, dongCombo: zr.dongCombo }); }catch(e){ _zm = null; } }
			const _yg = yearGods(zr.year);
			return { available: true, isZeri: true, yg: _yg, course: _course, zaoming: _zm, zuoShan: zr.zuoShan, zuoShanCheck: zuoShanYearCheck(zr.zuoShan, _yg) }; }
		case 'liufa': return xuankongLiufa({ yun: lf.yun, zuoShan: lf.zuoShan, xiangShan: lf.xiangShan, year: lf.year });
		case 'mingli': return mingli({ mingYear: ml.mingYear, isMale: ml.isMale, zhaiZuoGua: ml.zhaiZuoGua });
		case 'luopan': return luopanReading(lp);
		default: return null;
	}
}

// 综合罗经：当前度数的逐层读数（正针/中针/缝针三针 + 线法三层 + 64卦 + 28宿 + 卦宫元龙）。
//   中针较正针退半山 → 该度在中针环读到的山 = shanAtDeg(deg + 7.5)；缝针进半山 → shanAtDeg(deg − 7.5)。
export function luopanReading(lp) {   // [Q-456] 具名导出供快照单测(页面调用不变)
	const d = ((Number(lp.deg) % 360) + 360) % 360;
	const zheng = shanAtDeg(d);
	const meta = SHAN_24[zheng] || [];
	const xiu = XIU28_RING.find((c)=>((d - c.deg0) % 360 + 360) % 360 < (((c.deg1 - c.deg0) % 360 + 360) % 360 || 360)) || null;
	return {
		available: true, isLuopan: true, deg: d, layers: lp.layers, zuoShan: lp.zuoShan, xiangShan: lp.xiangShan,
		needles: [
			{ key: 'zheng', name: '地盘正针', shan: zheng, use: NEEDLE_USE.zheng, offset: 0 },
			{ key: 'ren', name: '人盘中针', shan: shanAtDeg(d + 7.5), use: NEEDLE_USE.ren, offset: -7.5 },
			{ key: 'feng', name: '天盘缝针', shan: shanAtDeg(d - 7.5), use: NEEDLE_USE.feng, offset: 7.5 },
		],
		chuanshan: chuanshanAt(d), toudi: toudiAt(d), fenjin: fenjinAt(d), gua64: gua64AtDeg(d),
		xiu: xiu ? { name: xiu.label, xiang: xiu.xiang, jx: xiu.jx } : null,
		gong: meta[0] || null, gongName: meta[0] ? GONG_NAME_MAP[meta[0]] : null,
		yuanlong: meta[1] || null, yinyang: meta[2] === 1 ? '阳' : (meta[2] === -1 ? '阴' : null),
		jingYinYang: najiaYinYang(zheng),
		// ── 罗盘升级（additive）──────────────────────────────────────────
		//  盘式决定层集：三元盘（蒋盘）明载「没有人盘中针廿四山和天盘缝针廿四山，
		//    也没有七十二龙、一百二十龙、六十龙分金」——切档时这些层必须真的消失。
		panType: lp.panType || 'zonghe',
		panTypeMeta: LUOPAN_TYPES.find((t)=>t.key === (lp.panType || 'zonghe')) || null,
		panTypeNote: LUOPAN_TYPE_NOTE, parts: LUOPAN_PARTS,
		effLayers: (()=>{
			const t = LUOPAN_TYPES.find((x)=>x.key === (lp.panType || 'zonghe'));
			const want = lp.layers || [];
			if (!t || t.has == null) { return want; }
			return want.filter((k)=>t.not.indexOf(k) < 0);
		})(),
		droppedLayers: (()=>{
			const t = LUOPAN_TYPES.find((x)=>x.key === (lp.panType || 'zonghe'));
			if (!t || t.has == null) { return []; }
			return (lp.layers || []).filter((k)=>t.not.indexOf(k) >= 0);
		})(),
		fenjinPick: fenjinPick(zheng), chuanshanPick: chuanshanPick(zheng),
		jian: (lp.jianShan && SHAN_24[lp.jianShan])
			? jianCheck(lp.zuoShan, lp.jianShan, lp.jianDeg, lp.jianSchool) : null,
		magnetic: (lp.trueDeg !== '' && lp.trueDeg != null)
			? magneticWizard({ trueDeg: lp.trueDeg, city: lp.city, source: lp.decSource }) : null,
		panxiang: panxiangWizard({
			isDanyuan: lp.isDanyuan, hasWater: lp.hasWater, hasMingtang: lp.hasMingtang,
			mingtangDominant: lp.mingtangDominant, fourSidesSimilar: lp.fourSidesSimilar,
			innerOuterMatch: lp.innerOuterMatch, outerStrong: lp.outerStrong }),
		lixiang: { steps: LIXIANG_STEPS, tiyong: LIXIANG_TIYONG, importance: XIANG_IMPORTANCE,
			jianRules: JIAN_RULES, jianDegRules: JIAN_DEG_RULES },
		tianxing: { ji: TIANXING_JI, baGui: TIANXING_BAGUI, note: TIANXING_NOTE, use: TIANXING_BAGUI_USE },
		dimu9: { stars: DIMU9_STARS, note: DIMU9_NOTE },
		huangquanNote: HUANGQUAN_PAN_NOTE, jieqiNote: JIEQI_NOTE,
		yipan: YIPAN_CONTENT, yao384Note: YAO384_NOTE,
		xiaLuopan: { nei: XIA_LUOPAN_NEI, wai: XIA_LUOPAN_WAI, note: XIA_LUOPAN_NOTE },
		useRules: LUOPAN_USE_RULES, paiNeedle: PAI_NEEDLE_USE,
		cityCount: DECLINATION_CITY_COUNT,
	};
}

// [Q-223/T-187·FT-24③] 择日「坐山·本年可动否」:按年神即时判(不依赖月日),面板卡与快照同源。
export function zuoShanYearCheck(zuoShan, yg) {
	const meta = SHAN_24[zuoShan] || [];
	const g = meta[0];
	if (!g || !yg) { return null; }
	const hits = [];
	if (yg.suipo && yg.suipo.gong === g) { hits.push('犯岁破（大凶忌动）'); }
	if (yg.taisui && yg.taisui.gong === g) { hits.push('坐太岁（可向不宜坐犯）'); }
	if (((yg.sansha && yg.sansha.list) || []).some((s)=>s.gong === g)) { hits.push(`犯三煞（${yg.sansha.ju}）`); }
	if (yg.wuHuang && yg.wuHuang.gong === g) { hits.push('年五黄飞临（忌动土）'); }
	return { gong: g, gongName: GONG_NAME_MAP[g] || '—', hits, text: hits.length ? hits.join('；') : '不犯岁破/太岁/三煞/年五黄' };
}

// AI 快照文本（各派）。
//  段头【风水·派名】在此单点统一冠：registry 派只回正文行（自带段头会产双段头、被导出段过滤器切坏）。
export function buildSnapshot(school, r) {   // [Q-456] 具名导出供快照单测(页面调用不变)
	const L = [`【风水·${SCHOOL_CN[school] || school}】`];
	const impl = implOf(school);
	if (impl) { return L.concat(impl.snapshotLines(r)).join('\n'); }
	if (school === 'xuankong') {
		L.push(`坐${r.zuoShan}向${r.xiangShan} ${r.yun}运 · ${r.method}${r.jian ? `(${r.tiVariant})` : ''} · 格局：${r.ge}`);
		L.push(`取用：门派${r.school ? r.school.name : '—'} · 替星${r.tiVariant} · 兼向度界出中${r.jianBoundary}° · 五黄${r.wuHuangSplit === 'liangyuan' ? '两元八运' : '下卦运'}`
			+ (r.wuHuang ? ` · ${r.wuHuang.text}` : ''));
		if (r.jianInfo) { L.push(`兼向：${r.jianInfo.mode}`); }
		L.push(`零正：正神${r.zhengShen.name}/零神${r.lingShen.name} · ${r.yinYangZhai === 'yin' ? '阴宅' : '阳宅'}`);
		if (r.gate && r.gate.available && r.gate.zheng) { L.push(`城门：正城门${r.gate.zheng.name}${r.gate.fu ? `、副${r.gate.fu.name}` : ''}`); }
		if (r.flags.length) { L.push(`结构：${r.flags.map((f)=>`${f.label}${f.nature === 'mild' ? '(力缓)' : ''}`).join('、')}`); }
		if (r.yearHui && r.yearHui.length) { L.push(`流年会断：${r.yearHui.map((h)=>h.warn).join('；')}`); }
		// [Q-223/T-187·FT-24①] 流月飞星与流月会断:面板「流月飞星」卡有、快照曾恒缺(monthHui 引擎已算、无人用)。
		if (r.monthPan) {
			const wuG = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((g)=>r.monthPan[g] === 5);
			const wuName = wuG ? ((r.palaces.find((p)=>p.gong === wuG) || {}).name || '') : '';
			L.push(`流月飞星：月入中${r.monthPan[5]} · 向首流月星${r.monthPan[r.gXiang]}${wuName ? ` · 五黄到${wuName}（忌动）` : ''}`);
		}
		if (r.monthHui && r.monthHui.length) { L.push(`流月会断：${r.monthHui.map((h)=>h.warn).join('；')}`); }
		L.push('双星：' + r.palaces.map((p)=>`${p.name}${p.shan}·${p.xiang}(${p.combo.note})`).join('；'));
		if (r.shousha) {
			L.push(`收山出煞（三吉${r.shousha.sanJi.join('·')}）：${r.shousha.verdict.text}`);
			L.push('逐宫：' + r.shousha.rows.map((x)=>`${x.gua}${x.env === 'shan' ? '山' : (x.env === 'gao' ? '高' : (x.env === 'shui' ? '水' : '空'))}${x.badN === 0 ? '合' : (x.okN === 0 ? '违' : '半')}`).join(' '));
		}
	} else if (school === 'sanhe') {
		L.push(`水口${r.shuiKou}→${r.ju}` + (r.xiangFa ? ` · 立${r.xiangFa.type}(${r.xiangFa.shuangshan || ''})` : ''));
		if (r.huangquan && r.huangquan.baYao) { L.push(`黄泉：${r.huangquan.baYao.text}`); }
		if (r.shuiFa13Cur) { L.push(`十三水法（${r.shuiFa13.ju}）第${r.shuiFa13Cur.no}条·${r.shuiFa13Cur.name}：${r.shuiFa13Cur.text}`); }
		if (r.geLong) { L.push(`格龙：${r.geLong.text}`); }
		if (r.bosha) {
			const s = r.bosha.sands.filter((x)=>x.wuGe);
			const vl = r.bosha.boshaVariant === 'laigong' ? `赖公人盘中针·我＝${r.bosha.myShan}山${r.bosha.myWuxing}` : `${r.bosha.myFrom}·我＝${r.bosha.myWuxing}`;
			if (s.length) { L.push(`拨砂（${vl}）：` + s.map((x)=>`${x.gua}${x.wuGe.ge}`).join('、')); }
		}
		if (r.xianfa) { L.push(`坐度线法：穿山${r.xianfa.chuanshan.ganzhi}/透地${r.xianfa.toudi.ganzhi}/分金${r.xianfa.fenjin.positional}`); }
	} else if (school === 'zibai') {
		L.push(`${r.year}年入中${r.yearCenterStar}`);
		L.push(r.yearPalaces.map((p)=>`${p.name}${p.starName}${p.jx === 'good' ? '吉' : '凶'}`).join(' '));
		if (r.monthPalaces) { L.push(`${r.month}月入中${r.monthCenterStar}`); }
		if (r.dayInfo) { L.push(`日紫白${r.dayInfo.dayGanZhi}入中${r.dayInfo.center}(${r.dayInfo.yang ? '阳遁' : '阴遁'})`); }
		if (r.hourInfo) { L.push(`时紫白${r.hourInfo.shiZhi}时入中${r.hourInfo.center}`); }
	} else if (school === 'bazhai') {
		L.push(`坐${r.zuoGua}${r.zhaiGroup}` + (r.mingGua ? ` · 命卦${NUM_GUA[r.mingGua] || r.mingGua}${r.mingGroup}${r.match ? '·' + r.match.text : ''}` : ''));
		if (r.faMai && r.faMai !== 'zuoshan') { L.push(`法脉：${r.faMai === 'menshang' ? '门上起伏位' : '三元阳宅'}（伏位卦＝${r.fuweiGua}）${r.lunMing === false ? ' · 不论命卦' : ''}`); }
		if (r.sanyuan) { L.push(`三元阳宅：${r.sanyuan.verdict.text} · ${r.sanyuan.fanZhuan}`); }
		// [Q-223/T-187·FT-24②] 宅类(静/动/变/化)四档只改 zhaiTypeInfo 标注,此前快照无;门/主/灶只设一两卦时面板现算游星吉凶,快照只在三卦全设时写三要。
		// [Q-425/T-391] 宅类四档只改分类标注,八方游星与判定仍按静宅单盘 —— 快照如实写
		if (r.zhaiTypeInfo && r.zhaiTypeInfo.name) { L.push(`宅类：${r.zhaiTypeInfo.name}·${r.zhaiTypeInfo.range || ''}（仅分类标注；八方游星仍按静宅单盘）`); }   // [Q-223] 名·进数 + [Q-425] 标注
		if (!r.mingGua) { L.push('命主：未录（命卦 / 宅命相配从略）'); }   // [Q-226/T-188] 命主年缺省空 → 无命卦时快照如实写
		if (r.sanYao) { L.push(`三要：门→主${r.sanYao.menMain.name}/主→灶${r.sanYao.mainStove.name}/门→灶${r.sanYao.menStove.name}·${r.sanYao.verdict.text}`); }
		else if (r.inputs && (r.inputs.doorGua || r.inputs.mainGua || r.inputs.stoveGua)) {
			const parts = [['门卦', r.inputs.doorGua], ['主卦', r.inputs.mainGua], ['灶卦', r.inputs.stoveGua]].filter(([, g])=>g).map(([k, g])=>{
				const pal = (r.palaces || []).find((p)=>p.gua === g);
				return pal ? `${k}${g}（${pal.dir}）${pal.name}${pal.jx === 'good' ? '吉' : (pal.jx === 'bad' ? '凶' : '')}` : `${k}${g}`;
			});
			const miss = [['门卦', r.inputs.doorGua], ['主卦', r.inputs.mainGua], ['灶卦', r.inputs.stoveGua]].filter(([, g])=>!g).map(([k])=>k);
			L.push(`三要（未齐，尚缺${miss.join('、')}）：${parts.join('；')}`);
		}
		// [Q-221/T-183·FT-18] 以命时八方游星按命卦起伏位:标明基准,否则读者会把命卦游星当成宅卦游星。
		const yxBase = (r.mode === 'ming' && r.mingGua) ? `（以命卦${NUM_GUA[r.mingGua] || r.mingGua}起伏位）` : '';
		L.push(`游星${yxBase}：` + r.palaces.map((p)=>`${p.dir}${p.name}`).join(' '));
	} else if (school === 'qiankun') {
		L.push(`坐${r.zuoGua} · 先天位${r.xianTian}(主丁)/后天位${r.houTian}(主财)/案劫${r.anJie}` + (r.heJu ? ' · 合局' : ''));
		L.push('九水位：' + r.positions.map((p)=>`${p.name}${p.result}`).join('；'));
	} else if (school === 'jinsuo') {
		L.push(`得位${r.deCount}/8 ${r.score}分`);
		L.push(r.palaces.map((p)=>`${p.gua}${p.deWei ? '得位' : (p.actual === 'flat' ? '平' : '失位')}`).join(' '));
		if (r.duanjue) {
			L.push('断诀：' + r.duanjue.rows.map((x)=>`${x.shan}${x.actual === 'water' ? '水' : '砂'}—${x.text}`).join('；'));
			if (r.duanjue.gongQuan.length) { L.push('宫全：' + r.duanjue.gongQuan.map((g)=>g.text).join('；')); }
			if (r.duanjue.kuaGong.length) { L.push('跨宫：' + r.duanjue.kuaGong.map((k)=>k.text).join('；')); }
		}
		if (r.mixedGuas && r.mixedGuas.length) { L.push(`三山参差之宫（作未定）：${r.mixedGuas.join('、')}`); }
		if (r.palaces.some((p)=>p.yingqi)) {
			L.push(`应期（${r.yun}运·${r.year}年）：` + r.palaces.map((p)=>`${p.gua}${p.yingqi.text}`).join('；'));
		}
	} else if (school === 'fuxing') {
		L.push(`辅星${(FROM_OPTS.find((o)=>o.value === r.qiFrom) || {}).label || '向卦'}起${r.startGua || r.benGua}${r.heFa ? '·合法' : ''}`);
		L.push(r.palaces.map((p)=>`${p.gua}${p.youxing}${p.water ? (p.water === 'come' ? '来' : '去') : ''}`).join(' '));
	} else if (school === 'jingyin') {
		L.push(`龙${r.items[0].shan}${r.items[0].yy || ''}/向${r.items[1].shan}${r.items[1].yy || ''}/水${r.items[2].shan}${r.items[2].yy || ''} · ${r.verdict.text}`);
		if (r.liuxiu) { L.push(`六秀：${r.liuxiu.list.join('、')}`); }
	} else if (school === 'dagua') {
		L.push(`向${r.xiang.name}(卦运${r.xiang.yun})/坐${r.zuo.name}(卦运${r.zuo.yun}) · 正神${r.zheng.yun}零神${r.ling.yun}`);
		if (r.degInfo) { L.push(`向首度数 ${r.deg}° → ${r.degInfo.gua} ${r.degInfo.yao}爻（${r.degInfo.sector}宫·入卦 ${r.degInfo.degInGua}°）`); }
		L.push('卦气：' + r.flags.map((f)=>f.label).join('、'));
		if (r.deep) {
			const d = r.deep;
			if (d.eryuan.cur) { L.push(`二元八运：${d.eryuan.cur.gua}${d.eryuan.cur.yun}运 ${d.eryuan.cur.from}–${d.eryuan.cur.to}（${d.eryuan.cur.years}年·${d.eryuan.cur.yuan}）`); }
			L.push(`正神${d.eryuan.zhengLing.zheng.join('·')}／零神${d.eryuan.zhengLing.ling.join('·')}`);
			const R = { xiang: '向', shan: '山', long: '龙', shui: '水' };
			L.push('四数：' + ['xiang', 'shan', 'long', 'shui'].map((k)=>d.siShu.after[k]).filter(Boolean)
				.map((v)=>`${v.name}(气${v.xianTianQi}/位${v.xianTianWei}/运${v.xingYun}/宫${v.houTianWei})`).join('；'));
			if (d.chouYao) { L.push(`些子法：抽第${d.chouYao}爻 · ${d.verdict.text}`); }
			d.jiaoTong.forEach((p)=>{
				L.push(`交通${p.label}：五行${p.wuxing ? p.wuxing.ge : '—'}/卦运${p.guayun ? p.guayun.ge : '—'}/亲缘${p.qinyuan ? p.qinyuan.ge : '—'}/打劫${p.dajie ? p.dajie.ge : '—'}/后天${p.houtian ? p.houtian.name : '—'}`);
			});
			void R;
		}
	} else if (school === 'xingshi') {
		L.push(`龙${r.long.score}穴${r.xue.score}砂${r.sha.score}水${r.shui.score}向${r.xiang.score}`
			+ (r.scoreMode === 'nine' ? `明堂${r.mingtang.score}龙虎${r.longhu.score}水口${r.shuikou.score}太极${r.taiji.score}` : '')
			+ ` · 总${r.total}·${r.grade.text}`);
		L.push(`形体：九星${r.long.star ? r.long.star.name : '—'}/穴形${r.xue.type || '—'}/定穴${r.xue.dingXue || '—'}/倒杖${r.xue.daoZhang || '—'}/水城${r.shui.cheng ? r.shui.cheng.name : '—'}`);
		if (r.scoreMode === 'nine') {
			L.push(`九纲：明堂${r.mingtang.ji ? r.mingtang.ji.name : '—'}${r.mingtang.xiong ? `/${r.mingtang.xiong.name}` : ''}`
				+ ` · 龙虎${r.longhu.duan ? r.longhu.duan.xing : '—'}`
				+ ` · 水口${r.shuikou.sha ? r.shuikou.sha.name : '—'}${r.shuikou.guan.length ? `(${r.shuikou.guan.join('/')})` : ''}`
				+ ` · 证穴${r.taiji.zhengMain}主${r.taiji.zhengSpec ? `+${r.taiji.zhengSpec}特` : ''}`);
			// [Q-223/T-187·FT-24④] 定穴十三法/结穴局势/怪穴八种此前只进分数,快照不列名(面板列名)。
			const xz = [r.taiji.dingXue ? `定穴十三法：${r.taiji.dingXue.name}` : '', r.taiji.jieJu ? `结穴局势：${r.taiji.jieJu}` : '', r.taiji.guaiXue ? `怪穴：${r.taiji.guaiXue.name}` : ''].filter(Boolean);
			if (xz.length) { L.push('穴证名目：' + xz.join('；')); }
			if (r.modulation.length) { L.push('权重调制：' + r.modulation.map((m)=>m.text).join('；')); }
			if (r.taiji.veto.length) { L.push('否决：' + r.taiji.veto.join('；')); }
		}
	} else if (school === 'zeri') {
		const yg = r.yg;
		L.push(`${yg.yearGanZhi}年神：太岁${yg.taisui.dir}/岁破${yg.suipo.dir}/三煞${yg.sansha.list.map((s)=>s.zhi).join('')}/五黄${yg.wuHuang.dir || '—'} · 忌动${yg.jiDongDirs.join('、')}`);
		// [Q-223/T-187·FT-24③] 坐山·本年可动否(不依赖月日;面板卡有、快照曾缺)
		if (r.zuoShanCheck) { L.push(`坐山${r.zuoShan}（${r.zuoShanCheck.gongName}）本年：${r.zuoShanCheck.text}`); }
		if (r.course) { L.push(`日课：建除${r.course.jianChu.name}/${r.course.huangHei.dao}/${r.course.xiu.name}宿`); }
		if (r.zaoming) {
			const z = r.zaoming;
			L.push(`造命四纲（坐${z.zuoShan}）：已评 ${z.gangDone.join('·')}`
				+ (z.laiLong ? ` · 来龙${z.laiLong.shan}(${z.laiLong.ju})` : '')
				+ (z.zhuMing ? ` · 主命${z.zhuMing.year}${z.zhuMing.isMale ? '男' : '女'}${z.zhuMing.gua}命(${z.zhuMing.wuxing})` : ''));
			['补龙', '扶山', '相主', '避煞'].forEach((g)=>{
				const list = z.items.filter((it)=>it.gang === g);
				if (list.length) { L.push(`　${g}：${list.map((it)=>`${it.pillar}柱${it.effect}`).join('；')}`); }
			});
			L.push(`课评：${z.grade.text}(${z.score})`);
			if (z.deep) {
				const d = z.deep;
				if (d.yongShi) { L.push(`用事：${d.yongShi.cls}·${d.yongShi.name}${d.yongShi.rank === 1 ? '（最重之事）' : ''}`); }
				if (d.sanBu.ganZhi) {
					const gz = d.sanBu.ganZhi;
					L.push(`干支搭配（${gz.pillars.join(' ')}）：${gz.verdict.text}`
						+ (gz.hanNuan ? `；寒暖：${gz.hanNuan.need}${gz.hanNuan.ok ? '已具' : '未见'}` : ''));
				}
				if (d.zibai.combo) { L.push(`紫白组合 ${d.zibai.combo.k}：${d.zibai.combo.text}`); }
				if (d.zibai.chongFu) { L.push(`紫白冲伏：${d.zibai.chongFu.text}`); }
				if (d.zibai.huaSha) { L.push(`动象化煞：${d.zibai.huaSha.why}`); }
				if (d.douShou) {
					L.push(`斗首（坐${d.douShou.zuoShan}·${d.douShou.myWuxing}）：`
						+ d.douShou.rows.map((x)=>`${x.pillar}${x.gan}→${x.liuQin || '—'}`).join(' ')
						+ '；' + d.douShou.checks.map((c)=>`${c.name}${c.n}位`).join('/'));
				}
			}
		}
	} else if (school === 'liufa') {
		L.push(`${r.yun}运 坐${r.zuoShan} 向${r.xiangShan}${r.yunRange ? `（${r.yunRange[0]}–${r.yunRange[1]}）` : ''}`);
		r.items.forEach((it)=>{ L.push(`${it.name}：${it.verdict}${it.detail ? ` —— ${it.detail}` : ''}`); });
		L.push(`综断：${r.summary.text}（合${r.goodN}·违${r.badN}）`);
		L.push(r.note);
	} else if (school === 'mingli') {
		const m = r.ming; const mt = r.match;
		L.push(`命主 ${m.year}年${m.isMale ? '男' : '女'} · ${m.gua}命（${m.group}·${m.wuxing}）· ${m.yiJu}`);
		L.push(`喜忌：${m.xiYong}`);
		L.push(`宅：坐${r.zhai.zuoGua}（${r.zhai.dir}·${r.zhai.group}·${r.zhai.wuxing}）`);
		L.push(`相配：${mt.groupText}；宅对命${mt.star ? `${mt.star.name}(${mt.star.rank})` : '—'}；五行${mt.wuxing ? mt.wuxing.label : '—'} → ${mt.verdict.text}`);
		L.push(`个人吉方：${r.jiFang.map((f)=>`${f.dir}${f.star}`).join('、')}`);
		L.push(`个人凶方：${r.xiongFang.map((f)=>`${f.dir}${f.star}`).join('、')}`);
		L.push(r.note);
	} else if (school === 'luopan') {
		if (r.panTypeMeta) {
			L.push(`盘式：${r.panTypeMeta.name}——${r.panTypeMeta.feature}`);
			// [Q-456/T-419] 盘式口径注 / 各派采参 此前只在右栏「盘式」卡显示,不进快照。
			if (r.panTypeMeta.note) { L.push(`盘式口径：${r.panTypeMeta.note}`); }
			if (r.droppedLayers.length) { L.push(`本盘式无此层（已移除）：${r.droppedLayers.join('、')}`); }
			if (r.paiNeedle) { L.push(`各派采参：${Object.keys(r.paiNeedle).map((k)=>`${SCHOOL_CN[k] || k}：${r.paiNeedle[k].label}`).join('；')}`); }
		}
		// [Q-456/T-419] 分金 / 穿山择优:结论行之外逐候选列出(干支·度界·可用与否·缘由·位置性),与右栏卡同一 rows。
		if (r.fenjinPick) {
			L.push(`分金择优（坐${r.fenjinPick.shan}）：${r.fenjinPick.verdict.text}`);
			(r.fenjinPick.rows || []).forEach((x)=>{ L.push(`　${x.usable ? '✓' : '✗'} ${x.ganzhi}（${x.deg0.toFixed(2)}°–${x.deg1.toFixed(2)}°）：${x.why}；位置性：${x.positional}`); });
			if (r.fenjinPick.best) { L.push(`　首选：${r.fenjinPick.best.ganzhi}（中线 ${r.fenjinPick.best.degMid.toFixed(2)}°，距山心最近）`); }
		}
		if (r.chuanshanPick) {
			L.push(`穿山择优：${r.chuanshanPick.verdict.text}`);
			(r.chuanshanPick.rows || []).forEach((x)=>{ L.push(`　${x.usable ? '✓' : '✗'} ${x.ganzhi}（${x.deg0.toFixed(2)}°–${x.deg1.toFixed(2)}°）：${x.why}；位置性：${x.positional}`); });
		}
		if (r.jian) { L.push(`兼线校验：坐${r.jian.zuoShan}兼${r.jian.jianShan} ${r.jian.jianDeg}° —— ${r.jian.verdict.text}（${r.jian.items.map((x)=>`${x.name}${x.ok ? '合' : '违'}`).join('/')}）`); }
		if (r.magnetic) { L.push(`磁偏角：${r.magnetic.verdict.text}`); }
		if (r.panxiang && r.panxiang.verdict) { L.push(`判向：${r.panxiang.verdict.text}`); }
		else if (r.panxiang && r.panxiang.isDanyuan) {
			L.push(`判向（单元住宅）：${r.panxiang.pick.name}`);
			// [Q-223/T-187·FT-24⑤] 内外局权衡等定向步骤此前只在步骤文字,快照只写定向法名。
			(r.panxiang.steps || []).forEach((st)=>{ if (st && st.name && st.text) { L.push(`　${st.name}：${st.text}`); } });
		}
		L.push(`天星八贵：${r.tianxing.baGui.join('、')}`);
		L.push(`坐${r.zuoShan} 向${r.xiangShan} · 度数 ${r.deg.toFixed(2)}°`);
		L.push('三针：' + r.needles.map((n)=>`${n.name}${n.offset ? `(${n.offset > 0 ? '+' : ''}${n.offset}°)` : ''}＝${n.shan}山`).join('；'));
		L.push(`线法：穿山${r.chuanshan.ganzhi}(${r.chuanshan.positional})/透地${r.toudi.ganzhi}${r.toudi.nayin ? `·${r.toudi.nayin.name}` : ''}${r.toudi.kong ? '·空亡' : ''}/分金${r.fenjin.ganzhi}(${r.fenjin.positional})`);
		L.push(`卦爻：${r.gua64.gua} ${r.gua64.yao}爻（${r.gua64.sector}宫·入卦${r.gua64.degInGua}°）`);
		if (r.xiu) { L.push(`二十八宿：${r.xiu.name}宿（${r.xiu.xiang}）—— 等分示意，非周天盈缩实度`); }
		L.push(`卦宫：${r.gongName || '—'} · ${r.yuanlong || '—'}元${r.yinyang || ''} · 净${r.jingYinYang || '—'}`);
		L.push('三针分工：正针格龙立向、中针消砂、缝针纳水。');
	}
	return L.join('\n');
}

export const SCHOOL_CN = {
	naqi: '纳气盘', bagua: '八卦阳宅', bazhai: '八宅大游年', xuankong: '玄空飞星', sanhe: '三合水法',
	huasha: '改造化煞',
	zhaiduan: '阳宅判断',
	jinsuo: '金锁玉关', qiankun: '乾坤国宝', zibai: '紫白飞星',
	fuxing: '辅星水法', jingyin: '净阴净阳', dagua: '玄空大卦', xingshi: '形势峦头', zeri: '择日选择',
	liufa: '玄空六法', mingli: '命理派', luopan: '综合罗经', daxuankong: '大玄空', shuilong: '水龙平洋',
};
