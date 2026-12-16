/** 一掌经（yizhangjing）类型声明。 */

/** 排盘/显示层选项（原版左栏 opts；全部与 yizhangjingReport 的消费口径一致）。 */
export interface YiZhangJingOpts {
	/** 顺逆规则：'yangNanYinNv'（阳男阴女顺·阴男阳女逆，默认） / 'menShunNvNi'（男顺女逆）。 */
	shunniRule?: "yangNanYinNv" | "menShunNvNi";
	/** 命宫定法：'shiShang'（时上起命，默认） / 'shuZhiMao'（数至卯）。 */
	mingGongMethod?: "shiShang" | "shuZhiMao";
	/** 大限一宫年数：10 或 7（默认 7）。 */
	dayunLength?: number | string;
	/** 大限起运：'mi'（秘传起运，默认） / 'age1'（1 岁连续）。 */
	dayunStartAge?: "mi" | "age1";
	/** 小限起宫：'ri'（日柱宫，默认） / 'yue'（月柱宫）。 */
	xiaoxianStart?: "ri" | "yue";
	/** 流年巡宫十二神组：'A'（默认）/ 'B' / 'C'。 */
	flowShenSet?: "A" | "B" | "C";
	/** 早子时调宫（生时=子且开启时宫±1）。 */
	zaoZiAdjust?: boolean;
	/** 品级分类：'standard'（默认）/ 'variant'（天驛归下品）。 */
	gradeSet?: "standard" | "variant";
	/** 星名系统（显示层）：'A'（默认）/ 'B' / 'C'。 */
	starNaming?: "A" | "B" | "C";
	/** 六道术语（显示层）：'gui'（默认）/ 'edao'（饿鬼道·阿修羅道）。 */
	daoTerm?: "gui" | "edao";
	/** 逐年法互斥：''（并列，默认）/ 'xiaoxian' / 'liunian'。 */
	annualMethod?: "" | "xiaoxian" | "liunian";
	/** 小限方向：'chart'（随盘向，默认）/ 'always'（一律顺行）。 */
	xiaoxianDir?: "chart" | "always";
	/** 重犯口诀组：'alpha'（常见组，默认）/ 'beta'（异传组）。 */
	chongfanKou?: "alpha" | "beta";
	/** 童限显现开关（默认开；false 不产童限）。 */
	tongxianShow?: boolean;
	/** 神煞合参层（默认关；开时 UI/快照出神煞落宫）。 */
	shenshaLayer?: boolean;
	/** 定月法：农历月（默认）/ 'jieqi'（节气月）。 */
	dingYue?: "nongli" | "jieqi";
	/** 闰月归属（仅闰月）：'half'（十五折半，默认）/ 'midnight'（夜半折半）。 */
	leapRule?: "half" | "midnight";
}

/** resolveLunarInput 的产物（一掌经四宫入参，岁首=正月初一）。 */
export interface YiZhangJingLunarInput {
	yearBranch: string;
	month: number;
	lunarMonth: number;
	day: number;
	hourBranch: string;
	gender: "男" | "女";
	monthNote: string;
	leap: boolean;
}

export interface YiZhangJingPillar {
	label: string;
	idx: number;
	branch: string;
	zodiac: string;
	star: string;
	dao: string;
	grade: string;
	hand: string;
	/** 逐柱断语（年=祖上/月=父母事业/日=夫妻/时=子女自身）。 */
	text?: string;
	xiangyi?: string;
	xingxing?: string;
}

export interface YiZhangJingDayunRow {
	from: number;
	to: number;
	idx: number;
	branch: string;
	star: string;
	dao: string;
	grade: string;
	/** 运×时断语（大限口径）。 */
	yunshi?: string;
	/** 各宫支对月令的旺相休囚死。 */
	wuxing?: string;
}

export interface YiZhangJingRenshiRow {
	palace: string;
	idx: number;
	branch: string;
	star: string;
	grade?: string;
	meaning?: string;
	/** 显示层星名（starNaming）。 */
	label?: string;
}

