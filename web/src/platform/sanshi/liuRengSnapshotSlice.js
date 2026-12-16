/* [vendored-sanshi] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/lrzhan/LiuRengMain.js
 * 原版 sha256: d682e0863792f9a495cc529d0c7c37415a59ca4196dc31faf27b28d8064f3343
 * 区间: 125-133 / 146-165 / 2613-2624 / 3837-3875 / 3876-3922 / 3936-4056 / 4057-4090 / 4333-4379 / 4381-4653（逐字切片，区间 sha256 见 meta.files）
 * 归一化 0 处声明变更，逐条见 web/tests/fixtures/sanshi-original-source-oracle.json（meta.files["liuRengSnapshotSlice.js"]）
 * 正文与原版逐字一致；还原校验: web/tests/sanshi-original-source-parity.test.ts
 */// ── vendored-imports-begin ──
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import * as LRConst from '../liureng/LRConst.js';
import ChuangChart from '../liureng/ChuangChart.js';
import { resolveLiuRengTwelvePanStyle } from '../liureng/LRPanStyle.js';
import { normalizeLiuRengJiangName } from '../liureng/LRShenJiangDoc.js';
import { buildXiangContext } from '../liureng/LRXiangDoc.js';
import { computeFrontendShenSha, computeYearShenSha, computeMonthShenSha } from '../liureng/LRShenShaDoc.js';
import { detectJianChuan } from '../liureng/LRJianChuanDoc.js';
import { analyzeKongLocations, analyzeDunGan, analyzeNianMing } from '../liureng/LRKongDunNianDoc.js';
import { ZHANDUAN_DOC } from '../liureng/LRZhanDuanDoc.js';
import { matchBiFa } from '../liureng/LRBiFaDoc.js';
import { ZSList, zhangShengBranchOf, isZhangShengGanKey, zhangShengKeyLabel, zhangShengKeyShort, liurengWangXiang, judgeKongWang } from '../liureng/LRZhangSheng.js';
import { sanChuanRelationSnapshotLines } from '../liureng/LRSanChuanRelationMini.jsx';
import {
	buildLiuRengReferenceBundle,
	buildReferenceDocumentText,
	buildOverviewReferenceText,
	XIAO_JU_REFERENCE_TAB_KEYS,
	buildQiZhengItems,
} from '../liureng/liurenReference.js';
// The extracted source's appendMapSection depends on this helper from
// lrzhan/main/birthRunYear.js, which is outside the vendored body slice.
function cleanKey(key){
	const txt = `${key || ''}`;
	const idx = txt.indexOf('(');
	return idx >= 0 ? txt.substring(0, idx) : txt;
}
// ── vendored-body-begin ──
function fmtValue(value){
	if(value === undefined || value === null || value === ''){
		return '无';
	}
	if(value instanceof Array){
		return value.join('、') || '无';
	}
	return `${value}`;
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
	lines.push('| 神煞 | 值 |');
	lines.push('| --- | --- |');
	keys.forEach((key)=>{
		lines.push(`| ${cleanKey(key)} | ${fmtValue(obj[key])} |`);
	});
	lines.push('');
}
function getPlanetObject(chartObj, planetId){
	if(!chartObj || !chartObj.objects || !planetId){
		return null;
	}
	for(let i=0; i<chartObj.objects.length; i++){
		const obj = chartObj.objects[i];
		if(obj && obj.id === planetId){
			return obj;
		}
	}
	return null;
}
function appendReferenceSnapshotSection(lines, title, refs, type = 'common'){
	lines.push(`[${title}]`);
	if(!refs || refs.length === 0){
		lines.push('无');
		lines.push('');
		return;
	}
	refs.forEach((item, idx)=>{
		lines.push(`${idx + 1}. ${item.name}`);
		const docText = buildReferenceDocumentText(item, type);
		if(docText){
			docText.split('\n').forEach((line)=>{
				lines.push(line);
			});
		}
		if(item.evidence && item.evidence.length){
			lines.push(`依据：${item.evidence.join('；')}`);
		}
		lines.push('');
	});
}

function getChartYue(chartObj){
	if(!chartObj || !chartObj.objects){
		return '';
	}
	for(let i=0; i<chartObj.objects.length; i++){
		const obj = chartObj.objects[i];
		if(obj.id === AstroConst.SUN){
			return LRConst.getSignZi(obj.sign);
		}
	}
	return '';
}

