// @ts-nocheck
/** astroAiSnapshot 推运族生辰/当前时点/方法说明辅助函数（拆自原版 utils/astroAiSnapshot.js）。 */
import { parseLocalDateTimeMs } from "../../../platform/calendar/dateTimeParse";
import * as AstroConst from "../../../renderers/astroClassical/astroConst";
import { polarMcOf, POLAR_MC_NOTE } from "../../../renderers/astroClassical/wholeSignRulers";

// ══════════════════════════════════════════════════════════════════════════════
// [YB 星运族共享] 21 个推运键的三段补厚单源(此前 5 份重复生辰块各写各的且多数键零盘境,
// AI 拿不到"在分析谁的盘/现在处于何时")。builder 侧在快照头部 prepend 三组行;
// 段名(起盘信息/当前时点/方法说明)须与 aiExport PRESET 登记一致(roundtrip 哨兵守)。
// ══════════════════════════════════════════════════════════════════════════════

// 盘主生辰+黄道宫制盘型 裸行(口径=AstroDirectMain.appendBirthAndChartInfo 同源合并版)。
// 两种用法:A 组零盘境键用包装版自成 [起盘信息] 段;B/C 组已有 [本命盘配置] 段的键把裸行
// 并入该段头部(段内纯增,避免与 C 组既有 [起盘信息](推运时间语义)撞段名)。
export function buildPredictiveBirthLines(chartObj){
	const obj = chartObj || {};
	const params = obj.params || {};
	const chart = obj.chart || {};
	const lines = [];
	if(params.birth){
		lines.push(`出生时间：${params.birth}${chart.dayofweek ? ` ${chart.dayofweek}` : ''}`);
	}
	if(chart.nongli && chart.nongli.birth){
		lines.push(`真太阳时：${chart.nongli.birth}`);
	}
	if(params.lon || params.lat){
		lines.push(`经纬度：${`${params.lon || ''} ${params.lat || ''}`.trim()}`);
	}
	if(params.zone !== undefined && params.zone !== null && params.zone !== ''){
		lines.push(`时区：${params.zone}`);
	}
	const zodiacalRaw = chart.zodiacal || AstroConst.ZODIACAL[`${params.zodiacal}`];
	if(zodiacalRaw){
		const ayanKey = params.siderealAyanamsa || chart.siderealAyanamsa || '';
		const zodiacalTxt = typeof AstroConst.zodiacalDisplayText === 'function'
			? AstroConst.zodiacalDisplayText(zodiacalRaw, ayanKey)
			: zodiacalRaw;
		lines.push(`黄道：${zodiacalTxt}`);
	}
	const hsys = AstroConst.HouseSys[`${params.hsys}`] || chart.hsys;
	if(hsys){
		lines.push(`宫制：${hsys}`);
	}
	if(polarMcOf(chart)){
		lines.push(POLAR_MC_NOTE);
	}
	if(chart.isDiurnal !== undefined && chart.isDiurnal !== null){
		lines.push(`盘型：${chart.isDiurnal ? '日生盘' : '夜生盘'}`);
	}
	return lines;
}

// [起盘信息] 包装版(A 组零盘境键用):无任何盘境数据 → 返 [](不产空段头,免 available 误报)。
export function buildPredictiveBirthHeaderLines(chartObj){
	const lines = buildPredictiveBirthLines(chartObj);
	if(!lines.length){
		return [];
	}
	return ['[起盘信息]', ...lines, ''];
}

// 出生钟面按盘上的时区解释；无可用时区时沿用设备本地时间，与 v3.12 一致。
function birthInstantMsInZone(birth, zone){
	const localMs = parseLocalDateTimeMs(birth);
	const m = typeof zone === 'string' ? /^([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(zone) : null;
	if(!m || !Number.isFinite(localMs)){ return localMs; }
	const zoneSec = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4] || 0));
	const tzoMin = new Date(localMs).getTimezoneOffset();
	return localMs - tzoMin * 60000 - zoneSec * 1000;
}

