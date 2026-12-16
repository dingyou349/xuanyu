// @ts-nocheck
/** geomancySnapshot 中文标签字典与图符行格式化（拆自 geomancySnapshot.ts）。 */
export const PARITY_SCOPE_ZH = { shield16: '全盘十六图', mothers: '四母', houses12: '十二宫' };

export const COURT_VERDICT_ZH = {
	all_good: '吉,自天佑之,吉无不利',
	end_good_delay: '终吉,但会延迟或出问题',
	end_good_hard: '终吉,但漫长曲折或事倍功半',
	gain_not_self: '求而可得,非利于己,行道偏欹',
	no_success_has_end: '无成有终',
	well_unused: '井渫不食,为我心恻,可用汲,受福',
	all_bad: '凶',
	unlisted: '传本表未载此组合,当具体分析',
};

export const COURT_JUDGE_SPECIAL_ZH = {
	via: '法官为道路:事情变化剧烈、彻底转变',
	populus: '法官为群众:还是原样、影响因素过多',
};

export const TONE_CLASS_ZH = { good: '吉', bad: '凶', mid: '中' };

export const SUCCESS_ZH = {
	occur_both_good: '事件发生,双方都好', occur_querent_better: '事件发生,事主更好',
	occur_quesited_better: '事件发生,对象更好', occur_both_bad: '事件发生,双方都不好',
	fail_both_good: '事件不发生,双方都好', fail_querent_better: '事件不发生,事主更好',
	fail_quesited_better: '事件不发生,对象更好', fail_both_bad: '事件不发生,双方都不好',
	not_covered: '传本表只列吉凶两态,此局有「中」图,当具体分析',
};

export const VALIDITY_RULES_ZH = {
	not_asked_or_decided: '首图龙尾:此事不问,或事主已自决',
	deceit: '首图红色:自欺、隐瞒、有意欺骗',
	deceive_quesited: '首图红色且两指示卦有精准相位:事主有意欺骗对象',
	insufficient_info: '首图失去:信息不足',
	question_not_real: '首图群众:所问非事主真实之问,宜重新提问',
	false_question: '一宫群众并十一宫红色:问题虚假,宜重新提问',
};

export const VALIDITY_LABELS = ['一 龙尾', '二 红色', '三 失去', '四 群众', '五 盘式'];

export const TENANCY_GRADE_ZH = {
	full: { t: '最强', d: '卦与位元素全同,此位最强,能全展此卦之力' },
	assist: { t: '辅助', d: '温度同而湿度异,作补充辅助而现,目标随时而移' },
	stall: { t: '停滞', d: '湿度同而温度异,平衡而稳致行动停滞,他日有增长之潜力,须释放或引外力' },
	weak: { t: '无力', d: '全不相同,于此位无力,不能(或不欲)完成其任' },
};

export const ELEMENT_ZH_BY_EN = { Fire: '火', Air: '风', Water: '水', Earth: '土' };

export const VIA_LINE_ZH = {
	fire: { n: '火', d: '目的、目标、渴望、指引、意志' },
	air: { n: '风', d: '交流、创造、思想、主意、逻辑、理论' },
	water: { n: '水', d: '感情、情绪、灵性层面' },
	earth: { n: '土', d: '结果、物质层面、隐藏、财富' },
};

export const VIA_SIDE_ZH = { self: '我方(个人宫位)', other: '对方(人际宫位)' };

export const SUPPLY_ZH = { self_supplied: '元素自给', borrowed: '元素借贷' };

export const ELEMENT_LEVEL_ZH = { abundant: '相对充沛(阳爻三以上)', scarce: '相对匮乏(阳爻二以下)' };

export const PERF_DIRECTION_ZH = { forward: '前宫', backward: '后宫' };

export const PERF_KNOWLEDGE_ZH = {
	third_party_hidden: '事主后宫与对象后宫传递:第三方背后做事',
	quesited_knows: '事主后宫与对象前宫传递:对象知晓第三方',
	querent_knows: '事主前宫与对象后宫传递:事主知晓第三方',
	both_know: '事主前宫与对象前宫传递:双方知晓第三方',
};

export const PERF_CONJ_ZH = {
	backward: '联合于对方后宫:其功成于对方背后,用对方不解之知',
	forward: '联合于对方台面(前宫):用通识之知,或双方已有协议认可',
};

export const RECON_PARITY_ZH = {
	objective_real: '偶数卦:客观事实、外在 → 事偏于实',
	subjective_virtual: '奇数卦:主观意志、内在 → 事偏于虚',
};

export const TRIANGLE_MEANINGS = {
	recent: ['事主当下的自我状况和条件状况', '事件目前情况,或对象状态',
		'事主所处环境状况,或问题中环境地点', '事主生命中他人的互动、相互作用,或问题中其他人的状态'],
	renaissance: ['事主当下的自我状况和条件状况', '事主未来的自我状况和条件状况',
		'事主当下环境状况,或对象当下状态', '环境或对象未来的发展状况'],
};

export const QUADRANT_SYSTEM_ZH = { regiomontanus: '列宫制' };

export function figureLine(fig, role){
	if(!fig){ return ''; }
	const parts = [fig.nameZh || fig.nameEn].filter(Boolean);
	if(fig.planetZh){ parts.push(`行星${fig.planetZh}`); }
	if(fig.elementZh){ parts.push(fig.elementZh); }
	if(fig.keywordsZh){ parts.push(fig.keywordsZh); }
	return `${role}：${parts.join(' · ')}`;
}