// 起课法：正时正将(第一客) + 十二客②–⑫ + 加时四法(太岁/月建/行年/本命加时) + 次客·一/二/三筹 + 四柱对齐 + 选时 + 演数。
// 古法：每法＝一对「天盘起支 X 加于 地盘临位 Y」；天干用寄宫(GanJiZi)；对齐/本命/行年取对应地支。
// 次客(cikeN)：自月将本位起，阳支「后三前五」/阴支「前三后五」取「第 N 筹」天盘地支，再以该支「加时」(放占时)重排上下盘——与其它加时法同理(见 liurengChouBranch + computeQiXY)。
// 起课法 25 法（AI 挂载齿轮 schema 复用此常量映射，杜绝手写错值/漂移——见 techniqueMountSettings.LIURENG_FIELDS）。
export const QI_METHODS = [
	{ key: 'zheng', name: '正时正将' },
	{ key: 'bake2', name: '十二客·月建加太岁' },
	{ key: 'bake3', name: '十二客·太岁加月建' },
	{ key: 'bake4', name: '十二客·月建加日干' },
	{ key: 'bake5', name: '十二客·岁干加正时' },
	{ key: 'bake6', name: '十二客·月将加日干' },
	{ key: 'bake7', name: '十二客·月将加太岁' },
	{ key: 'bake8', name: '十二客·太岁加月将' },
	{ key: 'bake9', name: '十二客·月将加本命' },
	{ key: 'bake10', name: '十二客·月将加行年' },
	{ key: 'bake11', name: '十二客·太岁加本命' },
	{ key: 'bake12', name: '十二客·太岁加行年' },
	{ key: 'tsjs', name: '太岁加时' },
	{ key: 'yjjs', name: '月建加时' },
	{ key: 'xnjs', name: '行年加时' },
	{ key: 'bmjs', name: '本命加时' },
	{ key: 'cike1', name: '次客·一筹' },
	{ key: 'cike2', name: '次客·二筹' },
	{ key: 'cike3', name: '次客·三筹' },
	{ key: 'alnr', name: '年日对齐·陈旧事' },
	{ key: 'alns', name: '年时对齐·深远事' },
	{ key: 'alyr', name: '月日对齐·催迫事' },
	{ key: 'alys', name: '月时对齐·灵活事' },
	{ key: 'xuanshi', name: '选时·事发之时' },
	{ key: 'yanshu', name: '演数·随感之数(加时)' },
	{ key: 'baoshu', name: '报数/端法·活时(÷12定支)' },
];
const YUE_JIANG_METHODS = [
	{ key: 'zhongqi', name: '中气过宫（默认）' },
	{ key: 'jieqi', name: '节气换将' },
	{ key: 'richan', name: '太阳过宫·日躔（含岁差）' },
];
const FEN_ZHOU_YE_METHODS = [
	{ key: 'chenhun', name: '晨昏分昼夜（默认）' },
	{ key: 'maoyou', name: '卯酉分昼夜' },
	{ key: 'yinshen', name: '寅申分昼夜' },
];
// 排盘设置跨会话保留(用户实报:改了之后每次重开软件都要重设)。只收「口径」——
// 选时时辰 / 演数数字 / 占事类型是每一课的输入,十二长生五行缺省随日干(保留了就再也回不到「随日干」),都不进。
// 只在用户亲手改控件时落盘:载入事盘回灌、择日工作台下发口径(applyCastFields)都走 setState,不经落盘入口。
//  只有**独立六壬页**读写这份保存值;六壬择日里内嵌的那份既不读也不写(见 usesSavedSettings):
// 择日的扫描引擎把时基 / 起课法 / 分昼夜 / 涉害口径钉死在缺省档、工作台只下发贵人 / 月将 / 阴阳系三键,
// 内嵌盘若继承了独立页保存的别的口径,点选命中行看到的课就不是扫描判定的那一课(所见 ≠ 所判)。
// 起课法里「选时 / 演数 / 报数」三法离不开逐课输入(时辰 / 数字,不保留):只留法不留数,重开后数字是空的,
// 盘面按正时起、起课法一栏却写着演数 —— 所以这三法不进候选(选了照常用,只是不记;库里仍是上一次选的独立起课法)。
const QI_METHODS_NEEDING_INPUT = ['xuanshi', 'yanshu', 'baoshu'];
const MAOYOU_DAY_BRANCHES = ['卯', '辰', '巳', '午', '未', '申'];
const YINSHEN_DAY_BRANCHES = ['寅', '卯', '辰', '巳', '午', '未'];

// 月将换将三派(§3.2):中气过宫(③默认=getChartYue,回归中气) / 节气换将(①立节古法,提前半月=黄经+15°取宫) /
// 太阳过宫·日躔(②含岁差,黄经−岁差后取宫,今约较中气晚一周)。岁差=Lahiri 线性近似(标准天文常数,非传本臆断;
// 仅用于定宫,精度足够;太阳黄经已由星历给出,无需后端)。
export function liurengAyanamsa(solarYear){
	const yr = (typeof solarYear === 'number' && isFinite(solarYear)) ? solarYear : 2024;
	return 23.853 + 0.0139644 * (yr - 2000); // 23°51′@2000 + 50.27″/yr
}
export function getYueJiangByMethod(chartObj, yueJiangMethod, solarYear){
	if(yueJiangMethod !== 'jieqi' && yueJiangMethod !== 'richan'){
		return getChartYue(chartObj);
	}
	const sun = getPlanetObject(chartObj, AstroConst.SUN);
	if(!sun || typeof sun.lon !== 'number' || !isFinite(sun.lon)){
		return getChartYue(chartObj);
	}
	const offset = yueJiangMethod === 'richan' ? -liurengAyanamsa(solarYear) : 15;
	const lon = (((sun.lon + offset) % 360) + 360) % 360;
	return LRConst.SignZiList[Math.floor(lon / 30) % 12] || getChartYue(chartObj);
}

