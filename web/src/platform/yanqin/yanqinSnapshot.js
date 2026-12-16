// 演禽「演法」AI 快照:把右栏演法结果(起禽四禽/择日值日/占卜我彼/投胎 + 当前流派)
// 序列化成文本,追加到 xianqin 挂载快照,供 AI 分析/导出消费(单一真值源=引擎+store,所见即所得)。
import { Solar } from 'lunar-javascript';
import { isLunarJsYearReliable } from './lunarDomainGuard';
import { DIZHI } from './yanqinConst';
import { castQinChart, monthQin, toutaiDu, qinKeByWuxing, wuxingOfMansion } from './yanqinEngine';
import { resolveWoBi, resolveYanqinSettings, yanqinSchoolLabel, SANSUO_NOTE } from './yanqinSchools';
import { getYanqinSettings, getYanqinInputs } from './yanqinStore';
import { chaiziChart, STROKE_TO_YAO } from './chaiziEngine';
import { sanjiu, xiangXing, XIUYAO_IDX } from './xiuyaoEngine';
import { ZHIRI_JIXIONG } from './yanqinData';

function mod(n, m) { return ((n % m) + m) % m; }
const KE_TEXT = { meWin: '我克彼→吉(我胜)', theyWin: '彼克我→凶(彼胜)', meSheng: '我生彼→泄', theySheng: '彼生我→受助', peace: '比和→相持' };

function chaiziLines(inp) {
	if (!inp || !(Number(inp.num) >= 1)) { return ''; }
	const strokes = `${inp.strokes || ''}`.split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean);
	const yaos = strokes.map((x) => STROKE_TO_YAO[x]).filter(Boolean);
	const r = chaiziChart(Number(inp.num), yaos);
	return `[演法·拆字]\n报数 ${Number(inp.num)}${strokes.length ? `、笔顺 ${strokes.join('')}` : ''} → 遇星(彼)${r.yuXing.name}、主星(我)${r.zhuXing.name}${r.liuXing.length ? `;流星 ${r.liuXing.map((x) => x.name).join('→')}` : ''}`;
}

function xiuyaoLines(inp) {
	if (!inp || XIUYAO_IDX[inp.ming] === undefined) { return ''; }
	const sj = sanjiu(inp.ming);
	const xx = XIUYAO_IDX[inp.other] !== undefined ? xiangXing(inp.ming, inp.other) : null;
	const rel = xx ? `;对方本命宿 ${inp.other} → 相性 ${xx.key ? `${xx.key}(${xx.meaning})` : `距 ${xx.distance} 宿(${xx.meaning})`}` : '';
	return `[演法·宿曜]\n本命宿 ${sj.ming}(用户指定)· 业 ${sj.ye} · 胎 ${sj.tai}${rel}`;
}

// payload = parseFieldsDateTime 结果 {year,month,day,hour,...}
// options/override(可选):支持直接流派覆盖(对齐参考端)或归档盘 { settings, cast, mq }。
export function buildYanqinYanfaSnapshot(payload, options = undefined) {
	if (!payload || !Number.isFinite(payload.year) || payload.year === 0) { return ''; }
	const ov = options && typeof options === 'object' ? options : {};
	const baseSettings = ov.settings || getYanqinSettings();
	const s = resolveYanqinSettings(baseSettings, ov);
	const inputs = getYanqinInputs();
	const hourBranch = Math.floor((((payload.hour || 0) + 1) % 24) / 2);
	let lunarMonth = (payload.lunarMonth && payload.lunarMonth > 0) ? payload.lunarMonth : payload.month;
	if (!(payload.lunarMonth > 0) && isLunarJsYearReliable(payload.year)) {
		try { lunarMonth = mod(Math.abs(Solar.fromYmd(payload.year, payload.month, payload.day).getLunar().getMonth()) - 1, 12) + 1; } catch (e) { /* fallback */ }
	}
	const suppliedCast = Object.prototype.hasOwnProperty.call(ov, 'cast');
	const suppliedMq = Object.prototype.hasOwnProperty.call(ov, 'mq');
	const cast = suppliedCast ? ov.cast : castQinChart(payload.year, payload.month, payload.day, hourBranch, { useXun: s.xunOffset, huoYaoVariant: s.huoYaoVariant });
	if (!cast || !cast.dayQin || !cast.yearQin || !cast.hourQin) { return ''; }
	const mq = suppliedMq ? ov.mq : monthQin(payload.year, lunarMonth, s.monthVerse);
	const di = ZHIRI_JIXIONG.find((x) => x.head === cast.dayQin.name[0]) || {};
	const r = resolveWoBi(s);
	const ent = { shi: cast.hourQin, fan: cast.fanQin, dao: cast.daoJiang ? cast.daoJiang.zhuJiang : null };
	const me = ent[r.me]; const they = ent[r.they];
	const ke = (me && they) ? KE_TEXT[qinKeByWuxing(wuxingOfMansion(me, s.qinWuxing), wuxingOfMansion(they, s.qinWuxing))] : '—';
	const bird = toutaiDu(lunarMonth, hourBranch);
	const school = yanqinSchoolLabel(s);
	const lines = [
		`[演法·流派]\n${school};${r.note};月禽口诀${s.monthVerse}版、旬头位移${s.xunOffset ? '加' : '不加'}、活曜${s.huoYaoVariant}、禽星五行${s.qinWuxing === 'wangfu' ? '汪绂重配' : '七政'}`,
		`[演法·起禽]\n${cast.ganzhi}日 · ${cast.yuan}元${cast.jiang}将 · ${cast.weekday}曜;年禽${cast.yearQin.name}、月禽${mq ? mq.name : '未取数'}、日禽${cast.dayQin.name}、时禽${cast.hourQin.name}、翻禽${cast.fanQin ? cast.fanQin.name : '未取数'}${cast.daoJiang ? '、倒将' + cast.daoJiang.zhuJiang.name : ''}${cast.huoYao ? '、活曜' + cast.huoYao.name : ''}`,
		`[演法·择日]\n值日宿 ${cast.dayQin.name}(${di.nature || '—'});宜${di.yi || '—'}/忌${di.ji || '—'}`,
		`[演法·占卜]\n三传:日${cast.dayQin.name}/时${cast.hourQin.name}/翻${cast.fanQin ? cast.fanQin.name : '未取数'};我${me ? me.name : '—'}/彼${they ? they.name : '—'} → ${ke}${SANSUO_NOTE[s.sansuo] ? `;${SANSUO_NOTE[s.sansuo]}` : ''}`,
		`[演法·投胎]\n农历${lunarMonth}月${DIZHI[hourBranch]}时 → ${bird}`,
		chaiziLines(ov.chaizi || inputs.chaizi),
		xiuyaoLines(ov.xiuyao || inputs.xiuyao),
	].filter(Boolean);
	return lines.join('\n');
}
