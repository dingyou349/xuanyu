/** 星阙 Windows v3.16.0 components/cntradition/BaZi.js 的快照格式化。
 * 原版 SHA-256 0d6068cfaa41df122b44104be656621a35a31ef6c97817c1c9cd105b390275d0。
 * 保留本仓档案选项、实际天医口径和旧盘卦象适配。
 */
// @ts-nocheck
import { buildTimeBasisLine } from "./timeBasisLine";
import { baziAgeText, baziAgeValue } from "./baziAgeText";
import { addDisplayYears, parseDateParts, parseYearFromDateStr } from "./dateStrSafe";
import { filterShenShaByGroups, sanqiArrangement } from "../../../platform/zeri/baziShenShaLocal.js";
import { isSouthLatitude, getSelfZuo } from "./baziLunarLocal";
import { Solar } from "lunar-javascript";
import { buildFlowMonthsByYear, buildFlowDays, buildFlowHours, baziAdjustJieqiValue, latitudeJieqiShiftDays } from "../../../platform/zeri/baziLunarLocal.js";
import { isLunarJsYearReliable } from "../../../platform/zeri/lunarDomainGuard.js";
import { buildBaziGuaShiLines } from "../../baziGuaShi";
import {
  BAZI_JAVA_DOMAIN_NOTE,
  baziYearOutOfLocalDomain,
  leapPrefix,
  selectedBaziPeriod,
  gzText,
  gzDetailText,
  gzCells,
  buildBaziPeriodLines,
} from "./baziSnapshotPeriods";

