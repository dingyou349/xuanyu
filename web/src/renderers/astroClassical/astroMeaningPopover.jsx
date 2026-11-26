/* [vendored-astro-classical-shim] mobile 端降级实现（非原版逐字副本）
 * 原版: components/astro/AstroMeaningPopover.js（依赖 antd Popover —— 移动端无 antd 依赖）
 * 语义: 释义总开关为关（移动端恒为关，即原版默认态）时逐字等价于原版（直接返回 node）；
 *       开关为开时原版包 antd Popover，此处降级为不包裹（仅此一处行为差异，已在 fixture 登记）。
 * isMeaningEnabled 与原版同式：flag === 1 || flag === true。
 */
export function isMeaningEnabled(flag){
	return flag === 1 || flag === true;
}

export function wrapWithMeaning(node, enabled, tip){
	if(!enabled || !tip){
		return node;
	}
	return node;   // mobile 降级：无 antd Popover，直接展示原节点（不伪造释义内容）
}
