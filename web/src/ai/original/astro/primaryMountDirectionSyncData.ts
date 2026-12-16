// @ts-nocheck
/**
 * primaryMountDirectionSync 的常量、标签字典与配置白名单（拆自原版 primaryDirectionSync）。
 */
export const PD_SYNC_REV = 'pd_method_sync_v26';
export const DEFAULT_PD_METHOD = 'core_alchabitius';
export const DEFAULT_PD_PROJECTION = 'ptolemy';
export const DEFAULT_PD_FRAME = 'alcabitius';
export const DEFAULT_PD_FRAMEWORK = 'aspect';
export const DEFAULT_PD_TIME_KEY = 'Ptolemy';
export const DEFAULT_PD_TYPE = 0;

export const SUPPORTED_PD_TYPES = [0, 1, 4];
export const PD_TYPE_LABELS = { 0: '黄道（In Zodiaco）', 1: '世俗（In Mundo）', 4: '场平面（Field Plane）' };

export const SUPPORTED_PD_PROJECTIONS = [
	'ptolemy', 'placidus', 'regiomontanus', 'campanus', 'topocentric',
	'zodiacal', 'ra_direct', 'in_zodiaco_lon', 'in_zodiaco_abs', 'horosa_legacy',
	'placidus_under_pole', 'morinus', 'horizontal', 'koch',
];
export const SUPPORTED_PD_FRAMES = [
	'alcabitius', 'placidus', 'regiomontanus', 'campanus', 'topocentric',
	'meridian', 'porphyry', 'equal', 'wholesign', 'morinus', 'koch', 'equal_hour_circle',
];
export const SUPPORTED_PD_FRAMEWORKS = ['aspect', 'bounds', 'release'];
export const PD_PROJECTION_LABELS = {
	ptolemy: 'Ptolemy（半弧）', placidus: 'Placidus（半弧严密）', regiomontanus: 'Regiomontanus',
	campanus: 'Campanus', topocentric: 'Topocentric', zodiacal: '纯黄道（斜升差）',
	ra_direct: '赤经直推', in_zodiaco_lon: 'Along Ecliptic', in_zodiaco_abs: 'Edmund Jones',
	horosa_legacy: 'Horosa原方法',
	placidus_under_pole: 'Placidus under-pole（极下法）',
	morinus: 'Morinus（黄极圈）',
	horizontal: 'Horizontal（地平经圈）',
	koch: 'Koch（出生地）',
};

export const PD_SIGNIFICATOR_OPTIONS = [
	{ value: 'Desc', label: '下降 DSC' },
	{ value: 'IC', label: '天底 IC' },
	{ value: 'Syzygy', label: '产前朔望' },
	{ value: 'Spirit', label: '精神点' },
	{ value: 'Cusps', label: '中间宫始点' },
	{ value: 'Stars', label: '恒星（王星+比尼）' },
	{ value: 'Lots', label: '阿拉伯点（全目录）' },
];
export const PD_PROMISSOR_TYPE_OPTIONS = [
	{ value: 'cusps', label: '宫始点' },
	{ value: 'stars', label: '恒星' },
	{ value: 'lots', label: '阿拉伯点' },
];

