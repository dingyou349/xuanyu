/**
 * 星阙「AI 分析技法挂载」注册表：锁定 v3.14 目录及本项目别名适配。
 *
 * 来源：astrostudyui/src/utils/aiAnalysisContext/catalog.js
 *   commit = b22bf2d0310a779ed9d4d3b5c55071dc0130c43f
 *   sha256 = 67e35d1e4d78981b8e19e17b6748b9464da7f7e221385fd05927939c1b00e550
 * 提取内容：ANALYSIS_TECHNIQUE_LABELS / ANALYSIS_CHART_TECHNIQUES /
 *   ANALYSIS_CASE_TECHNIQUES / TIME_CASTABLE_DIVINATION
 *   原始常量与 Git blob 证据：tests/fixtures/ai-technique-catalog-v314.json。
 *   别名函数保留已审查的移动端兼容行为。
 *
 * 提取脚本适用于未拆分的 3.13 源码；3.14 将目录拆到 aiAnalysisContext/catalog.js，
 * 不要直接用旧脚本覆盖。scripts/audit/record-v314-ai-catalog.py 只提取锁定提交的常量。
 * 该文件是 AI 挂载「技法键 → 中文名 / 命盘类或事盘类 / 别名」的唯一真值来源；
 * 其他模块不得再手写第二份技法表。
 */

export interface OriginalTechniqueLabelMap {
  readonly [key: string]: string;
}

/** 原版 ANALYSIS_TECHNIQUE_LABELS（逐字） */
export const ANALYSIS_TECHNIQUE_LABELS: OriginalTechniqueLabelMap = {
  guice: '皇极轨策',
  xiaoliuren: '小六壬',
  xiaochengtu: '小成图',
  feigong: '飞宫小奇门',
  astrochart: '星盘',
  astrochart_like: '十三分盘 / 派生盘（十二分盘·调波盘·龙盘·重置盘）',   // 汇总正文按参考端顺序另含变换盘与黄道制
  // [挂载自检 F-27] 派生盘五键独立技法键:各读辅盘页「出盘即存」的本键模块快照(只认本命主签名),
  // 内容勾选走各键既有导出 preset;聚合键 astrochart_like 仍并挂全部(零回归)。占星地图(locastro)
  // 无文本快照生产者(ACG 页为地图/线表,导出走本命盘回落)→ 不设独立键(设了=恒 missing 的死项)。
  hellenastro: '十三分盘',
  dwadasamsa: '十二分盘',
  transformchart: '变换盘',
  zodiacsystems: '黄道制',
  harmonic: '调波盘',
  draconic: '龙盘',
  relocation: '重置盘',
  indiachart: '印度占星',
  relative: '合盘',
  guolao: '七政四余',
  germany: '量化盘',
  babylon: '巴比伦占星',
  jieqi: '节气盘',
  jieqi_meta: '节气盘-通用参数',
  jieqi_chunfen: '节气盘-春分',
  jieqi_xiazhi: '节气盘-夏至',
  jieqi_qiufen: '节气盘-秋分',
  jieqi_dongzhi: '节气盘-冬至',
  primarydirect: '星运-主限法',
  primarydirchart: '星运-主限法盘',
  zodialrelease: '星运-黄道星释',
  firdaria: '星运-法达星限',
  distributions: '星运-界推运',
  agepoint: '星运-年龄推进点',
  profection: '星运-小限法',
  solararc: '星运-太阳弧',
  solarreturn: '星运-太阳返照',
  lunarreturn: '星运-月亮返照',
  givenyear: '星运-流年法',
  decennials: '星运-十年大运',
  planetaryages: '星运-行星年龄',
  ephemeris: '星运-星历',
  returntimeline: '星运-回归轴',
  prenatalsyzygy: '星运-产前朔望',
  prog: '星运-二次推运',
  vedicprog: '星运-恒星推运',
  balbillus: '星运-Balbillus',
  triplicityrulers: '星运-三分主星',
  keypoints: '星运-数字相位',
  lunationphase: '星运-月相推运',
  extrareturns: '星运-多重回归',
  yearsystem129: '星运-129年系统',
  planetaryarc: '星运-行星弧',
  persiandirected: '星运-波斯向运',
  jaynesprog: '星运-赤纬推运',
  neroman: '星运-演进推运',
  bezzafigure: '星运-推运图',
  jayprofection: '星运-周日小限',
  michon: '星运-双黄道',
  timelords: '星运-时主轮转', // v3.14 aiAnalysisContext/catalog.js
  cntradition: '辅助',
  bazi: '八字',
  ziwei: '紫微斗数',
  suzhan: '宿占',
  otherbu: '骰子',
  fengshui: '风水',
  sixyao: '六爻',
  tongshefa: '统摄法',
  liureng: '大六壬',
  jinkou: '金口诀',
  qimen: '奇门遁甲',
  sanshiunited: '三式合一',
  taiyi: '太乙',
  horary: '卜卦盘',
  election: '择日盘',
  tianxing: '天星择日',
  qimenzeri: '奇门择日',
  huanglizeri: '黄历择日',
  bazizeri: '八字择日',
  taiyizeri: '太乙择日',
  ziweizeri: '紫微择日',
  liurengzeri: '六壬择日',
  sanshizeri: '三式择日',
  qizhengzeri: '七政择日',
  indiazeri: '印度择日',
  mundane: '世俗盘',
  canping: '邵子参评数',
  zhengchuan: '神数正传',
  heluo: '河洛理数',
  yizhangjing: '一掌经',
  huangli: '老黄历日课', tongshu: '通书择日', rizi: '日子馆择日', jieqipan: '节气盘',
  xianqin: '演禽',
  cetian: '策天飞星',
  dongya: '东亚诸术',
  zhufang: '诸方杂术',
  // 2026-07-05 审计补:kinastro 系七技法此前「可导出不可挂载」——通用 buildKinAstroSnapshotForFields
  // 按出生数据经 ken 后端起盘,与 xianqin/cetian 同管道,补齐挂载全链。
  qizhengkin: '七政四余（七政）',
  shaozi: '邵子神数',
  tieban: '铁板神数',
  fendjing: '鬼谷分定经',
  beiji: '北极神数',
  nanji: '南极神数',
  chunzi: '蠢子数',
  huangji: '皇极经世',
  wuzhao: '五兆',
  taixuan: '太玄筮法',
  jingjue: '荆诀',
  shenyishu: '神易数',
  geomancy: '天文地占',
  tarot: '塔罗',
  lingqi: '灵棋经',
};

