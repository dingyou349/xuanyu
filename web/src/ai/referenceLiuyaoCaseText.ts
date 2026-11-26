/**
 * 事盘 AI 挂载格式：对照星阙 GuaZhanMain.buildGuaSnapshotText
 * 与 liuyaoSnapshotEx，使用同一个已计算并校验的卦象和判读结果。
 * 工作台导出仍使用 liuyaoSnapshotText 的完整格式，不由这里替换。
 */
// @ts-nocheck -- 断诀格式保留参考端 JS 结构，入口与现有快照共用真实性校验。
import { getGua64, getXunEmpty, LiuQi } from '../platform/liuyao/GuaConst.js';
import { littleEndian } from '../platform/liuyao/helper.js';
import { pureGuaOf } from '../platform/liuyao/LiuYaoEngine.js';
import { JIANYAO_ROLE, JIANYAO_DONG_NOTE, jianYaoSpanText } from '../platform/liuyao/LiuYaoConst.js';
import { LIUYAO_PRESETS } from '../platform/liuyao/liuyaoSchools.js';
import { guaLoreOf } from '../platform/liuyao/data/tianjiGuaLore.js';
import { doctrineSummaryFor } from '../platform/liuyao/data/liuyaoDoctrineCache.js';
import { liuyaoCoordinate, coordinateToNearestMinute } from '../platform/coordinateDegrees';
import { liuyaoGender, LIUYAO_GENDER_LABELS } from '../platform/liuyao/castFields';
import type { GuaScripture } from '../platform/liuyao/guaScripture';
import { buildLiuYaoSnapshotText, pushReferenceJue, type LiuYaoSnapshotInput } from '../renderers/liuyao/liuyaoSnapshotText';

function guaText(gua){
  if(!gua) return '';
  const ord = gua.ord !== undefined ? `第${gua.ord}卦` : '';
  const house = gua.house ? `${gua.house.name || ''}宫${gua.house.elem || ''}` : '';
  return `${ord} ${gua.name || ''} ${gua.desc || ''} ${house}`.trim();
}
function guaFromValues(values){
  return Array.isArray(values) && values.length === 6 && values.every(v => v === 0 || v === 1)
    ? getGua64(littleEndian(values)) : null;
}
function pushMdRows(lines, header, rows){
  lines.push(`| ${header.join(' | ')} |`);
  lines.push(`| ${header.map(() => '---').join(' | ')} |`);
  rows.forEach(cells => lines.push(`| ${cells.map(c => c === undefined || c === null || c === '' ? '—' : `${c}`).join(' | ')} |`));
}
function coordinate(value, axis){
  const n = liuyaoCoordinate(value, axis);
  if(n === undefined) return '';
  const rounded = coordinateToNearestMinute(n, axis === 'longitude' ? 'e' : 'n', axis === 'longitude' ? 'w' : 's');
  // Do not round the recorded coordinates to a different calculation source.
  return Math.abs(liuyaoCoordinate(rounded, axis) - n) < 1e-9 ? rounded : String(value);
}
function fieldTime(params){
  const date = String(params.date || '').replace(/\//g, '-');
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(params.time || ''));
  return date && match ? `${date} ${match[1].padStart(2, '0')}:${match[2]}:${match[3] || '00'}` : '';
}