// 分昼夜 → isDiurnal 覆盖；晨昏(默认)返回 undefined（沿用星历 isDiurnal）。
function computeFenZhouYe(fenZhouYe, chartObj){
	if(fenZhouYe !== 'maoyou' && fenZhouYe !== 'yinshen'){
		return undefined;
	}
	const tb = chartObj && chartObj.nongli && chartObj.nongli.time ? chartObj.nongli.time.substr(1) : '';
	const set = fenZhouYe === 'maoyou' ? MAOYOU_DAY_BRANCHES : YINSHEN_DAY_BRANCHES;
	return set.indexOf(tb) >= 0;
}

// 次客 第 N 筹的天盘地支:自月将本位起,阳支「后三前五」、阴支「前三后五」。
//   一筹=月将本位;二筹=阳后三(逆3)/阴前三(顺3);三筹=阳前五(二筹顺5)/阴后五(二筹逆5)。
//   例:月将申(阳)→申/巳/戌;月将戌(阳)→戌/未/子;月将亥(阴)→亥/寅/酉。取得后用作「该支加时」重排上下盘。
function liurengChouBranch(yueEff, chou){
	const i = LRConst.ZiList.indexOf(yueEff);
	if(i < 0){
		return '';
	}
	const yang = (i % 2 === 0); // 子寅辰午申戌 为阳(偶位索引)
	if(chou === 1){
		return LRConst.ZiList[i];
	}
	const er = yang ? ((i - 3 + 12) % 12) : ((i + 3) % 12);
	if(chou === 2){
		return LRConst.ZiList[er];
	}
	const san = yang ? ((er + 5) % 12) : ((er - 5 + 12) % 12);
	return LRConst.ZiList[san];
}

// 起课法 → 天盘起支 X 与 地盘临位 Y（yueEff＝换将后月将）。
export function computeQiXY(castMethod, chartObj, yueEff, opts){
	opts = opts || {};
	const nongli = chartObj.nongli || {};
	const timeBranch = nongli.time ? nongli.time.substr(1) : '';
	const dayBranch = nongli.dayGanZi ? nongli.dayGanZi.substr(1) : '';
	const monthBranch = nongli.monthGanZi ? nongli.monthGanZi.substr(1) : '';
	const yearGz = nongli.yearGanZi || nongli.yearJieqi || '';
	const yearBranch = yearGz ? yearGz.substr(1) : '';
	const yearGan = yearGz ? yearGz.substr(0, 1) : '';
	const dayGan = nongli.dayGanZi ? nongli.dayGanZi.substr(0, 1) : '';
	const jiDayGan = LRConst.GanJiZi[dayGan] || '';
	const jiYearGan = LRConst.GanJiZi[yearGan] || '';
	// 本命支(命主出生年支) / 行年支:由调用方(渲染/快照)经 opts 传入;缺省时退回默认起法(零回归)。
	const benmingBranch = (opts.benmingZhi && LRConst.ZiList.indexOf(opts.benmingZhi) >= 0) ? opts.benmingZhi : '';
	const xingnianBranch = (opts.xingnianZhi && LRConst.ZiList.indexOf(opts.xingnianZhi) >= 0) ? opts.xingnianZhi : '';
	let X = yueEff;
	let Y = timeBranch;
	switch(castMethod){
		case 'bake2': X = monthBranch; Y = yearBranch; break;
		case 'bake3': X = yearBranch; Y = monthBranch; break;
		case 'bake4': X = monthBranch; Y = jiDayGan; break;
		case 'bake5': X = jiYearGan; Y = timeBranch; break;
		case 'bake6': X = yueEff; Y = jiDayGan; break;
		case 'bake7': X = yueEff; Y = yearBranch; break;
		case 'bake8': X = yearBranch; Y = yueEff; break;
		case 'bake9': X = yueEff; Y = benmingBranch; break;       // 第九客 月将加本命
		case 'bake10': X = yueEff; Y = xingnianBranch; break;     // 第十客 月将加行年
		case 'bake11': X = yearBranch; Y = benmingBranch; break;  // 十一客 太岁加本命
		case 'bake12': X = yearBranch; Y = xingnianBranch; break; // 十二客 太岁加行年
		case 'tsjs': X = yearBranch; Y = timeBranch; break;       // 太岁加时
		case 'yjjs': X = monthBranch; Y = timeBranch; break;      // 月建加时
		case 'xnjs': X = xingnianBranch; Y = timeBranch; break;   // 行年加时
		case 'bmjs': X = benmingBranch; Y = timeBranch; break;    // 本命加时
		case 'cike1': X = liurengChouBranch(yueEff, 1) || yueEff; Y = timeBranch; break; // 次客·一筹(月将本位)加时
		case 'cike2': X = liurengChouBranch(yueEff, 2) || yueEff; Y = timeBranch; break; // 次客·二筹 加时
		case 'cike3': X = liurengChouBranch(yueEff, 3) || yueEff; Y = timeBranch; break; // 次客·三筹 加时
		case 'alnr': X = yearBranch; Y = dayBranch; break;   // 年日对齐
		case 'alns': X = yearBranch; Y = timeBranch; break;  // 年时对齐
		case 'alyr': X = monthBranch; Y = dayBranch; break;  // 月日对齐
		case 'alys': X = monthBranch; Y = timeBranch; break; // 月时对齐
		case 'xuanshi': X = yueEff; Y = (opts.xuanShiZhi && LRConst.ZiList.indexOf(opts.xuanShiZhi) >= 0) ? opts.xuanShiZhi : timeBranch; break;
		case 'yanshu': {
			X = yueEff;
			const ti = LRConst.ZiList.indexOf(timeBranch);
			const N = parseInt(opts.yanShuNum, 10);
			if(ti < 0 || !isFinite(N)){ Y = timeBranch; break; }
			const step = ((N % 12) + 12) % 12;
			const forward = LRConst.YangGan.indexOf(dayGan) >= 0; // 阳日顺、阴日逆
			Y = LRConst.ZiList[forward ? (ti + step) % 12 : (ti - step + 12) % 12];
			break;
		}
		case 'baoshu': {
			// 活时/端法:报数(或字数/笔画/声数)÷12 直接折占时支(子1…亥12,余0=亥12),月将加之(§4.2/§5.8)
			X = yueEff;
			const N = parseInt(opts.yanShuNum, 10);
			if(!isFinite(N)){ Y = timeBranch; break; }
			let r = ((N % 12) + 12) % 12;
			Y = LRConst.ZiList[r === 0 ? 11 : r - 1];
			break;
		}
		default: break; // zheng / 未知 → X=月将, Y=正时
	}
	return { X, Y };
}

