// @ts-nocheck
// Exact Windows baziLunarLocal.js 1058-1127 Nongli + Ziwei shifted/leap fields.
import {Lunar,LunarMonth} from "lunar-javascript";
export function baziZiweiLunarFor(lunar, solar, dayPillarShift, apparentHour){
	const shifted = dayPillarShift && Number(apparentHour) === 23;
	if(!shifted || !solar || !solar.next){ return lunar; }
	try{
		const nextLunar = solar.next(1).getLunar();
		return nextLunar || lunar;
	}catch(e){
		return lunar; // 跨界容错:取不到次日 lunar 时退回当日,不阻断排盘
	}
}

// 紫微闰月两口径派生字段(仅生辰落闰月时计算;非闰返回 {} 零成本零影响;八字侧不读)。
// ziweiPassedNextJie 按**日粒度**判(getPrevJie(true) 含当日):农历排盘以日为粒度,节当日视为已过节。
function ziweiLeapMonthFields(zwLunar){
	try{
		if(!zwLunar || !zwLunar.getMonth || zwLunar.getMonth() >= 0){ return {}; }
		const y = zwLunar.getYear();
		const m = zwLunar.getMonth();               // 负值=闰月(lunar-javascript 约定)
		let monthDays = null;
		try{
			const lm = LunarMonth.fromYm(y, m);
			if(lm && typeof lm.getDayCount === 'function'){ monthDays = lm.getDayCount(); }
		}catch(e){ monthDays = null; }
		let passed = false;
		try{
			// 闰月无中气必含恰一「节」:该节的儒略日 ≥ 本闰月初一儒略日 ⇒ 生辰已过节
			const firstJD = Lunar.fromYmd(y, m, 1).getSolar().getJulianDay();
			const jie = zwLunar.getPrevJie(true);
			const jieSolar = jie && jie.getSolar ? jie.getSolar() : null;
			passed = !!(jieSolar && jieSolar.getJulianDay() >= firstJD);
		}catch(e){ passed = false; }
		return { ziweiMonthDays: monthDays, ziweiPassedNextJie: passed };
	}catch(e){ return {}; }
}

export function buildBaziOriginalNongli(lunar, solar, apparentSolar, ziweiLunar, jieqiLunar){
	const jq = jieqiLunar || lunar;   // 「某节气后第 N 天」按绝对时刻取节气(东八区即 lunar 本身)
	const prev = jq.getPrevJieQi ? jq.getPrevJieQi(false) : jq.getPrevJie(false);
	const prevSolar = prev && prev.getSolar ? prev.getSolar() : null;
	let dayDiff = '';
	if(prevSolar && solar.subtract){
		dayDiff = `${prev.getName()}后第${Math.max(1, solar.subtract(prevSolar) + 1)}天`;
	}
	const zwLunar = ziweiLunar || lunar;
	return {
		year: lunar.getYearInChinese(),
		month: `${lunar.getMonthInChinese()}月`,
		day: lunar.getDayInChinese(),
		leap: lunar.getMonth ? lunar.getMonth() < 0 : false,
		// 数字农历(紫微排盘等需要):monthNum=农历月1-12(闰月取绝对值)、dayNum=农历日1-30。
		monthNum: lunar.getMonth ? Math.abs(lunar.getMonth()) : null,
		dayNum: lunar.getDay ? lunar.getDay() : null,
		// 晚子时·紫微专用农历(随日柱进位口径;默认=与 monthNum/dayNum/leap 同值,仅 after23 子时段次日不同)。
		ziweiMonthNum: zwLunar.getMonth ? Math.abs(zwLunar.getMonth()) : (lunar.getMonth ? Math.abs(lunar.getMonth()) : null),
		ziweiDayNum: zwLunar.getDay ? zwLunar.getDay() : (lunar.getDay ? lunar.getDay() : null),
		ziweiLeap: zwLunar.getMonth ? zwLunar.getMonth() < 0 : (lunar.getMonth ? lunar.getMonth() < 0 : false),
		// 正月初一口径年干支(紫微「定年界线=初一」用;纯新增字段,八字/奇门等不读→零影响。八字 fourColumns.year 仍走立春不变)。
		yearGZByLunar: lunar.getYearInGanZhi ? lunar.getYearInGanZhi() : null,
		// 紫微闰月两口径所需(纯新增,仅 leap 时有值;八字侧不读→零影响):
		// ziweiMonthDays=生辰农历月总天数(split_days 真半点);ziweiPassedNextJie=闰月内是否已过「节」(solar_term 档)。
		...ziweiLeapMonthFields(zwLunar),
		// 生肖两口径(立春=与年柱一致默认 / 正月初一=民俗);纯展示,年柱永按立春不变。
		shengXiaoLichun: jq.getYearShengXiaoByLiChun ? jq.getYearShengXiaoByLiChun() : (lunar.getYearShengXiao ? lunar.getYearShengXiao() : ''),
		shengXiaoLunar: lunar.getYearShengXiao ? lunar.getYearShengXiao() : '',
		birth: apparentSolar.toYmdHms(),
		jieqi: prev && prev.getName ? prev.getName() : '',
		jiedelta: dayDiff,
		chef: '',
	};
}
