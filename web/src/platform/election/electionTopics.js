/* [extracted-election] 星阙原版逐字提取（Windows Horosa-Web）
 * 原版路径: components/election/ElectionMain.js
 * 提取块: ELECTION_TOPICS（26 用事总表）/ ELECTION_TOPIC_GROUPS（分组）/ GRADE_DOT（分级色点）
 *   三处均为纯字面量 const,正文逐字;逐块 sha256 与提取值见
 *   web/tests/fixtures/election-original-source-oracle.json（meta.extracted.electionMain）
 * 提取校验: web/tests/election-original-source-parity.test.ts
 */export const ELECTION_TOPICS = [
	{ value: 'marriage', label: '结婚 / 订婚' },
	{ value: 'business', label: '创业 / 开业 / 开市' },
	{ value: 'organization', label: '团体组织成立' },
	{ value: 'move_in', label: '入宅 / 迁居' },
	{ value: 'buy_property', label: '购屋 / 租屋' },
	{ value: 'buy_land', label: '购地' },
	{ value: 'renovation', label: '整修 / 动土 / 破土' },
	{ value: 'trade', label: '买卖交易' },
	{ value: 'buy_car', label: '购车 / 交车' },
	{ value: 'contract', label: '签约 / 承诺' },
	{ value: 'registration', label: '登记 / 申请' },
	{ value: 'diet', label: '节食 / 戒习惯' },
	{ value: 'pursue_love', label: '追求爱情 / 求职' },
	{ value: 'team_departure', label: '队伍出发 / 比赛' },
	{ value: 'surgery', label: '手术' },
	{ value: 'medication', label: '用药 / 服药' },   // [Q-151/AX-19②] 引擎早有用药判据(月落主病星座+吉相),此前页面不可达
	{ value: 'banquet', label: '宴会 / 就职典礼' },
	{ value: 'travel', label: '出行' },
	{ value: 'blessing', label: '祈福 / 安香 / 法会' },
	{ value: 'general_day', label: '大众吉日' },
	// R2 六新分科
	{ value: 'planting', label: '播种 / 种植 / 农耕' },
	{ value: 'sailing', label: '海行 / 航海' },
	{ value: 'litigation', label: '诉讼 / 战阵 / 竞争' },
	{ value: 'release', label: '释囚 / 解约脱身' },
	{ value: 'haircut', label: '理发 / 剪甲' },
	{ value: 'talisman', label: '制作护符' },
];
export const ELECTION_TOPIC_GROUPS = [
	{ label: '人生礼俗', values: ['marriage', 'pursue_love', 'banquet', 'general_day'] },
	{ label: '营建居所', values: ['move_in', 'buy_property', 'buy_land', 'renovation', 'planting'] },
	{ label: '商贸契约', values: ['business', 'organization', 'trade', 'buy_car', 'contract', 'registration', 'litigation', 'release'] },
	{ label: '出行', values: ['travel', 'team_departure', 'sailing'] },
	{ label: '医疗身体', values: ['surgery', 'medication', 'diet', 'haircut'] },
	{ label: '术法护符', values: ['blessing', 'talisman'] },
];
export const GRADE_DOT = { 极佳: '#2f9e6f', 不错: '#1aa3b8', 中等: '#3b82f6', 欠佳: '#e07a3b', '不宜（含红线）': '#cf3b3b' };