export interface YiZhangJingRepeatRow {
	star: string;
	count: number;
	detail: string;
	alpha: string;
	beta: string;
	chosen: "alpha" | "beta";
}

export interface YiZhangJingShenshaLocated {
	name: string;
	branches: string[];
	group: string;
}

export interface YiZhangJingShenshaHit {
	name: string;
	group: string;
	branch: string;
	palace: string;
	palaceOrder: number;
	star: string;
	text: string;
}

export interface YiZhangJingSishiRow {
	pillar: string;
	shi: string;
	age: string;
	weight: number;
	star: string;
	grade: string;
}

export interface YiZhangJingTongxianRow {
	age: number;
	idx: number;
	branch: string;
	star: string;
	palace: string;
	dao: string;
	grade: string;
}

export interface YiZhangJingXunRole {
	role: string;
	pillar: string;
	branch: string;
	star: string;
	shen: string;
}

export interface YiZhangJingFlowSubPoint {
	idx: number;
	branch: string;
	star: string;
}

export interface YiZhangJingPillarWuxingRow {
	pillar: string;
	branch: string;
	star: string;
	wuxing: string;
	state: string;
	stateText: string;
	omen: string;
}

export interface YiZhangJingClashHit {
	type: string;
	a?: string;
	b?: string;
	group?: string;
	present?: string[];
	pillars?: string[];
}

export interface YiZhangJingHarmText {
	branch: string;
	text: string;
}

export interface YiZhangJingPairHit {
	a: string;
	b: string;
	text: string;
}

export interface YiZhangJingPosQuickItem {
	label: string;
	star: string;
	text: string;
}

export interface YiZhangJingPillarQuickHit {
	pillar: string;
	stars: string[];
	text: string;
}

export interface YiZhangJingDaoRow {
	dao: string;
	term: string;
	count: number;
	traits: string;
	prevLife: string[];
}

export interface YiZhangJingHourDetail {
	range?: string;
	prose?: string;
	poems?: string[];
	[key: string]: unknown;
}

export interface YiZhangJingDayStarPick {
	star: string;
	days: string;
	text: string;
	[key: string]: unknown;
}

export interface YiZhangJingHourGroupPick {
	key: string;
	branches?: string[];
	poem?: string;
	[key: string]: unknown;
}

export interface YiZhangJingChart {
	input: { yearBranch: string; month: number; day: number; hourBranch: string; gender: "男" | "女" };
	opts: { rule: string; mgMethod: string; N: number; startMode: string; xiaoStart: string; flowSet: string; earlyZi: boolean; gradeSet: string };
	dir: number;
	dirText: string;
	yinyang: string;
	fourIdx: { year: number; month: number; day: number; time: number };
	pillars: YiZhangJingPillar[];
	timeStar: string;
	startAge: number;
	mingIdx: number;
	mingBranch: string;
	mingStar: string;
	renshi: YiZhangJingRenshiRow[];
	repeats: { star: string; count: number }[];
	gradeCount: { up: number; mid: number; down: number };
	fourPalaceRank: string;
	mingGe: string;
	nineGrade: string;
	dayun: YiZhangJingDayunRow[];
	xiaoStartIdx: number;
	xiaoStartLabel: string;
	monthBranch: string;
}

