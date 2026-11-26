/**
 * 卜术族 AI 快照构建器 · 逐字提取自星阙原版（任务 task-17）
 *
 * 来源（相对 astrostudyui/src）：components/jinkou/JinKouDoc.js
 * 源文件 sha256：a180a86dbd26c07b33bb98dacb3aa6846900a1910bd216ac9f98a7ceba40b8b9
 * 提取符号：JINKOU_SIXIANG_SHU, JINKOU_SIXIANG_SHU_COLS, JINKOU_SIXIANG_WUXING, JINKOU_SIXIANG_WUXING_COLS, JINKOU_TIANQI_TEXT
 * 生成命令：node scripts/ai-oracle/extract-mantic-snapshots.mjs jinkouDoc
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。

export const JINKOU_SIXIANG_SHU = {
	'人元': { qinshu: '祖', junchen: '君 / 客', tiandi: '天', guanlucai: '上级', neiwai: '外', shenti: '头' },
	'贵神': { qinshu: '父', junchen: '臣·宰相 / 主', tiandi: '人', guanlucai: '官·禄', neiwai: '内', shenti: '胸' },
	'将神': { qinshu: '己身', junchen: '妻·亲戚', tiandi: '—', guanlucai: '财', neiwai: '—', shenti: '腹' },
	'地分': { qinshu: '子孙', junchen: '奴仆', tiandi: '地', guanlucai: '田宅·六畜·车辆', neiwai: '—', shenti: '腿足' },
};

export const JINKOU_SIXIANG_SHU_COLS = [
	{ key: 'qinshu', label: '亲属' },
	{ key: 'junchen', label: '君臣·主客' },
	{ key: 'tiandi', label: '天地' },
	{ key: 'guanlucai', label: '官禄财' },
	{ key: 'neiwai', label: '内外' },
	{ key: 'shenti', label: '身体' },
];

export const JINKOU_SIXIANG_WUXING = {
	'金': { tianshi: '鸣（风声、雷）', dili: '道路、山石', renshi: '凶恶、干脆刚急', bingyuan: '肺、大肠、口干、便结' },
	'木': { tianshi: '风', dili: '林野、草木、果园', renshi: '奢华、仁义恬静', bingyuan: '肝胆、筋、神经、四肢' },
	'水': { tianshi: '雨（雾冰霜雪）', dili: '河道、沟涧', renshi: '漂流、性弱无主张', bingyuan: '肾、骨、毛发、膀胱、结石' },
	'火': { tianshi: '晴', dili: '高山', renshi: '急性、虚荣好张扬', bingyuan: '心、眼、小肠' },
	'土': { tianshi: '云（多云、毛毛雨）', dili: '平地', renshi: '淳厚、热心、性扭', bingyuan: '脾胃、肠胃、血肉' },
};

export const JINKOU_SIXIANG_WUXING_COLS = [
	{ key: 'tianshi', label: '天时' },
	{ key: 'dili', label: '地理' },
	{ key: 'renshi', label: '人事·性情' },
	{ key: 'bingyuan', label: '病源·脏腑' },
];

export const JINKOU_TIANQI_TEXT = {
	'水': '水旺主雨，兼雾、冰、霜、雪之象。',
	'土': '土旺主云，多云或毛毛细雨。',
	'火': '火旺主晴，或多云转晴。',
	'木': '木旺主风。',
	'金': '金旺主鸣，风声、雷声之象。',
};

