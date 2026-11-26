// 原版 utils/perfFlags.js 的 flagEnabled 逐字副本（默认开；仅 localStorage 显式 '0' 时关闭）。
// 其余旗标与日历算法无关，未引入。
export function flagEnabled(key) {
	try {
		if (typeof window !== 'undefined' && window.localStorage) {
			return window.localStorage.getItem(key) !== '0';
		}
	} catch (e) {
		// localStorage 不可用时按默认开
	}
	return true;
}