export interface YiZhangJingModel {
	input: YiZhangJingLunarInput;
	chart: YiZhangJingChart;
	pillars: YiZhangJingPillar[];
	repeats: YiZhangJingRepeatRow[];
	rishi: string;
	zhiye: string;
	liunianZong: string;
	dayun: YiZhangJingDayunRow[];
	renshi: YiZhangJingRenshiRow[];
	shenshaHits: YiZhangJingShenshaHit[];
	timeStar: string;
	dayStar: string;
	monthStar: string;
	shenshaLayer: boolean;
	naming: "A" | "B" | "C";
	daoTerm: "gui" | "edao";
	gradeSet: "standard" | "variant";
	annualMethod: "" | "xiaoxian" | "liunian";
	xiaoDir: "chart" | "always";
	chongfanKou: "alpha" | "beta";
	sishi: { rows: YiZhangJingSishiRow[]; score: number };
	ninePinExact: { grade: string; level: string; text?: string; matched: boolean; kind: string };
	tongxian: YiZhangJingTongxianRow[];
	xunRoles: YiZhangJingXunRole[];
	flowSub: { month: YiZhangJingFlowSubPoint; day: YiZhangJingFlowSubPoint; time: YiZhangJingFlowSubPoint };
	pillarWuxing: YiZhangJingPillarWuxingRow[];
	brothers: { wuxing: string; nums: number[]; low: number; high: number; text: string; note: string } | null;
	polarity: { yang: number; yin: number; judge: string };
	clashes: { hits: YiZhangJingClashHit[]; harmTexts: YiZhangJingHarmText[] };
	pairHits: YiZhangJingPairHit[];
	nianyun: string;
	posQuick: YiZhangJingPosQuickItem[];
	pillarQuickHits: YiZhangJingPillarQuickHit[];
	daoRows: YiZhangJingDaoRow[];
	liunianYunshi: Record<string, string>;
	aliasMap: Record<string, string>;
	ziSub: { key: string; label: string; range: string } | null;
	hourSub: string;
	hourDetail: YiZhangJingHourDetail | null;
	dayStarPick: YiZhangJingDayStarPick | null;
	hourGroupPick: YiZhangJingHourGroupPick | null;
}

/** calcYizhangjing 入参（农历四宫入参 + opts）。 */
export interface YiZhangJingCalcInput {
	yearBranch: string;
	month: number | string;
	day: number | string;
	hourBranch: string;
	gender: unknown;
	opts?: YiZhangJingOpts;
}

export interface YiZhangJingDaoTraitEntry {
	traits?: string;
	prevLife?: string[];
}

export interface YiZhangJingData {
	stars: string[];
	data: Record<string, Record<string, string | undefined>>;
	grid_rishi: { cols: string[]; rows: Record<string, Record<string, string>> };
	grid_yunshi: { cols: string[]; rows: Record<string, Record<string, string>> };
	chongfan: { alpha: Record<string, string>; beta: Record<string, string> };
	gradeTables: {
		fourPalaceRank?: Array<{ level: string; cond: string; text: string }>;
		mingGe?: Array<{ level?: string; name?: string; cond?: string; text?: string }>;
		nineGrade?: Array<{ level?: string; cond?: string; text?: string }>;
		chongfanRule?: string;
		wuxing?: Record<string, unknown>;
		[key: string]: unknown;
	};
	handPos: string[];
	posQuick: Record<string, Record<string, string>>;
	pillarQuick: YiZhangJingPillarQuickHit[];
	ninePin: { combo?: unknown[]; guke?: unknown[]; define?: unknown };
	pairRule: YiZhangJingPairHit[];
	branchHarm: Record<string, string>;
	general: {
		male?: string;
		female?: string;
		pureYang?: string;
		tianE?: string;
		femaleNote?: string;
		[key: string]: string | undefined;
	};
	daoTraits: Record<string, YiZhangJingDaoTraitEntry>;
	palaceMeaning: Record<string, string>;
	flowShenText: Record<string, Record<string, string>>;
	starAlias: Record<string, Record<string, string>>;
}

export interface YiZhangJingLore {
	poems: {
		month?: Record<string, { poem?: string; prose?: string }>;
		dayStar?: YiZhangJingDayStarPick[];
		hourMain?: Record<string, { text?: string; range?: string }>;
		hourDetail?: Record<string, Record<string, YiZhangJingHourDetail>>;
		hourGroup?: Record<string, { branches?: string[]; poem?: string }>;
	};
	starFull?: Record<string, string>;
}

export interface YiZhangJingShenshaData {
	palaces: string[];
	rows: Record<string, Record<string, string>>;
}