export const PD_EXTRA_SETTING_SPECS = [
	{ key: 'pdGeometry', type: 'select', default: 'improved', label: '几何口径', group: '方向', inProjection: true,
		options: [{ value: 'improved', label: '改进' }, { value: 'classic', label: '经典' }],
		help: '改进 = 严格按球面几何(与赤经起点无关);经典 = 传统程序写法。只在「弧算法」下拉里列了两项的方法上有差别' },
	{ key: 'pdAspectSide', type: 'select', default: 0, label: '相位侧', group: '方向',
		options: [{ value: 0, label: '两侧都出' }, { value: 1, label: '只出右旋' }, { value: 2, label: '只出左旋' }],
		help: '右旋 = 相位点在迫星黄经减相位处,左旋 = 加相位处;只出右旋时本体应星不出合相;冲两侧都出' },
	{ key: 'pdTradConverse', type: 'switch', default: 1, label: '传统逆向', group: '方向',
		help: '开 = 应星被周日运动带到迫星相位点(传统);关 = 迫星相位点被带到应星本命位置' },
	{ key: 'pdIgnoreSigLat', type: 'switch', default: 0, label: '忽略应星黄纬', group: '取点' },
	{ key: 'pdIgnorePromLat', type: 'switch', default: 0, label: '忽略迫星黄纬', group: '取点',
		help: '把迫星黄纬当 0。黄道制下「相位点黄纬」为「在黄道上」时迫星本就不带黄纬,开不开一样;选了其余黄纬档时开它 = 退回在黄道上;世俗照常起作用;Field Plane 下「改进」照常起作用、「经典」不起作用' },
	{ key: 'pdLunarParallax', type: 'switch', default: 0, label: '月亮视差', group: '取点',
		help: '月亮作迫星时用出生地看到的位置(站心);作应星不变' },
	{ key: 'pdTruePosition', type: 'switch', default: 0, label: '真位置', group: '取点',
		help: '本体取几何位置(不计光行时、光行差),福点随日月同步' },
	{ key: 'pdSolarArcRegressive', type: 'switch', default: 0, label: '逆向弧用出生前太阳', group: '方向',
		help: '只对度数Key「真太阳弧(含经典平黄赤交角档)/ Van Dam」:关 = 正负弧都看出生后太阳走过的度数;开 = 负弧改看出生前倒行的太阳。只改日期,弧不变' },
	{ key: 'pdYearDays', type: 'select', default: 0, label: '日期年长', group: '日期', selectWidth: 108,
		options: [{ value: 0, label: '实际天数' }, { value: 1, label: '365 / 366' }],
		help: '弧换成年数后,整年取第 N 个周年,年内零头 × 年长折成天数。实际天数 = 到下一周年日的实际天数(有 2 月 29 日即 366);365 / 366 = 定长年(按日历写法取 365 或 366,规则见帮助手册)。两档同一时刻最多差 1 天,只改日期,弧不变' },
	{ key: 'pdPromAspectLat', type: 'select', default: 0, label: '相位点黄纬', group: '取点', selectWidth: 108,
		options: [{ value: 0, label: '在黄道上' }, { value: 1, label: '合冲带黄纬' }, { value: 2, label: '余弦递减' }, { value: 3, label: '线性递减' }, { value: 4, label: '按宫位' }],
		help: '只对黄道制:迫星相位点带不带黄纬。在黄道上 = 黄纬 0;合冲带黄纬 = 合点取迫星黄纬、冲点取相反数,其余相位仍在黄道上;余弦递减 = 相位点在以迫星为顶点的大圆上,tan 黄纬 = tan 迫星黄纬 × 相位角余弦(合满、四分 0、冲取反);线性递减 = 黄纬 × (1 − 相位角 / 90);按宫位 = 相位点取一个黄纬,让它在所选方位法的宫位里离自己黄道垂足的偏移与迫星本体相同(Placidus / Regiomontanus / Campanus / Topocentric / Horizontal / Koch / Alcabitius / Meridian,其余方位法仍在黄道上)。应星照用自己的黄纬;世俗制不受影响' },
];
export const PD_EXTRA_SETTING_KEYS = PD_EXTRA_SETTING_SPECS.map((s) => s.key);
export const PD_CHART_DATE_SETTING_KEYS = ['pdYearDays', 'pdSolarArcRegressive'];

export const PD_GEOMETRY_APPLIES = [
	[0, 'placidus', '*', false], [0, 'regiomontanus', '*', false], [0, 'campanus', '*', false],
	[0, 'in_zodiaco_abs', '*', false], [0, 'topocentric', '*', false],
	[0, 'horizontal', '*', false], [0, 'koch', '*', false], [1, 'horizontal', '*', false],
	[4, 'placidus', '*', false], [4, 'regiomontanus', '*', false], [4, 'campanus', '*', false],
	[4, 'in_zodiaco_abs', '*', false],
	[4, 'ptolemy', '*', false], [4, 'morinus', '*', false], [4, 'zodiacal', '*', false], [4, 'ra_direct', '*', false],
	[4, 'placidus_under_pole', '*', false], [4, 'topocentric', '*', false], [4, 'horizontal', '*', false], [4, 'koch', '*', false],
	[1, 'ptolemy', 'alcabitius', false], [1, 'ptolemy', 'porphyry', false],
	[1, 'placidus', '*', false], [1, 'regiomontanus', '*', false], [1, 'campanus', '*', false],
	[1, 'ptolemy', 'meridian', true], [1, 'ptolemy', 'equal', true], [1, 'ptolemy', 'equal_hour_circle', true],
	[1, 'morinus', '*', true],
];

export const PD_STAR_ID_HEADS = { FS: 'N', FSD: 'D', FSS: 'S' };
export const PD_EXTENSION_PROMISSOR_HEADS = ['HC', ...Object.keys(PD_STAR_ID_HEADS), 'LT', 'PD', 'PC', 'MP', 'RP'];

export const PD_FRAME_LABELS = {
	alcabitius: 'Alcabitius', placidus: 'Placidus', regiomontanus: 'Regiomontanus',
	campanus: 'Campanus', topocentric: 'Topocentric', meridian: 'Meridian',
	porphyry: 'Porphyry', equal: 'Equal（等宫）', wholesign: 'Whole Sign（整宫）',
	morinus: 'Morinus', koch: 'Koch', equal_hour_circle: 'Equal（时圈）',
};
export const PD_FRAMEWORK_LABELS = { aspect: '相位主限', bounds: '界行·分配星', release: '释放（hyleg）' };

export const SUPPORTED_PD_METHODS = [
	'core_alchabitius', 'horosa_legacy', 'placidus',
	'regiomontanus', 'campanus', 'topocentric',
	'meridian', 'porphyry', 'equal_ecliptic', 'equal_hour_circle',
	'morinus', 'in_zodiaco_lon', 'in_zodiaco_abs',
];