// 汇总：起课法 + 换将 + 分昼夜 → castOverride {yue,timeZhi,isDiurnal}；全默认返回 null（零回归）。
// (export 供择日概览浮窗同源构造——概览盘口径必须=主页盘口径,勿另写平行实现)
export function buildLiuRengCastOverride(chartObj, opts){
	opts = opts || {};
	if(!chartObj || !chartObj.nongli){
		return null;
	}
	const castMethod = opts.castMethod || 'zheng';
	const yueJiangMethod = opts.yueJiangMethod || 'zhongqi';
	const fenZhouYe = opts.fenZhouYe || 'chenhun';
	const isDiurnal = computeFenZhouYe(fenZhouYe, chartObj);
	// 涉害取舍流派(默认全 app=仅下贼上,零回归);非默认时即便其余皆默认也须产出 override 携 seHaiOpts。
	const seHaiOpts = {
		method: opts.seHaiMethod || 'app',
		boundary: opts.seHaiBoundary || 'app',
		shiRuKe: !!opts.shiRuKe,
	};
	const seHaiDefault = seHaiOpts.method === 'app' && seHaiOpts.boundary === 'app' && !seHaiOpts.shiRuKe;
	// 昼夜阳阴归属(§6.3④):danmu=旦暮系(默认)/yinyang=星历考原阳阴系。
	const yinyangSystem = opts.yinyangSystem === 'yinyang' ? 'yinyang' : 'danmu';
	const allDefault = castMethod === 'zheng' && yueJiangMethod !== 'jieqi' && yueJiangMethod !== 'richan' && isDiurnal === undefined && seHaiDefault && yinyangSystem === 'danmu';
	if(allDefault){
		return null;
	}
	const solarYear = Number(opts.solarYear);
	const yueEff = getYueJiangByMethod(chartObj, yueJiangMethod, solarYear);
	const xy = computeQiXY(castMethod, chartObj, yueEff, opts);
	const tFallback = chartObj.nongli.time ? chartObj.nongli.time.substr(1) : '';
	const X = (xy.X && LRConst.ZiList.indexOf(xy.X) >= 0) ? xy.X : (yueEff || getChartYue(chartObj));
	const Y = (xy.Y && LRConst.ZiList.indexOf(xy.Y) >= 0) ? xy.Y : tFallback;
	if(!X || !Y){
		return null;
	}
	// actualYue=真实月将(yueEff):起课法只改 X(天盘起支)用于上下盘对齐;月将/时辰高亮与盘式仍以真实月将+真实占时为准。
	return { yue: X, timeZhi: Y, isDiurnal, actualYue: yueEff, seHaiOpts, yinyangSystem };
}
export function buildLiuRengPanRows(layout){
	const rows = [];
	rows.push('| 序 | 地盘 | 天盘 | 贵神 |');
	rows.push('| --- | --- | --- | --- |');
	for(let i=0; i<12; i++){
		rows.push(`| ${i + 1} | ${layout.downZi[i] || '—'} | ${layout.upZi[i] || '—'} | ${layout.houseTianJiang[i] || '—'} |`);
	}
	return rows;
}