function structLines(a, settings){
  const lines = ['', '[断卦结构]'];
  const presetLabel = LIUYAO_PRESETS[settings.school]?.label || (settings.school === 'custom' ? '自定义' : settings.school);
  lines.push(`流派：${presetLabel}`);
  if(a.palaceType) lines.push(`卦序：${a.palaceType.palace}宫·${a.palaceType.type}(世${a.palaceType.shi}应${a.palaceType.ying})`);
  if(a.guaXing && a.guaXing.ben) lines.push(`卦象：${a.guaXing.ben}${a.guaXing.bian ? '→' + a.guaXing.bian + '(卦变)' : ''}`);
  if(a.heHui && a.heHui.length) lines.push(`成局：${a.heHui.map(h => `${h.type}${h.zhis}${h.wuxing}${h.hasMoving ? '(有动)' : ''}`).join('、')}`);
  if(a.yongShen){
    const ys = a.yongShen;
    const loc = l => !l || !l.candidates || !l.candidates.length ? '不上卦' : l.candidates.map(c => `${c.pos}爻`).join('/');
    lines.push(`占测：${ys.label}　用神：${ys.yong}(${loc(ys.located.yong)})`);
    if(ys.secondary && ys.located && ys.located.secondary) lines.push(`次用神：${ys.secondary}(${loc(ys.located.secondary)})`);
    if(ys.roles) lines.push(`原神：${ys.roles.yuan}(${loc(ys.located.yuan)})　忌神：${ys.roles.ji}(${loc(ys.located.ji)})　仇神：${ys.roles.chou}(${loc(ys.located.chou)})`);
    if(ys.note) lines.push(`取用说明：${ys.note}`);
  }
  if(a.guaShen) lines.push(`卦身：${a.guaShen.body}${a.guaShen.onChart ? '(上卦)' : '(不上卦)'}`);
  const yaoRows = a.yaos.map((y, i) => {
    const liu = a.liuShen && a.liuShen[i] ? a.liuShen[i].liushen : '';
    const fu = (a.fushenAll && a.fushenAll[i]) || y.fushen;
    const fuTxt = fu && fu.liuqin ? `伏${fu.liuqin}${fu.zhi}${fu.wuxing}` : '';
    const sha = a.shenSha && a.shenSha.perYao && a.shenSha.perYao[i] ? (a.shenSha.perYao[i].shensha || []).join(',') : '';
    const sanCengPo = (y.sanCeng || []).filter(t => t === '岁破' || t === '日破');
    const stat = [y.yuePo ? '月破' : '', ...sanCengPo, y.xunKong ? (y.voidKind || '旬空') : '', y.ruMu ? '入墓' : '', y.changsheng === '长生' || y.changsheng === '帝旺' || y.changsheng === '绝' ? y.changsheng : ''].filter(Boolean).join(',');
    return [`第${y.pos}爻`, liu, y.zhi, y.wuxing, y.liuqin, y.shiYing, y.wangShuai, stat, fuTxt, sha];
  });
  pushMdRows(lines, ['爻', '六神', '地支', '五行', '六亲', '世应', '旺衰', '状态', '伏神', '神煞'], yaoRows);
  if(a.dongBian && a.dongBian.movingCount > 0){
    lines.push(`变卦：${a.dongBian.bianGua ? a.dongBian.bianGua.name : ''}${a.dongBian.guaFuYin ? '(卦伏吟)' : ''}${a.dongBian.guaFanYin ? '(卦反吟)' : ''}`);
    const rows = a.dongBian.moves.map(m => {
      const tags = [m.jinShen ? '进神' : '', m.tuiShen ? '退神' : '', m.fanYin ? '反吟' : '', m.fuYin ? '伏吟' : '', m.huiTou.sheng ? '回头生' : '', m.huiTou.ke ? '回头克' : '', m.huiTou.chong ? '回头冲' : '', m.huiTou.he ? '回头合' : '', m.huaKong ? '化空' : '', m.huaPo ? '化破' : '', m.huaMu ? '化墓' : '', m.huaJue ? '化绝' : ''].filter(Boolean).join('·');
      return [`第${m.pos}爻`, `${m.ben.liuqin}${m.ben.zhi}${m.ben.wuxing}`, `${m.bian.liuqin}${m.bian.zhi}${m.bian.wuxing}`, tags];
    });
    pushMdRows(lines, ['爻', '本卦', '变卦', '标记'], rows);
    if(Array.isArray(a.dongBian.blindEffects) && a.dongBian.blindEffects.length)
      lines.push(`盲派作用：${a.dongBian.blindEffects.map(e => `第${e.from}爻→第${e.to}爻(${e.toLiuqin || ''})${e.rel}`).join('、')}`);
  }
  return lines;
}

