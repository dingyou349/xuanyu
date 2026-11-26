// 寻物方位小盘纯函数（原版 components/guazhan/LiuYaoCastPad.js 逐字提取段：
// 「const XIANTIAN_FANG … export function LiuYaoXunWu 之前」）。
// 原文件 sha256 8c842fc92c4bef8526558a7319b6e815a61803d61174be2843d70cdcb381589e
// 提取段 sha256 f9f1b5a83697e55edaa86fda408f930886c8ef725c24d7255634de4b6c18e252

const XIANTIAN_FANG = { 乾: '南', 兑: '东南', 离: '东', 震: '东北', 巽: '西南', 坎: '西', 艮: '西北', 坤: '北' };
const FANG_VEC = { 北: [0, 1], 东北: [1, 1], 东: [1, 0], 东南: [1, -1], 南: [0, -1], 西南: [-1, -1], 西: [-1, 0], 西北: [-1, 1] };
const PERSON_FRAME = { 南: '后', 北: '前', 东: '右', 西: '左', 东南: '右后', 东北: '右前', 西南: '左后', 西北: '左前' }; // 面朝正北
export function xunWuCompute(lines){
	if(!lines || lines.length !== 6){ return null; }
	const tri = (bits) => ({ '111': '乾', '110': '兑', '101': '离', '100': '震', '011': '巽', '010': '坎', '001': '艮', '000': '坤' })[bits.join('')];
	const down = tri(lines.slice(0, 3)), up = tri(lines.slice(3, 6));
	const upFang = XIANTIAN_FANG[up], downFang = XIANTIAN_FANG[down];
	const v1 = FANG_VEC[upFang], v2 = FANG_VEC[downFang];
	const sum = [v1[0] + v2[0], v1[1] + v2[1]];
	const norm = (n) => (n === 0 ? 0 : n > 0 ? 1 : -1);
	const key = Object.keys(FANG_VEC).find((k) => FANG_VEC[k][0] === norm(sum[0]) && FANG_VEC[k][1] === norm(sum[1])) || (sum[0] === 0 && sum[1] === 0 ? '原地(两向相抵)' : '');
	return { up, down, upFang, downFang, personHint: PERSON_FRAME[upFang], combined: key };
}