// [当前时点] 基线两行(导出时刻+盘主当前年龄);各键 timeline 定位行经 extraLines 追加
// (如「当前处于 X 限,距切换 Y」——由各 builder 用自己的时间轴自算)。
export function buildCurrentMomentLines(chartObj, extraLines){
	const obj = chartObj || {};
	const params = obj.params || {};
	const now = new Date();
	const pad2m = (n)=>(n < 10 ? `0${n}` : `${n}`);
	const lines = [`导出时刻：${now.getFullYear()}-${pad2m(now.getMonth() + 1)}-${pad2m(now.getDate())} ${pad2m(now.getHours())}:${pad2m(now.getMinutes())}`];
	if(params.birth){
		const birthMs = birthInstantMsInZone(params.birth, params.zone);
		if(!Number.isNaN(birthMs)){
			const age = (now.getTime() - birthMs) / (365.2425 * 24 * 3600 * 1000);
			if(Number.isFinite(age) && age > -1 && age < 200){
				lines.push(`盘主当前年龄：${Math.round(age * 100) / 100} 岁`);
			}
		}
	}
	(Array.isArray(extraLines) ? extraLines : []).forEach((l)=>{ if(l){ lines.push(`${l}`); } });
	return ['[当前时点]', ...lines, ''];
}