// [三传] 三行内容(课式行不在此,仍内联)→ | 传 | 干支 | 六亲 | 贵神 |;缺项沿用旧字面 '无'。
export function buildLiuRengSanChuanRows(sanChuan){
	const rows = [];
	rows.push('| 传 | 干支 | 六亲 | 贵神 |');
	rows.push('| --- | --- | --- | --- |');
	const names = ['初传', '中传', '末传'];
	for(let i=0; i<3; i++){
		const gz = sanChuan.cuang && sanChuan.cuang[i] ? sanChuan.cuang[i] : '无';
		const lq = sanChuan.liuQin && sanChuan.liuQin[i] ? sanChuan.liuQin[i] : '无';
		const gs = sanChuan.tianJiang && sanChuan.tianJiang[i] ? sanChuan.tianJiang[i] : '无';
		rows.push(`| ${names[i]} | ${gz} | ${lq} | ${gs} |`);
	}
	return rows;
}

// [岁煞] 内容行(LRConst.TaiSui 七煞序)→ | 神煞 | 值 |;缺值 fmtValue 已产 '无'。
export function buildLiuRengSuiShaRows(yearGods){
	const rows = [];
	rows.push('| 神煞 | 值 |');
	rows.push('| --- | --- |');
	LRConst.TaiSui.forEach((name)=>{
		rows.push(`| ${name} | ${fmtValue(yearGods[name])} |`);
	});
	return rows;
}

