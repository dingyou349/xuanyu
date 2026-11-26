// 原版 utils/helper 中 ChuangChart 实际使用的两个函数（逐字保留）。
// 二者只用于绘图/提示，不参与三传计算。
export function randomStr() {
	// 仅用于 SVG 元素 id；固定返回以保持原版金标可复现，不参与任何算法判断。
	return 'x';
}
export function creatTooltip() { return null; }