function duanJueLines(a){
	const out = ['[断诀命中]'];
	if(!a){ return out; }
	const e = a.env || {};
	out.push(`三层环境：太岁${e.taiSui || '—'}(岁破${e.suiPo || '—'})　月建${e.yueJian || '—'}(月破${e.yuePo || '—'})　日建${e.riZhi || '—'}(日破${e.riPo || '—'})`);
	// 开局信息与显示同源补齐:日辰纳音(断诀页开局卡显示,此前 AI 不见)。
	if(a.nayinDay){ out.push(`日辰纳音：${a.nayinDay.name}(${a.nayinDay.wuxing})`); }
	// 装卦「余气强」(settings.yuqi 开时逐爻标注,断诀/装卦表显示):
	if(Array.isArray(a.yaos)){
		const yq = a.yaos.filter((y)=>y && y.yuqiStrong).map((y)=>`第${y.pos}爻${y.zhi}`);
		if(yq.length){ out.push(`余气强：${yq.join('、')}(月建余气助之)`); }
	}
	// 典籍补齐派生(与显示层「世应·卦变·动态·间爻」同源):
	if(a.shiYingRel){ out.push(`世应关系：世${a.shiYingRel.shiPos}(${a.shiYingRel.shiYao.liuqin}${a.shiYingRel.shiYao.zhi})${a.shiYingRel.rel || '—'}应${a.shiYingRel.yingPos}(${a.shiYingRel.yingYao.liuqin}${a.shiYingRel.yingYao.zhi})${a.shiYingRel.bothVoid ? '·世应俱空' : ''}${a.shiYingRel.note ? '·' + a.shiYingRel.note : ''}`); }
	if(a.guaBianDuan){ out.push(`卦变：${a.guaBianDuan.ben}→${a.guaBianDuan.bian}·${a.guaBianDuan.duan}`); }
	if(a.dongTai){ out.push(`动态：${a.dongTai.tai}(${a.dongTai.count}爻动)${a.dongTai.note ? '·' + a.dongTai.note : ''}`); }
	// 间爻 = 世应中间两爻(随世位而定);逐爻带旺衰 / 动静 / 空破 / 对世对应的冲合生克,发动另起断语(与显示层同一串标签)。
	if(a.jianYao && a.jianYao.length){
		const pt = a.palaceType || {};
		const head = [jianYaoSpanText(pt.shi, pt.ying), JIANYAO_ROLE].filter(Boolean).join('·');
		const body = a.jianYao.map((j) => `第${j.pos}爻${j.liuqin}${j.zhi}${j.wuxing || ''}${(j.tags && j.tags.length) ? `[${j.tags.join('·')}]` : ''}`).join('、');
		out.push(`间爻：${body}(${head})${a.jianYao.some((j) => j.moving) ? `；${JIANYAO_DONG_NOTE}` : ''}`);
	}
	if(a.shiShen){ out.push(`世身：第${a.shiShen.pos}爻 ${a.shiShen.zhi}${a.shiShen.wuxing}${a.shiShen.liuqin}`); }
	// 日月生克逐爻(古法以日月为最重要外力):日辰/月建 对每爻 生扶克制冲合刑值墓。显示层新加,AI 同源补齐。
	if(a.riYue && a.riYue.perYao){
		const ry = a.riYue.perYao.filter((p)=>(p.day.tags.length || p.month.tags.length)).map((p)=>{
			const d = p.day.tags.map((t)=>t.t).join('');
			const m = p.month.tags.map((t)=>t.t).join('');
			return `第${p.pos}爻${p.gan}${p.zhi}${p.liuqin}[日:${d || '平'}·月:${m || '平'}]`;
		});
		if(ry.length){ out.push(`日月生克：${ry.join('　')}`); }
	}
	if(a.shenShaEx && a.shenShaEx.perYao){
		const ss = a.shenShaEx.perYao.filter((p)=>p.shensha.length).map((p)=>`第${p.pos}爻(${p.zhi}):${p.shensha.join('·')}`);
		if(ss.length){ out.push(`扩展/月令神煞：${ss.join('　')}`); }
	}
	if(a.yueLiuShenAnn && a.yueLiuShenAnn.perYao){
		const yl = a.yueLiuShenAnn.perYao.filter((p)=>p.hits.length).map((p)=>`第${p.pos}爻:${p.hits.join('·')}`);
		if(yl.length){ out.push(`月建六神：${yl.join('　')}`); }
	}
	const dj = a.duanJue;
	if(dj){
		if(dj.anDong && dj.anDong.length){ out.push(`暗动：${dj.anDong.map((p)=>`第${p}爻`).join('、')}`); }
		// 通例命中与断诀页同源补齐(此前显示有而 AI 不见):日破冲散/承刚/泄气/金锁八要素。
		if(dj.chongSan && dj.chongSan.length){ out.push(`日破冲散：${dj.chongSan.map((p)=>`第${p}爻`).join('、')}`); }
		if(dj.chengGang && dj.chengGang.length){ out.push(`承刚：${dj.chengGang.map((p)=>`第${p}爻`).join('、')}(阴居阳下)`); }
		(dj.xieQi || []).forEach((x)=>out.push(`泄气：第${x.pos}爻${x.duan}`));
		if(dj.jinSuoShi && dj.jinSuoShi.length){
			const on = dj.jinSuoShi.filter((el)=>el.on).map((el)=>el.k);
			out.push(`金锁八要素(世)：${on.length ? `命中 ${on.join('·')}` : '八项皆平'}`);
		}
		(dj.jueSheng || []).forEach((j)=>out.push(`绝处逢生：第${j.pos}爻${j.liuqin}(动爻${j.savers.join('/')}生之)`));
		(dj.heChong || []).forEach((j)=>out.push(`合处逢冲：第${j.pos}爻${j.liuqin}被日${j.by}`));
		if(dj.suiGuan){ out.push(`随鬼入墓：${dj.suiGuan.hits.map((h)=>`${h.kind}(第${h.pos}爻)`).join('、')}${dj.suiGuan.shaMu ? '·杀墓' : ''}`); }
		if(dj.zhuGui){ out.push(`助鬼伤身：${dj.zhuGui.duan}`); }
		if(dj.wuGui){ out.push('无鬼无气'); }
		if(dj.mieMo){ out.push(`四卦${dj.mieMo.kind}例(${dj.mieMo.season})`); }
		(dj.suiJinFu || []).forEach((ch)=>out.push(`碎金赋：${ch.kind}(第${ch.from}爻${ch.liuqin})${ch.notes.length ? '——' + ch.notes.join(';') : ''}`));
		(dj.feiFu || []).forEach((f)=>out.push(`飞伏：第${f.pos}爻${f.rel}${f.usable ? (f.usable.usable ? '(伏可用)' : '(伏难出)') : ''}`));
		if(dj.xinpaiShi){ out.push(`新派量化(世)：${dj.xinpaiShi.score}分→${dj.xinpaiShi.grade}`); }
		if(dj.xinpaiYong){ out.push(`新派量化(用神${dj.xinpaiYongLiuqin || ''})：${dj.xinpaiYong.score}分→${dj.xinpaiYong.grade}`); }
	}
	if(a.yingqi){
		a.yingqi.rules.concat(a.yingqi.byAsk || []).forEach((r)=>out.push(`应期·${r.rule}：${r.targets.join('/')}[${r.scope}]`));
	}
	return out;
}