// [十二长生] 内容行(所选五行 × 十二位)→ | 长生位 | 地支 |。
export function buildLiuRengZhangShengRows(zhangshengElem){
	const rows = [];
	rows.push('| 长生位 | 地支 |');
	rows.push('| --- | --- |');
	ZSList.forEach((item)=>{
		const key = `${zhangshengElem}_${item}`;
		rows.push(`| ${item} | ${fmtValue(zhangShengBranchOf(zhangshengElem, item))} |`);
	});
	return rows;
}
export function buildLiuRengSnapshotText(params, liureng, runyear, chartObj, guirengType, zhangshengElem, gender, castOpts){
	const lines = [];
	const _castOpts = castOpts || {};
	const nongli = liureng && liureng.nongli ? liureng.nongli : (chartObj && chartObj.nongli ? chartObj.nongli : {});
	// [挂载自检 三式 P0] 调用方(三式合一)已按自家口径算好 castOverride 时直接用,不再按 castOpts 重算——
	// 此前三式把 override 对象当 castOpts 传进来,键名不匹配 → 断卦层按全默认盘重算,与同一快照 [大六壬] 四课三传两套盘。
	const castOverride = (_castOpts.castOverride && typeof _castOpts.castOverride === 'object')
		? _castOpts.castOverride
		: buildLiuRengCastOverride(chartObj, _castOpts);
	const refs = buildLiuRengReferenceBundle(liureng, chartObj, guirengType, runyear, castOverride, { benMingBranch: _castOpts.benmingZhi });
	const layout = refs.layout;
	const panStyle = refs && refs.context ? refs.context.panStyle : null;
	const keData = refs.keData;
	const sanChuan = refs.sanChuan;
	// [Q-427/T-393] 性别「未知」(-1)时计算按男排(行年 / 旬法皆以 gender≠0 取男表),快照却写「女」——
	//   同一份快照里「行年:男」与「性别:女」并存。与八字页口径统一:未知写「未知(按男排)」。
	const xingbie = `${gender}` === '1' ? '男' : (`${gender}` === '0' ? '女' : '未知(按男排)');

	lines.push('[起盘信息]');
	if(params){
		lines.push(`日期：${params.date} ${params.time}`);
		lines.push(`时区：${params.zone}`);
		lines.push(`经纬度：${params.lon} ${params.lat}`);
	}
	if(nongli && nongli.birth){
		lines.push(`真太阳时：${nongli.birth}`);
	}
	if(liureng && liureng.fourColumns){
		const cols = liureng.fourColumns;
		lines.push(`四柱：${fmtValue(cols.year && cols.year.ganzi)}年 ${fmtValue(cols.month && cols.month.ganzi)}月 ${fmtValue(cols.day && cols.day.ganzi)}日 ${fmtValue(cols.time && cols.time.ganzi)}时`);
	}
	lines.push(`贵人体系：${['六壬法贵人', '遁甲法贵人', '星占法贵人', '甲戊兼牛羊', '干合阳阴贵'][guirengType] || '星占法贵人'}`);
	lines.push(`起课法：${(QI_METHODS.find((m)=>m.key === (_castOpts.castMethod || 'zheng')) || QI_METHODS[0]).name}`);
	if(_castOpts.castMethod === 'xuanshi' && _castOpts.xuanShiZhi){ lines.push(`选时：${_castOpts.xuanShiZhi}时`); }
	if((_castOpts.castMethod === 'yanshu' || _castOpts.castMethod === 'baoshu') && (_castOpts.yanShuNum || _castOpts.yanShuNum === 0)){ lines.push(`${_castOpts.castMethod === 'baoshu' ? '报数/端法(÷12定支)' : '演数'}：${_castOpts.yanShuNum}`); }
	lines.push(`换将：${(YUE_JIANG_METHODS.find((m)=>m.key === (_castOpts.yueJiangMethod || 'zhongqi')) || YUE_JIANG_METHODS[0]).name}`);
	lines.push(`分昼夜：${(FEN_ZHOU_YE_METHODS.find((m)=>m.key === (_castOpts.fenZhouYe || 'chenhun')) || FEN_ZHOU_YE_METHODS[0]).name}`);
	if((_castOpts.seHaiMethod && _castOpts.seHaiMethod !== 'app') || (_castOpts.seHaiBoundary && _castOpts.seHaiBoundary !== 'app') || _castOpts.shiRuKe){
		const _sm = { app: '仅下贼上(单向取)', standard: '标准深浅两向', mengzhongji: '直取孟仲季' }[_castOpts.seHaiMethod || 'app'];
		const _sb = { app: '计起点不计本家', both: '两端皆计', neither: '皆不计' }[_castOpts.seHaiBoundary || 'app'];
		lines.push(`涉害取舍：${_sm}·${_sb}${_castOpts.shiRuKe ? '·始入课单列(十法)' : ''}`);
	}
	lines.push(isZhangShengGanKey(zhangshengElem) ? `十二长生：${zhangShengKeyLabel(zhangshengElem)}` : `十二长生五行：${fmtValue(zhangshengElem)}`);
	lines.push(`十二盘式：${fmtValue(panStyle && panStyle.name ? panStyle.name : '')}`);
	lines.push(`问测人性别：${xingbie}`);
	lines.push('');

	lines.push('[十二盘式]');
	if(panStyle && panStyle.name){
		lines.push(`盘式：${panStyle.name}`);
		lines.push(`月将：${fmtValue(panStyle.yueBranch)}；占时：${fmtValue(panStyle.timeBranch)}；位序：${fmtValue(panStyle.distanceLabel)}`);
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[十二地盘/十二天盘/十二贵神对应]');
	if(layout){
		buildLiuRengPanRows(layout).forEach((l)=>lines.push(l));
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[四课]');
	if(keData.lines.length){
		keData.lines.forEach((line)=>lines.push(line));
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[三传]');
	if(sanChuan){
		lines.push(`课式：${fmtValue(sanChuan.name)}`);
		buildLiuRengSanChuanRows(sanChuan).forEach((l)=>lines.push(l));
		// [Q-450/T-413] 三传递生递克 + 逐传空/禄/马徽记:右栏取象页签的小图早已画出,快照此前一个字都不带
		// (空亡可由 [旬空落点]、禄马可由 [常用神煞] 间接推得,但传间生克与逐传徽记无处可推)。与小图同一纯函数。
		const _scCtx = refs && refs.context ? refs.context : null;
		if(_scCtx && Array.isArray(_scCtx.sanChuanBranches) && _scCtx.sanChuanBranches.length >= 3){
			sanChuanRelationSnapshotLines({
				branches: _scCtx.sanChuanBranches,
				gans: _scCtx.sanChuanGans || [],
				dayGan: _scCtx.dayGan || '',
				dayZhi: _scCtx.dayZhi || '',
				xunKong: _scCtx.xunKongBranches || [],
			}).forEach((l)=>lines.push(l));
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

	lines.push('[岁煞]');
	const yearGods = liureng && liureng.godsYear ? liureng.godsYear.taisui1 : null;
	if(yearGods){
		buildLiuRengSuiShaRows(yearGods).forEach((l)=>lines.push(l));
	}else{
		lines.push('无');
	}
	lines.push('');

	lines.push('[十二长生]');
	if(zhangshengElem){
		buildLiuRengZhangShengRows(zhangshengElem).forEach((l)=>lines.push(l));
	}else{
		lines.push('无');
	}
	lines.push('');

	appendReferenceSnapshotSection(lines, '大格', refs.dage, 'dage');
	const xiaojuAllRefs = Array.isArray(refs.xiaoju) ? refs.xiaoju : [];
	const xiaojuMainRefs = xiaojuAllRefs.filter((item)=>!XIAO_JU_REFERENCE_TAB_KEYS.has(item.key));
	const xiaojuReferenceRefs = xiaojuAllRefs.filter((item)=>XIAO_JU_REFERENCE_TAB_KEYS.has(item.key));
	appendReferenceSnapshotSection(lines, '小局', xiaojuMainRefs, 'xiaoju');
	appendReferenceSnapshotSection(lines, '参考', xiaojuReferenceRefs, 'xiaoju');
	lines.push('[概览]');
	const overviewRefs = Array.isArray(refs.overview) ? refs.overview : [];
	if(overviewRefs.length){
		overviewRefs.forEach((item, idx)=>{
			const groupName = item.group === 'laiyi' ? '天将发用来意诀' : '天将杂主吉凶';
			lines.push(`${idx + 1}. ${groupName} · ${item.name}`);
			const docText = buildOverviewReferenceText(item);
			if(docText){
				docText.split('\n').forEach((line)=>{
					lines.push(line);
				});
			}
			if(item.evidence && item.evidence.length){
				lines.push(`依据：${item.evidence.join('；')}`);
			}
			lines.push('');
		});
	}else{
		lines.push('无');
		lines.push('');
	}
	const _ctx = refs && refs.context ? refs.context : null;
	if(_ctx){
		const shenSha = computeFrontendShenSha(_ctx.dayGan, _ctx.dayZhi, _ctx.courseBranches);
		lines.push('[常用神煞]');
		if(shenSha.length){
			shenSha.forEach((s)=>lines.push(`${s.name}：${s.branch}${s.inCourse ? '（入课传）' : ''}（${s.brief}）`));
		}else{
			lines.push('无');
		}
		lines.push('');

		const yearSS = computeYearShenSha(_ctx.yearBranch, _castOpts.yearShenShaSort || 'sanyuan', _ctx.courseBranches);
		const monthSS = computeMonthShenSha(_ctx.monthBranch, _ctx.courseBranches);
		if(yearSS.length || monthSS.length){
			// 段头独占一行(段头卫生:parseSectionTitleLine 仅认整行 [X]);年神序说明移正文行,否则段头带正文 → 认不出 → 整段并入上一段、且导出设置勾不到。
			lines.push('[年月神煞]');
			lines.push(`（年神＝${(_castOpts.yearShenShaSort === 'suigui') ? '太岁排轮' : '四利三元序'}）`);
			yearSS.concat(monthSS).forEach((s)=>lines.push(`${s.name}：${s.branch}${s.inCourse ? '（入课传）' : ''}`));
			lines.push('');
		}
		const jcS = detectJianChuan(_ctx.sanChuanBranches);
		if(jcS){ lines.push('[课体结构]'); lines.push(`${jcS.name}（${jcS.kind}${jcS.wuxing ? '·' + jcS.wuxing : ''}${jcS.dir ? '·' + jcS.dir + '间' : ''}）：${jcS.text}`); lines.push(''); }
		const _ws = (_ctx.sanChuanBranches || []).map((z, i) => { const wx = LRConst.GanZiWuXing[`${z || ''}`.trim().substring(0,1)] || ''; const w = liurengWangXiang(wx, _ctx.monthBranch, _castOpts.tuWangShuai); return w ? `${['初','中','末'][i]}传${z}${wx}${w}` : ''; }).filter(Boolean);
		if(_ws.length){ lines.push('[三传旺衰]'); lines.push(`${_ws.join('、')}`); lines.push(''); }
		const _kw = (_ctx.xunKongBranches || []).map((z) => { const wx = LRConst.GanZiWuXing[`${z||''}`.trim().substring(0,1)] || ''; const j = judgeKongWang(wx, _ctx.monthBranch, _castOpts.tuWangShuai); return j ? `${z}${wx}${j.kind}(${j.ws})` : ''; }).filter(Boolean);
		if(_kw.length){ lines.push('[空亡真假]'); lines.push(`${_kw.join('、')}`); lines.push(''); }
		const _kloc = analyzeKongLocations(_ctx);
		if(_kloc.hits.length){ lines.push('[旬空落点]'); lines.push(`${_kloc.hits.map((h)=>`${h.pos}${h.branch}空（${h.note}）`).join('；')}${_kloc.allSanChuanKong ? '；三传全空，守干上旺禄勿动' : ''}`); lines.push(''); }
		if(_kloc.xianKong.length){ lines.push('[陷空]'); lines.push(`${_kloc.xianKong.map((x)=>`${x.god}临地盘${x.seat}`).join('、')}（落于空地、虚而不实）`); lines.push(''); }
		const _dun = analyzeDunGan(_ctx);
		if(_dun.length){ lines.push('[遁干特殊]'); lines.push(`${_dun.map((d)=>`${d.pos}${d.branch}${d.gan ? '遁' + d.gan : ''}${d.flags.length ? '（' + d.flags.join('、') + '）' : ''}：${d.note}`).join('；')}`); lines.push(''); }
		const _nm = analyzeNianMing(_ctx);
		if(_nm.length){ lines.push('[年命上神]'); lines.push(`${_nm.map((n)=>`${n.label}${n.branch}——${n.note}`).join('；')}`); lines.push(''); }
		const bifaHits = matchBiFa(_ctx);
		lines.push('[毕法（已命中）]');
		lines.push('（以下为机械命中之断诀，烈度须合时令旺衰、年命制化，非定数）');
		if(bifaHits.length){
			bifaHits.forEach((b)=>{
				lines.push(`${b.no}. ${b.name}：${b.verse}`);
				lines.push(`释：${b.explain}`);
				if(b.evidence && b.evidence.length){ lines.push(`依据：${b.evidence.join('；')}`); }
			});
		}else{
			lines.push('无（本盘未机械命中可判定之毕法）');
		}
		lines.push('');

		const zhanKey = _castOpts.zhanCategory || 'general';
		if(zhanKey && zhanKey !== 'general' && ZHANDUAN_DOC[zhanKey]){
			const zd = ZHANDUAN_DOC[zhanKey];
			lines.push('[占断向导]');
			lines.push(`占事：${zd.name}`);
			lines.push(`主用神：${(zd.mainYong || []).map((y)=>`${y.role}=${y.mean}`).join('；')}`);
			const yongLuo = [];
			if(_ctx.ke1Up){ yongLuo.push(`日干上神=${_ctx.ke1Up}`); }
			if(_ctx.ke3Up){ yongLuo.push(`日支上神=${_ctx.ke3Up}`); }
			if(_ctx.runYearBranch){ yongLuo.push(`年命上神位=${_ctx.runYearBranch}`); }
			if(yongLuo.length){ lines.push(`用神落点：${yongLuo.join('；')}`); }
			const godValues = _ctx.branchGodMap ? Object.keys(_ctx.branchGodMap).map((k)=>_ctx.branchGodMap[k]) : [];
			const present = (zd.keyJiang || []).filter((j)=>godValues.indexOf(j) >= 0);
			const absent = (zd.keyJiang || []).filter((j)=>present.indexOf(j) < 0);
			lines.push(`关键神将：现=${present.join('、') || '—'}；缺=${absent.join('、') || '—'}`);
			lines.push(`宜：${(zd.favor || []).join('；')}`);
			lines.push(`忌：${(zd.avoid || []).join('；')}`);
			lines.push(`三传提示：${zd.sanChuanTip || ''}`);
			lines.push('');
		}

		// [取象] doctrine 段(默认关段:builder 恒产,导出层按设置控)：与右栏「取象」卡同源 buildXiangContext,
		// 只导本盘四课三传在位地支的 类象/五行/方位/六亲/刑冲合害/长生旺衰 条目(非全库十二支),象意原文零改写。
		const xiangBranches = Array.isArray(_ctx.courseBranches) ? _ctx.courseBranches : [];
		const xiangLines = [];
		xiangBranches.forEach((z)=>{
			const cx = buildXiangContext(z, _ctx.dayGan, zhangshengElem);
			if(!cx){
				return;
			}
			// 在位标注(初/中/末传、N课上/下)——派生定位信息,便于 AI 对位取象。
			const roles = [];
			(_ctx.sanChuanBranches || []).forEach((b, i)=>{ if(b === z){ roles.push(`${['初', '中', '末'][i] || ''}传`); } });
			(_ctx.keUpBranches || []).forEach((b, i)=>{ if(b === z){ roles.push(`${i + 1}课上`); } });
			(_ctx.keDownBranches || []).forEach((b, i)=>{ if(b === z){ roles.push(`${i + 1}课下`); } });
			xiangLines.push(`◆ ${cx.branch}${cx.shenName ? `（${cx.shenName}）` : ''}${roles.length ? `——${roles.join('、')}` : ''}`);
			const rowParts = [];
			if(cx.wuxing){ rowParts.push(`五行：${cx.wuxing}${cx.wuxingXiang ? `（${cx.wuxingXiang.keyword}）` : ''}`); }
			if(cx.direction){ rowParts.push(`方位：${cx.direction}`); }
			if(cx.liuqin){ rowParts.push(`六亲：${cx.liuqin}`); }
			if(cx.zhangsheng){ rowParts.push(`${zhangShengKeyShort(cx.zhangshengElem)}·长生：${cx.zhangsheng}`); }
			if(cx.yima){ rowParts.push(`驿马：${cx.yima}`); }
			if(rowParts.length){ xiangLines.push(rowParts.join('　')); }
			if(cx.symbol){ xiangLines.push(`类象：${cx.symbol}`); }
			if(cx.relations && cx.relations.length){ xiangLines.push(`刑冲合害：${cx.relations.join('　')}`); }
			if(cx.relationNotes && cx.relationNotes.length){ xiangLines.push(`断用：${cx.relationNotes.map((r)=>`${r.type}—${r.note}`).join('；')}`); }
			if(cx.wuxingXiang){ xiangLines.push(`五行取象：人物：${cx.wuxingXiang.person}；身体：${cx.wuxingXiang.body}；事：${cx.wuxingXiang.affair}`); }
		});
		if(xiangLines.length){
			lines.push('[取象]');
			lines.push('（本盘四课三传在位地支类象，供合盘断之）');
			xiangLines.forEach((l)=>lines.push(l));
			lines.push('');
		}
	}

	// [七政] 段(v44 硬缺修):七政 tab 整层此前显示了完全导不出——日月五星临宫/五行/度/逆行/月将
	// 是大六壬七政四余合参的独立断法层。值与 tab 网格同源(buildQiZhengItems);无星历数据不产段(零字节变化)。
	const qizhengItems = buildQiZhengItems(chartObj).filter(item => item.branch && Number.isFinite(item.deg));
	if(qizhengItems.length){
		lines.push('[七政]');
		lines.push('| 七政 | 临支 | 五行 | 度数 | 逆行 | 备注 |');
		lines.push('| --- | --- | --- | --- | --- | --- |');
		qizhengItems.forEach((item)=>{
			const deg = item.deg != null ? `${item.deg.toFixed(0)}°` : '—';
			lines.push(`| ${item.name} | ${item.branch || '—'} | ${item.wx || '—'} | ${deg} | ${item.retro ? '逆' : '—'} | ${item.isYue ? '月将(太阳过宫)' : '—'} |`);
		});
		lines.push('');
	}

	return lines.join('\n').trim();
}