function buildBaziSnapshotText(params, result){
	const bazi = result && result.bazi ? result.bazi : {};
	const four = bazi.fourColumns || {};
	const lines = [];
	const labelMap = {
		gender: {
			'-1': '未知',
			'0': '女',
			'1': '男',
		},
		timeAlg: {
			'0': '真太阳时',
			'1': '直接时间',
			'2': '春分定卯时',
			'3': '平太阳时(仅经度)',
		},
		adjustJieqi: {
			'0': '不调整节气',
			'1': '节气按纬度调整',
		},
	};
	const getGz = (item)=>{
		if(!item){
			return '';
		}
		return item.ganzhi || item.ganzi || item.ganZhi || '';
	};
	const formatLabel = (dictName, value)=>{
		const dict = labelMap[dictName] || {};
		const key = `${value}`;
		if(dict[key] !== undefined){
			return dict[key];
		}
		return value;
	};
	const getNongliLine = (nongli)=>{
		if(!nongli){
			return '';
		}
		const leap = leapPrefix(nongli);
		return `${nongli.year || ''}年${leap}${nongli.month || ''}${nongli.day || ''}`;
	};
	const appendIf = (label, value)=>{
		if(value === undefined || value === null || value === ''){
			return;
		}
		lines.push(`${label}：${value}`);
	};
	const collectGodNames = (node)=>{
		if(!node){
			return [];
		}
		const all = [];
		if(Array.isArray(node.goodGods)){
			all.push(...node.goodGods);
		}
		if(Array.isArray(node.neutralGods)){
			all.push(...node.neutralGods);
		}
		if(Array.isArray(node.badGods)){
			all.push(...node.badGods);
		}
		// 神煞分组过滤(所见即所得:快照与面板同一 groups;默认全开=原样零回归)。
		return filterShenShaByGroups(all.filter(Boolean), params && params.shenshaGroups);
	};
	const gzGodText = (zhu)=>{
		if(!zhu){
			return '无';
		}
		const whole = collectGodNames(zhu);
		const stem = collectGodNames(zhu.stem);
		const branch = collectGodNames(zhu.branch);
		const taiSui = zhu.branch && Array.isArray(zhu.branch.taisuiGods) ? zhu.branch.taisuiGods.filter(Boolean) : [];
		const wholeTxt = whole.length ? whole.join('、') : '无';
		const stemTxt = stem.length ? stem.join('、') : '无';
		const branchTxt = branch.length ? branch.join('、') : '无';
		const taiSuiTxt = taiSui.length ? taiSui.join('、') : '无';
		return `整柱=${wholeTxt}；天干=${stemTxt}；地支=${branchTxt}；太岁=${taiSuiTxt}`;
	};
	let baziGender = bazi && bazi.gender === 'Female' ? '坤造' : (bazi && bazi.gender === 'Male' ? '乾造' : '');
	if(!baziGender){
		if(Number(params.gender) === 0){
			baziGender = '坤造';
		}else if(Number(params.gender) === 1){
			baziGender = '乾造';
		}
	}

	lines.push('[起盘信息]');
	appendIf('日期', `${params.date} ${params.time}`);
	appendIf('时区', params.zone);
	appendIf('经纬度', `${params.lon} ${params.lat}`);
	appendIf('性别', formatLabel('gender', params.gender));
	appendIf('时间算法', formatLabel('timeAlg', params.timeAlg));
	lines.push(buildTimeBasisLine({ timeAlg: params.timeAlg, lateZiHourUseNextDay: params.lateZiHourUseNextDay, after23NewDay: params.after23NewDay }));
	if(Number(params.timeAlg) === 0 || Number(params.timeAlg) === 3){
		lines.push(params.jieqiFrame === 'absolute'
			? '交节比较：按绝对时刻（年柱、月柱、起运拿出生的钟表时刻比交节；真太阳时只定日柱、时柱）'
			: '交节比较：按真太阳时（年柱、月柱、起运都拿换算后的出生时刻比交节）');
	}
	const adjustJieqiRaw = params.adjustJieqi;
	if(adjustJieqiRaw === undefined || adjustJieqiRaw === null || adjustJieqiRaw === ''){
		appendIf('节气修正', adjustJieqiRaw);
	}else if(baziAdjustJieqiValue(adjustJieqiRaw) === 1){
		const shiftDays = latitudeJieqiShiftDays({ adjustJieqi: 1, lat: params.lat, gpsLat: params.gpsLat, latitude: params.latitude });
		const daysText = `${Math.round(Math.abs(shiftDays) * 100) / 100}`;
		appendIf('节气修正', shiftDays === 0
			? '节气按纬度调整（出生纬度在回归线以内或极圈以外，节气不平移）'
			: `节气按纬度调整（以北纬 / 南纬 35° 为准，每度 2 天：本盘节气整体${shiftDays > 0 ? '推后' : '提前'} ${daysText} 天，年柱、月柱、起运随之）`);
	}else{
		appendIf('节气修正', formatLabel('adjustJieqi', 0));
	}
	appendIf('命造', baziGender);
	// 公元前与万年以后的年份由计算服务排盘:本地才有的派生层与几项口径在这一域没有应用 —— 如实写出,不让 AI 以为已按所选口径算
	// 按出生年份判(与左栏置灰同一依据);年代域内本地没算出、退到计算服务的,另写一句,不冒称「公元前 / 万年以后」
	const javaDomain = !!result && !result.local && baziYearOutOfLocalDomain(params);
	const javaFallback = !!result && !result.local && !javaDomain;
	if(javaDomain){
		lines.push(BAZI_JAVA_DOMAIN_NOTE);
	}else if(javaFallback){
		lines.push('本盘说明：本地排盘没算出，这一盘由计算服务排出——五行力量、格局·用神、月令司令三段不出；天医口径、藏干版本、月律分野、主用流派、起运精度、禄刃定格未应用');
	}
	const nongli = bazi && bazi.nongli ? bazi.nongli : {};
	const nltxt = getNongliLine(nongli);
	const clockTm = nongli.clockTime || `${params.date} ${params.time}`;
	const solarTm = nongli.solarTime || nongli.birth || `${params.date} ${params.time}`;
	lines.push(`农历：${nltxt || '未知'}`);
	// 生肖归属(立春 / 正月初一)此前只在页面卡片上出现,快照没有 —— AI 只能自己猜岁首,
	// 而两档在正月初一与立春之间出生的人正好差一个生肖。缺档按页面缺省(立春)。
	const zodiacByLunar = `${params.zodiacBoundary || ''}` === 'lunar';
	const shengXiao = zodiacByLunar ? nongli.shengXiaoLunar : nongli.shengXiaoLichun;
	if(shengXiao){
		lines.push(`生肖：${shengXiao}（岁首=${zodiacByLunar ? '正月初一' : '立春'}）`);
	}
	lines.push(`钟表时间：${clockTm || '未知'}　真太阳时：${solarTm || '未知'}`);
	const jiedelta = nongli.jiedelta || '';
	const chef = nongli.chef || '';
	const tiaohou = Array.isArray(bazi.tiaohou) ? bazi.tiaohou.join('，') : '';
	const fixedLine = [jiedelta, chef].filter(Boolean).join('，');
	const fixedBase = (fixedLine || '立春后信息：无').replace(/[；，\s]+$/g, '');
	lines.push(`${fixedBase}； 调候：${tiaohou || '无'}`);

	lines.push('');
	lines.push('[四柱与三元]');
	// 每柱行尾补明细括注（藏干/纳音/星运/自坐/空亡，中栏四柱板同源）；行首「干支+干支十神」前缀逐字不动（段内纯增）。
	const dayGanCell = four.day && four.day.stem ? four.day.stem.cell : '';
	// 加「纳音长生」列:按纳音古法论命时缺「纳音坐支长生」判据(此前只写纳音名)。
	lines.push('| 柱 | 干支 | 藏干 | 十神 | 纳音 | 纳音长生 | 星运 | 自坐 | 空亡 |');
	lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
	[['年柱', four.year], ['月柱', four.month], ['日柱', four.day], ['时柱', four.time]].forEach(([label, zhu])=>{
		const c = gzCells(zhu, dayGanCell, params && params.phaseType);
		lines.push(`| ${label} | ${c.ganzhi} | ${c.cang} | ${c.shishen} | ${c.naying} | ${c.nayingPhase} | ${c.xingYun} | ${c.ziZuo} | ${c.kong} |`);
	});
	lines.push(`胎元：${gzText(four.tai)}`);
	// 南纬出生标明月令口径(北纬不输出)
	if(isSouthLatitude(params)){
		lines.push(`南半球月令：${params && params.southMonth === 'chong' ? '对冲(月支取对冲之支)' : '不对冲(月柱同北半球)'}`);
	}
	// 公元前等回退 Java 的域:请求体把「通行版」映射为 Java 的 xingming(同式),两个年代域同一口径
	const _mgLabel = ({ shufa: '子平数法', fengyou: '星命式（逢酉安身）' })[params && params.minggongMethod] || '通行版';
	lines.push(`命宫：${gzText(four.ming)}（起法：${_mgLabel}）`);
	lines.push(`身宫：${gzText(four.shen)}`);
	// 十二串宫(中栏四柱板「串宫」芯片,快照曾恒缺——同段胎元/命宫/身宫都有独漏此项):
	// 支为主,星/神煞/卦 best-effort 随源(仅后端盘带),字段与 ZhuMing12 组件同源;缺 zhi 不产行。
	const m12 = four.ming12 || {};
	if(m12.zhi){
		const m12Extra = [m12.star, (Array.isArray(m12.gods) && m12.gods.length) ? m12.gods.join('，') : '', m12.gua]
			.filter(Boolean).join('；');
		lines.push(`十二串宫：${m12.zhi}${m12Extra ? `（${m12Extra}）` : ''}`);
	}

	lines.push('');
	lines.push('[神煞（四柱与三元）]');
	lines.push(`天医口径：${(javaDomain || javaFallback) ? '未应用所选口径（按计算服务排出的神煞）' : ((four.tianyiSchool ?? params?.options?.tianyiSchool ?? params?.tianyiSchool) === 'ziping' ? '子平（月支退一位，无地医）' : '协纪辨方书（正月起戌顺行，地医为其对冲）')}`);
	lines.push(`年柱：${gzGodText(four.year)}`);
	lines.push(`月柱：${gzGodText(four.month)}`);
	lines.push(`日柱：${gzGodText(four.day)}`);
	lines.push(`时柱：${gzGodText(four.time)}`);
	lines.push(`胎元：${gzGodText(four.tai)}`);
	lines.push(`命宫：${gzGodText(four.ming)}`);
	lines.push(`身宫：${gzGodText(four.shen)}`);
	// 三奇的排布顺逆(神煞名只记「三奇」):《三命通会》〈论三奇〉以年月日时顺布为吉
	const sanqi = sanqiArrangement(four);
	if(sanqi.length){
		lines.push(`三奇排布：${sanqi.map((x)=>`${x.pillars}${x.stems}（${x.set}）${x.order}${x.note ? `——${x.note}` : ''}`).join('；')}（《三命通会》〈论三奇〉）`);
	}

	if(bazi.wuxingStat && Array.isArray(bazi.wuxingStat.scores) && bazi.wuxingStat.scores.length){
		const st = bazi.wuxingStat;
		lines.push('');
		lines.push('[五行力量]');
		lines.push(st.cangVersion === 'fenye'
			? '（分野加权：天干100/本气100/中气60/余气30；月柱仅当令司令吃月令×1.5，余月支藏干不加月乘）'
			: '（通行示例权重：天干100/本气100/中气60/余气30/月令×1.5）');
		lines.push('| 五行 | 占比 |');
		lines.push('| --- | --- |');
		st.scores.forEach((s)=>{ lines.push(`| ${s.label} | ${s.percent}% |`); });
		lines.push(`最旺：${st.dominant}　最弱：${st.weakest}`);
		if(st.dayMaster){
			lines.push(`日主${st.dayMaster.element}：${st.dayMaster.verdict}（同党印比 ${st.dayMaster.samePercent}% · 异党 ${Math.round((100 - st.dayMaster.samePercent) * 10) / 10}%）`);
		}
		if(st.dimensions){
			const d = st.dimensions;
			lines.push(`三维分列：${d.summary}`);
			if(d.deLing){ lines.push(`· 得令：月令${d.deLing.state}（${d.deLing.score > 0 ? '+' : ''}${d.deLing.score}）`); }
			if(d.deDi && d.deDi.roots && d.deDi.roots.length){
				lines.push(`· 得地：${d.deDi.roots.map((r)=>`${r.pillar}${r.branch}(${r.type})`).join('、')}（+${d.deDi.score}）`);
			}else{
				lines.push('· 得地：四支无根（虚浮）');
			}
			if(d.deShi && d.deShi.count){
				lines.push(`· 得势：${d.deShi.stems.map((s)=>`${s.pillar}${s.gan}(${s.rel})`).join('、')}（+${d.deShi.score}）`);
			}else{
				lines.push('· 得势：印比不透干');
			}
		}
	}

	if(bazi.gejuYongShen && (bazi.gejuYongShen.geju || bazi.gejuYongShen.yongshen)){
		const gy = bazi.gejuYongShen;
		const SCHOOL_LABEL = { zonghe: '传统综合', fuyi: '扶抑派', geju: '格局派', tiaohou: '调候派', bingyao: '病药派', mangpai: '盲派', nayin: '纳音古法', tongguan: '通关派' };
		lines.push('');
		lines.push('[格局·用神]');
		lines.push(`当前主用流派：${SCHOOL_LABEL[(params && params.school)] || '传统综合'}（各派取用可异，下列多派对照）`);
		if(gy.geju){
			lines.push(`格局：${gy.geju.name}（月令${gy.geju.tenGod || '—'}·${gy.geju.via}）`);
			if(params && params.luRenGe === 'benqi'){
				lines.push('禄刃定格：按月令本气比劫（月令本气是比肩即建禄格、是劫财即阳刃格，阴干、四库月同论）');
			}
		}
		if(gy.chengBai){
			lines.push(`成败：${gy.chengBai.verdict}——${gy.chengBai.reason}（${gy.chengBai.note}）`);
		}
		if(Array.isArray(gy.schools) && gy.schools.length){
			lines.push('多派用神对照：');
			lines.push('| 流派 | 喜用 | 忌 | 备注 |');
			lines.push('| --- | --- | --- | --- |');
			gy.schools.forEach((s)=>{
				lines.push(`| ${s.school}${s.verdict ? `·${s.verdict}` : ''} | ${(s.xi && s.xi.join('·')) || '—'} | ${(s.ji && s.ji.length ? s.ji.join('·') : '—')} | ${s.note} |`);
			});
		}else if(gy.yongshen){
			const yo = gy.yongshen;
			lines.push(`用神（${yo.school}·${yo.verdict}）：喜用 ${yo.xi.join('·') || '—'}　忌 ${yo.ji.join('·') || '—'}`);
			lines.push(`说明：${yo.note}`);
		}
		if(Array.isArray(gy.bianGe) && gy.bianGe.length){
			lines.push('疑似变格（需复核）：');
			gy.bianGe.forEach((b)=>{
				lines.push(`· ${b.type}·${b.name}（${b.cond}）→ 若成立用${b.yong}、忌${b.bei}；${b.note}`);
			});
		}
		if(Array.isArray(gy.zaGe) && gy.zaGe.length){
			lines.push('杂格（正格优先，需复核填实刑冲；虚邀暗冲类附真/假判定）：');
			gy.zaGe.forEach((b)=>{
				const tag = b.quality ? `【${b.quality}${b.broken && b.broken.length ? `·${b.broken.join('、')}` : ''}】` : '';
				lines.push(`· ${b.name}${tag}（${b.cond}）：${b.note}`);
			});
		}
	}

	if(bazi.mangpai && Array.isArray(bazi.mangpai.cells)){
		const mp = bazi.mangpai;
		lines.push('');
		lines.push('[盲派结构]');
		lines.push('（象法·参考，与扶抑/格局体系不同）');
		lines.push(`宾主：${mp.cells.map((c)=>`${c.label}${c.role}(${c.gan}${c.zhi})`).join(' ')}`);
		if(mp.zuogong && mp.zuogong.length){
			lines.push('做功路线：');
			mp.zuogong.forEach((z)=>lines.push(`· ${z.text}`));
		}else{
			lines.push('做功：主位之体未直接取宾位之用（多看刑冲合害引动）。');
		}
		if(mp.feishen && mp.feishen.length){ lines.push(`废神：${mp.feishen.join('、')}`); }
	}

	if(bazi.fenYe && bazi.fenYe.ruler){
		const fy = bazi.fenYe;
		lines.push('');
		lines.push('[月令司令（分野）]');
		lines.push(`版本：${fy.versionLabel}`);
		lines.push(`节后 ${fy.daysAfterJie} 日，当令：${fy.ruler.gan}（${fy.ruler.pos}）`);
		lines.push(`轮值：${fy.segments.map((s)=>`${s.gan}${s.pos}${s.days}日`).join(' → ')}`);
	}

	// [干支合冲] legacy 天干/地支两 tab 的刑冲合害全表,快照曾恒缺。字段与 GanHeCong/ZiHeCong
	// 组件同源(four.ganHe/ganCong + ziHe6合/ziHe3拱/ziHui会/ziXing刑/ziCong冲/ziCuan穿/ziPo破);全空不产段。
	const relLine = (label, rec)=>{
		const parts = [];
		Object.keys(rec || {}).forEach((key)=>{
			const ary = rec[key];
			if(Array.isArray(ary) && ary.length){
				parts.push(`${ary.map((item)=>`${(item && item.cell) || ''}（${(item && item.zhu) || ''}）`).join(' ')}→${key}`);
			}
		});
		return parts.length ? `${label}：${parts.join('；')}` : '';
	};
	const heCongLines = [
		relLine('干合', four.ganHe), relLine('干冲', four.ganCong),
		relLine('支合', four.ziHe6), relLine('支拱', four.ziHe3), relLine('支会', four.ziHui),
		relLine('支刑', four.ziXing), relLine('支冲', four.ziCong), relLine('支穿', four.ziCuan), relLine('支破', four.ziPo),
	].filter(Boolean);
	if(heCongLines.length){
		lines.push('');
		lines.push('[干支合冲]');
		lines.push(...heCongLines);
	}

	const guaLines = buildBaziGuaShiLines(four);
	if(guaLines.length){
		lines.push('', '[卦释]');
		if(params && params.guaScheme === 'fangwei'){
			lines.push('配卦：天干按方位（甲乙震、丙丁离、庚辛兑、壬癸坎，戊己按月令寄四维：春夏戊巽己坤、秋冬戊乾己艮），地支按二十四方位');
		}
		lines.push(...guaLines);
	}

	// 小运(legacy 小运 tab,快照曾恒缺):逐年小运/流年并列,字段与 SmallDirection 同源(d.direct/d.yearGanzi)。
	const smallDirs = Array.isArray(bazi.smallDirection) ? bazi.smallDirection : [];
	if((bazi.mainDirection && bazi.mainDirection.length) || smallDirs.length){
		lines.push('');
		lines.push('[大运]');
		// 起运(页面信息面板恒显;精度随「起运精度」档):快照此前只有逐步起运年 → AI 不知几岁几月起运,且精度齿轮无处落地。
		if(bazi.directInfo){ lines.push(`起运：${bazi.directInfo}`); }
		if(bazi.mainDirection && bazi.mainDirection.length){
			// 同构逐条行改 GFM 表（紫微宫位总览范式）：段头/值表达式零变更
			// （第N步/item.year/getGz 逐字复用），仅排版骨架换表头+分隔行+数据行；归一器/docx/PDF 表块直通。
			lines.push('| 步序 | 起运年 | 干支 |');
			lines.push('| --- | --- | --- |');
			// 起运前那一格(本地引擎的第 0 项,干支为空)单列,真正的大运从第 1 步编起 —— 与「流年行运概略」板块序一致
			let step = 0;
			bazi.mainDirection.forEach((item)=>{
				const y = item.year !== undefined ? `${item.year}` : '';
				const gz = getGz(item);
				if(!gz){
					lines.push(`| 起运前 | ${y} | 未起运（行小运） |`);
					return;
				}
				step += 1;
				lines.push(`| 第${step}步 | ${y} | ${gz} |`);
			});
		}
		if(smallDirs.length){
			// 表头此前恒写「周岁」,而 d.age 是虚岁(出生=1 岁,与页面小运表同源)——
			// AI 按周岁读会整体差一岁。改为跟「年龄」档(虚岁默认 / 周岁 = 虚岁 −1),表头与数值同一口径。
			const realAge = `${params.ageStyle || ''}` === 'real';
			lines.push('小运（逐年，与流年并列）：');
			lines.push(`| 年份 | ${realAge ? '周岁' : '虚岁'} | 小运 | 流年 |`);
			lines.push('| --- | --- | --- | --- |');
			smallDirs.forEach((dir)=>{
				const d = dir || {};
				const sub = d.direct || {};
				const yr = d.yearGanzi || {};
				const ageVal = d.age === undefined || d.age === null || !Number.isFinite(Number(d.age))
					? '无'
					: baziAgeValue(d.age, realAge ? 'real' : 'nominal');
				lines.push(`| ${d.year !== undefined ? d.year : '无'} | ${ageVal} | ${sub.ganzi || '无'} | ${yr.ganzi || '无'} |`);
			});
		}
	}

	if(bazi.direction && bazi.direction.length){
		lines.push('');
		lines.push('[流年行运概略]');
		// 每板块「概略+流年」两行并为一表行：值表达式逐字复用
		// （startYear/startAge/dayunGz/yearGzs 组装式不动），旧行标签词（起始年/起始年龄/大运/流年）上移表头。
		lines.push('| 板块 | 起始年 | 起始年龄 | 大运 | 流年 |');
		lines.push('| --- | --- | --- | --- | --- |');
		// 起始年龄随「年龄」档(虚岁默认「N岁」逐字不变 / 周岁「N−1周岁」),与上面小运表同一口径 —— 此前恒写虚岁。
		const overviewAgeStyle = `${(params && params.ageStyle) || ''}` === 'real' ? 'real' : 'nominal';
		bazi.direction.forEach((block, idx)=>{
			const startYear = block && block.startYear !== undefined ? `${block.startYear}` : '';
			const startAge = block && block.age !== undefined ? baziAgeText(block.age, overviewAgeStyle) : '';
			const dayunGz = getGz(block ? block.mainDirect : null);
			const startYearNum = block && block.startYear !== undefined ? Number(block.startYear) : null;
			const yearGzs = (block && block.subDirect && block.subDirect.length ? block.subDirect : [])
				.map((sub, subIdx)=>{
					const gz = getGz(sub);
					if(!gz){
						return '';
					}
					const yearNum = Number.isFinite(startYearNum) ? addDisplayYears(startYearNum, subIdx) : null;   // 跨公元纪元不出 0 年
					if(Number.isFinite(yearNum)){
						return `${yearNum}-${gz}`;
					}
					return gz;
				})
				.filter(Boolean);
			lines.push(`| 板块${idx + 1} | ${startYear} | ${startAge} | ${dayunGz} | ${yearGzs.join(' ')} |`);
		});
	}

	// 多运限（批A）：仅挂载「每技法设置」显式选了流年/流月/流日/流时时追加；缺省不追加 → 快照与现状逐字一致。
	const period = selectedBaziPeriod(params);
	if(period){
		const periodLines = buildBaziPeriodLines(bazi, period, params);
		if(periodLines.length > 0){
			lines.push(...periodLines);
		}
	}
	return lines.join('\n');
}

export { buildBaziSnapshotText };