function zhanleiLines(a, guaName, doctrine){
	const out = ['[占类断语]'];
	const lore = guaName ? guaLoreOf(guaName) : null;
	if(lore){ out.push(`历史占例：${lore.who}${lore.event},${lore.result}`); }
	// 古法进阶引擎产七项、断诀页也画七卡,快照此前只取「十六变」一行 —— 开了齿轮
	// 等于只多一行,其余六项 AI 完全看不到。按页面同口径逐项摘要(缺项不产行;齿轮关=整段零增)。
	if(a && a.gufa){
		const gf = a.gufa;
		if(gf.sixteenPos){ out.push(`十六变：第${gf.sixteenPos.step}变·${gf.sixteenPos.vname}${gf.sixteenPos.duan ? `(${gf.sixteenPos.duan})` : ''}`); }
		if(gf.shengJiang && gf.shengJiang.upYao && gf.shengJiang.downYao){
			const sj = gf.shengJiang;
			out.push(`升降(${sj.zhongqi})：${sj.upYao.name}=第${sj.upYao.pos}爻(${sj.upYao.zhi})${sj.upMatch ? '·得度' : '·阴阳反度(主退损)'}；${sj.downYao.name}=第${sj.downYao.pos}爻(${sj.downYao.zhi})${sj.keSheng ? `；动爻第${sj.keSheng.fromPos}爻克升爻,应${sj.keSheng.atZhi}月凶` : ''}`);
		}
		if(gf.guaSheng && (gf.guaSheng.hits || []).length){
			out.push(`卦生：卦身${gf.guaSheng.body}(${gf.guaSheng.bodyWx})生${gf.guaSheng.target} → ${gf.guaSheng.hits.map((h)=>`第${h.pos}爻${h.liuqin}${h.liushen ? `(${h.liushen})` : ''}`).join('、')}`);
		}
		if(gf.zhiFu && Array.isArray(gf.zhiFu.perFu) && gf.zhiFu.perFu.length){
			out.push(`直符四建：${gf.zhiFu.perFu.map((f)=>`${f.jian}${f.name}(${f.zhi}${f.wuxing})${(f.yaoPos || []).length ? `临第${f.yaoPos.join('/')}爻` : '不上卦'}`).join('；')}${gf.zhiFu.noneOn ? '；四直皆不上卦(所为先聚后相抛)' : ''}`);
		}
		if(gf.sanXian && Array.isArray(gf.sanXian.seg) && gf.sanXian.seg.length){
			out.push(`三限荣枯：${gf.sanXian.seg.map((sg)=>`${sg.side}·第${sg.pos}爻${sg.zhi}${sg.wuxing}${sg.liuqin}管${sg.years}年${sg.moving ? '·动' : ''}`).join('；')}`);
		}
		if(gf.baJie && gf.baJie.map){
			const m = gf.baJie.map;
			out.push(`八节卦气(${gf.baJie.jie})：${Object.keys(m).map((k)=>`${k}${m[k]}`).join(' ')}${gf.baJie.neiTai ? `；内卦气=${gf.baJie.neiTai.state || '—'}${gf.baJie.neiTai.isTai ? '(内胎之象)' : ''}` : ''}`);
		}
		if(gf.pastFuture && Array.isArray(gf.pastFuture.perYao) && gf.pastFuture.perYao.length){
			out.push(`过去未来(以卦身为界)：${gf.pastFuture.perYao.map((x)=>`${x.pos}爻${x.phase}`).join('、')}`);
		}
	}
	// WP-6:《断易天机》断语库按占测事项【有界摘要】入快照(总断门纲领 + 命中门 top-N,硬上限 20 条,每条带出处)。
	// 缓存已由 GuaZhanMain mount 预热(loadDoctrine);未载则省略(不阻断同步快照)。
	const askType = a && a.settings && a.settings.askType;
	const doctItems = doctrineSummaryFor(askType, doctrine, { perMen: 4, cap: 20 });
	doctItems.forEach((it) => out.push(`断语·${it.men}·${it.source}：${(it.text || '').replace(/\s+/g, ' ').slice(0, 70)}`));
	// 占天时古法(仅「天时占法」设为古法档时有;通行档 a.tianshi 为 null → 本块整体不出)。
	// 与上面 doctrine 摘要同段、同为「有界摘要 + 带出处」:天时本就是占类之一,不另开段头
	// —— 新增段头须同步登记 aiExport 的 preset 注册表,而这里并入既有段即可,零登记风险。
	// 🔴 必带「各家分列、不合成单一结论」的口径,否则 AI 会把互相冲突的各家判语当成一个结论。
	if(a && a.tianshi && Array.isArray(a.tianshi.houses) && a.tianshi.houses.length){
		out.push(`天时·古法分列(${a.tianshi.houses.length} 家;各家自成体系、彼此有冲突,不可合成单一结论)`);
		let n = 0;
		a.tianshi.houses.forEach((h)=>{
			h.hits.slice(0, 3).forEach((x)=>{
				if(n >= 12){ return; }
				out.push(`天时·${h.source}：${x.rule}(${x.detail})`);
				n += 1;
			});
		});
		(a.tianshi.notImplemented || []).forEach((ni)=>out.push(`天时·未采:${ni.source}(${ni.why})`));
	}
	return out;
}