// [方法说明] 每键 2-4 行公开通行机理与读法(零书名零章节;种子=各 builder 原引言行,统一扩写)。
export const PREDICTIVE_METHOD_NOTES = {
	primarydirect: [
		'主限法：天体按周日运动(赤经/方位弧)推进,约 1 度合 1 年;迫星抵达应星的弧量换算年龄,用于判大事应期。',
		'读法：表中每行=一次抵达事件;以应星宫职与迫星性质合断吉凶主题。',
	],
	zodialrelease: [
		// [Q-363/T-344] 与算法同口径:缺省基点=福点(可选精神点等),期长=各座守护星小年(狮子 19、巨蟹 25、摩羯 27、水瓶 30…),非行星大年。
		'黄道释放：自所选基点(默认幸运点,可改精神点等)所在星座起,按各星座守护星小年逐座、逐层释放,划分人生篇章(一级期)与子期(二级期)。',
		'读法：期主星及其本命状态定该段主题;跳宫(LB)为重大转折;与幸运点十度关系看顺逆。',
	],
	firdaria: [
		'法达大限：波斯行星期法,日生盘自太阳、夜生盘自月亮起,诸星依序各主政若干年,内再均分子期。',
		'读法：主期星定大主题、子期星定阶段事项,两星本命状态与彼此关系定吉凶成色。',
	],
	distributions: [
		'界推运(分配法)：周日运动把黄道各度依次带上地平,发放点(默认上升)顺黄道走过其后各界,每一界一期,界主星即该期的"分配星";界表用当前全局界系设置。',
		'时间：上升时间法(古典)每度年数 = 该星座在出生纬度的上升时间 ÷ 30;斜升差法逐度取斜升差;Qisma 每度 1 年。伙伴星 = 发放点最近经过的七星本体或其左右 60° / 90° / 120°、180° 相位点,各管到下一点为止。',
		'读法：分配星定该期大方向,伙伴星定其中的具体境遇;换界、换伙伴即换阶段。',
	],
	agepoint: [
		'年龄推进点：年龄点自上升点起逐宫顺行,每宫 6 年、72 年回到上升。Koch 宫档在每宫内按黄道跨度匀速(宽宫走得快);等速档自上升每年 5°(= 上升起等宫)。',
		'事件：年龄点经过本命点(日月五星、天王 / 海王 / 冥王、北交、福点、四轴)或其左右六合 / 四分 / 三分与冲的位置,按精确穿越岁数列出;只报合档只看合七星。',
		'读法：落宫定人生课题场域,事件岁数标记该年龄的关键主题;合与冲最强,四分次之,三分 / 六合较顺。',
	],
	// [Q-106/T-10] 星运三页上线
	ephemeris: [
		'星历：以本命盘地点与时区列出区间内行星入座、留与顺逆转向、朔望弦与食相,并按容许度筛出行运触发本命点的时刻。',
		'读法：入座换宫定阶段主题,留点前后事件易停滞反复,食相落宫标重大转折;行运触发行只列精确时刻,结合本命点性质判吉凶。',
		'精度：留的时刻取到分钟(留 = 黄经停止变化的那一刻,由位置求黄经的极值);入座、朔望弦、食相到秒。',
	],
	returntimeline: [
		'回归轴：逐年列太阳返照(太阳回本命度)与该年首个月亮返照时刻及两盘上升点。',
		'读法：返照上升落座定该年/该月主色,上升与本命宫位的对应指示焦点领域;多年并列可见上升轮转的节律。',
	],
	prenatalsyzygy: [
		'产前朔望：自出生时刻回溯最近的朔(日月合)或望(日月冲),取更晚者为产前朔望,以该时刻、出生地排盘。',
		'读法：朔取合相度、望取地平之上发光体度为「取度」;该度及其主星为古典寿主/命主判定的重要候选,产前盘星体位置为本命的先天背景。',
	],
	profection: [
		'小限(年限)：每满一岁命宫顺推一宫,该宫为当年小限宫,其宫主星为年主星。',
		'读法：年主星本命状态与流年动态定当年吉凶;小限宫宫职指示当年主战场。',
	],
	solararc: [
		'太阳弧向运：全盘诸点按太阳年均约 1 度的弧量整体推进。',
		'读法：推进点与本命点形成的入相位(容许度约 1 度)标记事件年份;点性组合定事件性质。',
	],
	solarreturn: [
		'太阳返照(日返)：太阳每年回归本命黄经时刻起盘,该盘统领此后一个太阳年。',
		'读法：返照盘上升与其主星定年度基调;返照盘行星落本命宫位看事项落点。',
	],
	lunarreturn: [
		'太阴返照(月返)：月亮每月回归本命黄经时刻起盘,统领此后一个太阴月。',
		'读法：与日返同理,颗粒度为月;月亮状态与四轴最要紧。',
	],
	givenyear: [
		// [Q-170/T-109] 后端 perpredict 为「给定时刻、给定地点的实时天象盘」,不是二次推运盘(页面也叫天象盘)。
		'指定年天象盘：按所给年份的时刻与地点起一张实时天象盘,与本命对照。',
		'读法：天象盘行星落本命宫位与两盘相位定该年主题。',
	],
	decennials: [
		'十年大运(Decennials)：希腊期法,诸星依序轮值主政各 129 个月(约 10.75 年),内按行星小年分子期。',
		'读法：主政星+子期星组合定阶段主题;换主政为人生大节点。',
	],
	planetaryages: [
		'行星年龄段：人生依序由月亮/水星/金星/太阳/火星/木星/土星主政固定年岁段(4/10/8/19/15/12/30 年制式)。',
		'读法：当前年龄所处主政星定人生阶段基调;主政星本命状态定该阶段顺逆。',
	],
	prog: [
		'二次推运:回归黄道下的推运(二次推运一日抵一年、三次推运与小推运同族),叠加本命对照。',
		'读法：推运位与本命位的星座宫位迁移及相位,合冲刑三分为主,应期看推运点行至本命点。',
	],
	vedicprog: [
		'恒星推运：以恒星黄道计的推运(含二次推运一日抵一年),叠加本命对照。',
		'读法：推运位与本命位的星座宫位迁移及相位,按恒星制口径判断。',
	],
	jaynesprog: [
		'赤纬推运：只看推运星与本命星的赤纬平行(同纬同侧)与反平行(同纬异侧)。',
		'读法：平行视作强合相、反平行视作强对冲;成对年份即应期。',
	],
	planetaryarc: [
		'行星弧向运：同太阳弧原理,但以选定行星的推进速率作弧量整体前移。',
		'读法：弧主星的性质给全部触发事件染色;入相位年份为应期。',
	],
	persiandirected: [
		'波斯向运：中世纪波斯法,诸点按约 1 度/年向前推进与本命点会照。',
		'读法：向运点与本命点的相位事件按年龄排布;近期命中(距今最近)优先解读。',
	],
	yearsystem129: [
		// 实现 = utils/yearSystem129:主限 = 小年 × 年长;子限三种铺法(日数法 / 比例法 / 七等分)由页面与挂载齿轮选,快照首行写明当次口径。
		'129 年系统：七星各管其小年(土30木12火15日19金8水20月25,合 129 年);主限长度 = 小年 × 年长,七星按所选次序(本命黄经序或迦勒底序)从起始星铺开。',
		'子限从本主限星起按同一次序:日数法每颗 = 子星小年 × ⌊2.5 × 主星小年⌋ 日(一轮不填满主限,余下时段无子限);比例法 = 主限 × 子星小年 ⁄ 129;七等分 = 主限 ⁄ 7。',
		'读法：主限星定大阶段,子限星定小阶段,起讫日期定应期窗口。',
	],
	balbillus: [
		// 实现 = utils/balbillus:主限 = N′ ×(360 − d)⁄360 年,d = 序数度离擢升度的整度角距;子限每颗 = 上一层时长 ÷ 12,铺法(一轮 / 循环 / 填满)可选。
		'主/子限期法(Balbillus)：罗马期法,主限长度 = N′ ×(360 − d)⁄ 360 年,d 为本命星所在度(黄经取整加一)离其擢升度的整度角距,N′ = 水20 / 金8 / 木12 / 土30 / 日18 / 月24 / 火14;七星按本命黄经序自起始星铺开。',
		'子限从父期主星起按同一次序,每颗 = 该星上一层时长 ÷ 12(第三层 ÷ 144);一轮合计不到父期,铺法见快照首行(一轮不填满 / 循环到父期末 / 末段填满)。',
		'读法：主限星与子限星组合断该段主题;换限日期为节点。',
	],
	triplicityrulers: [
		// [Q-170/T-109] 实现取的是**当值光体**(昼日夜月)所在星座的三分性,不是命度所在座。
		'三分主星推运：当值光体(昼生取太阳、夜生取月亮)所在星座的三分性三主星(日/夜/伴)依序主管人生前/中/后三段。',
		'读法：各段主星的本命状态(庙旺陷落/宫位/受克)直接定该人生阶段的整体成色。',
	],
	keypoints: [
		// [Q-170/T-109] 实现:各星「位置数」k=自释放点起第几座(1–12),年龄被 k 整除即激活该星;
		// 另有一张专用小年表(3/8/18/5/7/9/13)的倍数同样激活。与「120 的调和因数」无关。
		'数字相位推运(120 关键点)：每颗星取「自释放点起第几个星座」k(1–12),年龄为 k 的倍数时该星被激活;另按各星专用小年(3/8/18/5/7/9/13)的倍数激活一次。',
		'读法：命中即激活年;k 越小复现越密;结合被激活点的本命性质定主题。',
	],
	lunationphase: [
		'月相推运：二次推运(一日为一年)的日月黄经差约 29.5 年走完一轮朔望循环,分八相;N 岁的推运日月差 = 出生后第 N 天真实的月日黄经差,各相起始岁数按星历精算。',
		'读法：新月=起始、上弦=建设、满月=显化、下弦=释放;当前相定人生大节奏。',
	],
	extrareturns: [
		// [Q-170/T-109] 后端只求**整回归**时刻,不产 1/4、1/2 周期行。
		'多重回归：土星 / 木星 / 月交回到本命黄经的整回归时刻表(第 n 回 = 走满 n 圈;逆行同一回三过逐过列出;黄道与平 / 真交点随本盘)。',
		'读法：整回归=大周期重启(如土星回归约 29.5 岁);两次回归之间可自行取中点作阶段参照,表内不列。',
	],
};

export function buildMethodNoteLines(methodKey){
	const notes = PREDICTIVE_METHOD_NOTES[`${methodKey || ''}`];
	if(!Array.isArray(notes) || !notes.length){
		return [];
	}
	return ['[方法说明]', ...notes, ''];
}


/* ══════════════════════════════════════════════════════════════════════════════
 * task-14 追加（非原版内容，仅供核对）：本文件里**未移植**的原版段落登记。
 * 逐字移植的铁律是「文案不改」，所以缺段必须显式登记，而不是悄悄少一段。
 * [埃及历] 已由 ./astroEgyptLines.ts 提供，本文件目前没有登记中的未移植段落。
 * ══════════════════════════════════════════════════════════════════════════════ */