/** 可按命盘挂载的技法键（原版 ANALYSIS_CHART_TECHNIQUES，逐字保序） */
export const ANALYSIS_CHART_TECHNIQUES: readonly string[] = [
  'astrochart',
  'astrochart_like',
  'hellenastro',
  'dwadasamsa',
  'harmonic',
  'draconic',
  'transformchart',
  'zodiacsystems',
  'relocation',
  'indiachart',
  'guolao',
  'germany',
  'babylon',
  'primarydirect',
  'primarydirchart',
  'zodialrelease',
  'firdaria',
  'distributions',
  'agepoint',
  'profection',
  'solararc',
  'solarreturn',
  'lunarreturn',
  'givenyear',
  'decennials',
  'planetaryages',
  'ephemeris',
  'returntimeline',
  'prenatalsyzygy',
  'prog',
  'vedicprog',
  'balbillus',
  'triplicityrulers',
  'keypoints',
  'lunationphase',
  'extrareturns',
  'neroman',
  'bezzafigure',
  'jayprofection',
  'michon',
  'timelords',
  'yearsystem129',
  'planetaryarc',
  'persiandirected',
  'jaynesprog',
  'bazi',
  'ziwei',
  'suzhan',
  'canping',
  'heluo',
  'zhengchuan',
  'yizhangjing',
  'dongya',
  'zhufang',
  'xianqin',
  'cetian',
  'qizhengkin',
  'shaozi',
  'tieban',
  'fendjing',
  'beiji',
  'nanji',
  'chunzi',
  'huangji',
  // [D2] 合盘:挂载读合盘页所存模块快照(两盘技法无法单 record 复算,见 buildChartTechniqueContext 特判)
  'relative',
];

/** 可按事盘挂载的技法键（原版 ANALYSIS_CASE_TECHNIQUES，逐字保序） */
export const ANALYSIS_CASE_TECHNIQUES: readonly string[] = [
  'sixyao',
  // 皇极轨策：起卦所得为冻结值 → case 分支按 payload.snapshot 出正文，不重算
  'guice',
  'tongshefa',
  'liureng',
  'jinkou',
  'qimen',
  'sanshiunited',
  'taiyi',
  'suzhan',
  'horary',
  'election',
  'tianxing',
  'qimenzeri',
  'mundane',
  // 报数/揲蓍/起例 确定性术：均在 CASE_TYPE_OPTIONS 可存事盘，存案 payload 带 snapshot 字符串 + 起算时定型的
  // 时间设置(fieldSnapshot)；case 分支按 payload.snapshot 出正文(不重算)，与 sixyao/mundane 同范式。
  // huangji 此前只登 ANALYSIS_CHART_TECHNIQUES → 其事盘不被列为可挂技法(listAnalysisTechniqueOptions 给 CASE 集) →
  // 补登于此(同时保留 CHART 登记：命盘侧按出生重算 buildHuangJiSnapshotForFields 不变)。
  'wuzhao',
  'taixuan',
  'xiaoliuren',
  'xiaochengtu',
  'feigong',
  'jingjue',
  'shenyishu',
  'geomancy',
  'tarot',
  'lingqi',
  'huangji',
];