/** Reference headless case output. The existing full formatter is the validation gate. */
export function buildReferenceLiuyaoCaseText(input: LiuYaoSnapshotInput, scriptures: (GuaScripture | undefined)[] = []): string {
  if(!input?.cast || !buildLiuYaoSnapshotText(input)) return '';
  const a = input.result, cast = input.cast, nongli = input.nongli || {}, params = input.params || {};
  const settings = a.settings;
  const nowGua = guaFromValues(cast.lines);
  if(!nowGua) return '';
  const time = fieldTime(params), yearGz = String((settings.yearBoundary === 'lunar' ? nongli.yearGZByLunar || nongli.yearJieqi || nongli.year || nongli.yearGanZi : nongli.yearJieqi || nongli.year || nongli.yearGanZi) || '').trim();
  const monthGz = String(nongli.monthGanZi || '').trim(), dayGz = String(nongli.dayGanZi || '').trim(), timeGz = String(nongli.time || nongli.timeGanZi || '').trim();
  const monthXunEmpty = monthGz.length >= 2 ? getXunEmpty(monthGz[0], monthGz[1]) : '';
  const dayXunEmpty = dayGz.length >= 2 ? getXunEmpty(dayGz[0], dayGz[1]) : '';
  const startTime = String(nongli.birth || time).trim();
  const lines = ['[起盘信息]'];
  if(time) lines.push(`日期：${time}`);
  if(params.zone) lines.push(`时区：${params.zone}`);
  const lon = coordinate(params.longitude ?? params.lon, 'longitude'), lat = coordinate(params.latitude ?? params.lat, 'latitude');
  if(lon && lat) lines.push(`经纬度：${lon} ${lat}`);
  const gender = liuyaoGender(params.gender);
  if(gender !== 'unknown') lines.push(`求测人性别：${LIUYAO_GENDER_LABELS[gender]}`);
  if(startTime) lines.push(`起卦时间：${startTime}${timeGz ? ` ${timeGz}时` : ''}`);
  if(yearGz || monthGz || dayGz || timeGz) lines.push(`干支：年${yearGz || '无'} 月${monthGz || '无'} 日${dayGz || '无'} 时${timeGz || '无'}`);
  if(monthXunEmpty || dayXunEmpty) lines.push(`旬空：月空${monthXunEmpty || '无'} 日空${dayXunEmpty || '无'}`);
  const values = cast.lines, hasMoving = cast.moving.length > 0;
  const huGua = guaFromValues([values[1], values[2], values[3], values[2], values[3], values[4]]);
  const bianGua = guaFromValues(values.map((v, i) => cast.moving.includes(i + 1) ? 1 - v : v));
  const cuoGua = guaFromValues(values.map(v => 1 - v));
  const zongGua = guaFromValues([...values].reverse());
  lines.push('', '[卦象]', `本卦：${guaText(nowGua)}`);
  if(huGua) lines.push(`互卦：${guaText(huGua)}`);
  if(hasMoving && bianGua) lines.push(`之卦(变卦)：${guaText(bianGua)}`);
  else if(!hasMoving) lines.push('之卦(变卦)：无动爻,卦不变');
  if(cuoGua) lines.push(`错卦(阴阳全变)：${guaText(cuoGua)}`);
  if(zongGua) lines.push(`综卦(上下颠倒)：${guaText(zongGua)}`);
  lines.push('', '[六爻与动爻]');
  // Time and direct-line headless casts have no page-populated `god` field.
  values.forEach((v, i) => lines.push(`第${i + 1}爻：${v === 1 ? '阳爻' : '阴爻'}${cast.moving.includes(i + 1) ? '（动）' : '（静）'}，爻名:${nowGua.yaoname[i]}`));
  const relOn = key => !Array.isArray(settings.relatedCards) || settings.relatedCards.includes(key);
  const pushRelated = (label, gua) => {
    if(!gua || !Array.isArray(gua.yaoname)) return;
    lines.push(`${label}逐爻（初→上）：`);
    gua.yaoname.forEach((nm0, i) => {
      const benElem = nowGua.house?.elem, lq = benElem && LiuQi[benElem]?.[nm0[1]];
      const nm = lq ? nm0.slice(0, 2) + lq + nm0.slice(4) : nm0;
      const v = gua.value[i], yinYang = v === 1 ? '阳爻' : v === 0 ? '阴爻' : '';
      lines.push(`第${i + 1}爻：${yinYang ? `${yinYang}，` : ''}爻名:${nm}`);
    });
  };
  if(hasMoving && bianGua && relOn('bian')) pushRelated('之卦(变卦)', bianGua);
  if(huGua && relOn('hu')) pushRelated('互卦', huGua);
  if(relOn('fu')) pushRelated('伏神卦(本宫首卦)', pureGuaOf(nowGua));
  if(zongGua && relOn('zong')) pushRelated('综卦', zongGua);
  if(cuoGua && relOn('cuo')) pushRelated('错卦', cuoGua);
  lines.push(...structLines(a, settings), '', '[卦辞与断语]');
  for (const [index, label] of ['本卦', '互卦', '之卦'].entries()) {
    const scripture = scriptures[index];
    if (!scripture) continue;
    lines.push(`${label}：${guaText(scripture)}`);
    if (scripture.卦辞) lines.push(`卦辞：${scripture.卦辞}`);
    if (scripture.彖) lines.push(`彖曰：${scripture.彖}`);
    if (scripture.象) lines.push(`象曰：${scripture.象}`);
    const yaoXiang = scripture.爻象 ?? [];
    (scripture.爻辞 ?? []).forEach((text, lineIndex) => {
      const xiang = yaoXiang[lineIndex] ? `；象曰：${yaoXiang[lineIndex]}` : '';
      lines.push(`第${lineIndex + 1}爻辞：${text}${xiang}`);
    });
    lines.push('');
  }
  pushReferenceJue(lines, false);
  lines.push('', ...duanJueLines(a), '', ...zhanleiLines(a, nowGua.name, input.doctrine));
  if(!input.doctrine) lines.push('断易天机占类断语：未取数（断语库未加载）');
  return lines.join('\n');
}