export const SUPPORTED_PD_TIME_KEYS = [
	'Ptolemy', 'Naibod', 'NaibodRA',
	'TrueSolarArc', 'TrueSolarArcMean', 'VanDam', 'SymbolicSolarArc',
	'Simmonite', 'BirthdaySunLon', 'Kepler', 'KeplerClassic', 'Brahe', 'BraheClassic',
	'AscendantArc', 'VerticalArc',
	'Cardano', 'Umar', 'Wollner', 'WollnerClassic', 'Plantiko', 'SynodicYear', 'SynodicYearClassic', 'Kundig',
	'SymbolicDegree', 'SymbolicYear', 'SymbolicMoon', 'SymbolicMoonClassic', 'SymbolicMonth', 'SymbolicWeek',
	'Quarterly', 'Quinary', 'Septenary', 'Novenary', 'NovenaryClassic', 'Duodenary', 'SubDuodenary', 'SelfMeasure',
	'User',
];

export const PD_METHOD_LABELS = {
	core_alchabitius: 'Alchabitius',
	placidus: 'Placidus（半弧）',
	regiomontanus: 'Regiomontanus',
	campanus: 'Campanus',
	topocentric: 'Topocentric',
	meridian: 'Meridian',
	porphyry: 'Porphyry',
	equal_ecliptic: 'Equal（黄道）',
	equal_hour_circle: 'Equal（时圈）',
	morinus: 'Morinus',
	in_zodiaco_lon: 'Along Ecliptic',
	in_zodiaco_abs: 'Edmund Jones',
	horosa_legacy: 'Horosa原方法',
};

export const PD_TIME_KEY_LABELS = {
	Ptolemy: 'Ptolemy',
	Naibod: 'Naibod',
	TrueSolarArc: '真太阳弧',
	TrueSolarArcMean: '真太阳弧（经典 · 平黄赤交角）',
	SymbolicSolarArc: '太阳弧（黄经）',
	Kundig: 'Kündig',
	Cardano: 'Cardano',
	Umar: 'Umar al-Tabari',
	Wollner: 'Wöllner',
	WollnerClassic: 'Wöllner（经典 0.9860361°）',
	Plantiko: 'Plantiko',
	Simmonite: 'Simmonite（生日赤经日行）',
	BirthdaySunLon: '生日黄经日行',
	SynodicYear: 'Synodic Year',
	SynodicYearClassic: 'Synodic Year（经典 0.98435°）',
	Kepler: 'Kepler（真午夜赤经日行）',
	KeplerClassic: 'Kepler（经典 · 出生后一日）',
	Brahe: 'Brahe（真午夜赤经日行）',
	BraheClassic: 'Brahe（经典 · 出生后一日）',
	SymbolicDegree: 'Symbolic Degree',
	SymbolicYear: 'Symbolic Year',
	SymbolicMoon: 'Symbolic Moon',
	SymbolicMoonClassic: 'Symbolic Moon（经典 13.167°）',
	SymbolicMonth: 'Symbolic Month',
	SymbolicWeek: 'Symbolic Week（1° = 7 年）',
	Quarterly: 'Quarterly',
	Quinary: 'Quinary',
	Septenary: 'Septenary',
	Duodenary: 'Duodenary',
	SubDuodenary: 'Sub-Duodenary',
	Novenary: 'Novenary',
	NovenaryClassic: 'Novenary（经典 3.3333°）',
	SelfMeasure: 'Self-Measure',
	NaibodRA: 'Naibod-in-RA',
	AscendantArc: 'Ascendant-arc（上升弧计时）',
	VerticalArc: 'Vertical-arc（垂直弧计时）',
	VanDam: 'Van Dam（真弧）',
	User: '自定义（每年度数）',
};

export const PD_METHOD_TO_PAIR = {
	core_alchabitius: ['ptolemy', 'alcabitius'],
	placidus: ['placidus', 'placidus'],
	regiomontanus: ['regiomontanus', 'regiomontanus'],
	campanus: ['campanus', 'campanus'],
	topocentric: ['topocentric', 'topocentric'],
	meridian: ['ptolemy', 'meridian'],
	porphyry: ['ptolemy', 'porphyry'],
	equal_ecliptic: ['ptolemy', 'equal'],
	equal_hour_circle: ['ptolemy', 'equal_hour_circle'],
	morinus: ['morinus', 'morinus'],
	in_zodiaco_lon: ['in_zodiaco_lon', null],
	in_zodiaco_abs: ['in_zodiaco_abs', null],
	horosa_legacy: ['horosa_legacy', null],
};

export const VALID_DIRECTION_SUB_TABS = new Set([
	'primarydirect', 'primarydirchart', 'primarydirsphere', 'firdaria', 'profection',
	'solararc', 'solarreturn', 'lunarreturn', 'givenyear', 'decennials', 'zodialrelease',
	'planetaryages', 'vedicprog', 'jaynesprog', 'planetaryarc', 'persiandirected',
	'yearsystem129', 'balbillus', 'triplicityrulers', 'keypoints', 'lunationphase',
	'extrareturns', 'neroman', 'bezzafigure', 'jayprofection', 'michon', 'ephemeris',
	'progressions', 'returntimeline', 'distributions', 'agepoint', 'prenatalsyzygy',
]);