/** 时间确定式（凭起课时间即可起盘）的卜术（原版 TIME_CASTABLE_DIVINATION） */
export const TIME_CASTABLE_DIVINATION: readonly string[] = [
  'liureng', 'jinkou', 'qimen', 'taiyi', 'sanshiunited', 'horary', 'election'
];

/** Mobile workbench calculations available from a temporary event time. */
export const TIMEPOINT_COMPUTABLE_TECHNIQUES: readonly string[] = [
  'liureng', 'jinkou', 'qimen', 'taiyi', 'sanshiunited', 'liuyao', 'horary', 'election', 'mundane',
  'xiaoliuren', 'xiaochengtu', 'feigong', 'shenyishu', 'taixuan', 'jingjue', 'wuzhao', 'huangji', 'guice', 'huangli', 'tongshu',
];

function normalizeTechniqueKey(key: string): string {
	const text = `${key || ''}`.trim();
	if(!text){
		return '';
	}
	if(text === 'liuyao' || text === 'guazhan'){
		return 'sixyao';
	}
	if(text === 'dunjia'){
		return 'qimen';
	}
	if(text === 'germanytech'){
		return 'germany';
	}
	// [F-27] hellenastro 自 2026-09-11 起是独立技法键(十三分盘),不再折叠进聚合键;locastro/chart13 仍归聚合键。
	if(text === 'locastro'){
		return 'astrochart_like';
	}
	if(text === 'relativechart'){
		return 'relative';
	}
	if(text === 'jieqichart' || text === 'fenzhi'){
		return 'jieqi';
	}
	if(text === 'chart13'){
		return 'astrochart_like';
	}
	return text;
}

function getTechniqueLabel(key: string): string {
	return ANALYSIS_TECHNIQUE_LABELS[normalizeTechniqueKey(key)] || `${key || ''}`.trim();
}

export function getTechniqueAliasList(moduleName: string): string[] {
	const name = normalizeTechniqueKey(moduleName);
	if(!name){
		return [];
	}
	const set = new Set([name]);
	if(name === 'sixyao'){
		set.add('guazhan');
		set.add('liuyao');
	}
	if(name === 'qimen'){
		set.add('dunjia');
	}
	if(name === 'primarydirect' || name === 'primarydirchart'){
		set.add('direction');
		set.add('primarydirect');
		set.add('primarydirchart');
	}
	if(name === 'zodialrelease'){
		set.add('zodiacrelease');
	}
	if(name === 'decennials'){
		set.add('decennial');
	}
	if(name === 'germany'){
		set.add('germanytech');
	}
	if(name === 'relative'){
		set.add('relativechart');
	}
	if(name === 'astrochart_like'){
		set.add('locastro');
		set.add('chart13');
	}
	if(name === 'indiachart'){
		set.add('indiachart_current');
	}
	if(name === 'jieqi'){
		set.add('jieqi_current');
		set.add('jieqi_meta');
		set.add('jieqi_chunfen');
		set.add('jieqi_xiazhi');
		set.add('jieqi_qiufen');
		set.add('jieqi_dongzhi');
	}
	if(name === 'calendar'){
		// 黄历四子 tab 各自独立快照，AI 分析挂载须一并纳入（老黄历/通书择日/日子馆）。
		set.add('calendar-huangli');
		set.add('calendar-tongshu');
		set.add('calendar-rizi');
	}
	return Array.from(set);
}

/** 锁定参考的全部可挂载技法键，保序去重；不含只导出的工作台模块。 */
export const ORIGINAL_MOUNTABLE_TECHNIQUES: readonly string[] = Array.from(
  new Set([...ANALYSIS_CHART_TECHNIQUES, ...ANALYSIS_CASE_TECHNIQUES]),
);

export function originalTechniqueLabel(key: string): string {
  const normalized = normalizeTechniqueKey(key);
  return ANALYSIS_TECHNIQUE_LABELS[normalized] || `${key || ""}`.trim();
}
