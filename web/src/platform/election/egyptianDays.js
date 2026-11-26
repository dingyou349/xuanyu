/* [vendored-election] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: divination/data/egyptianDays.js
 * 原版 sha256: 913e661f6f99be87f56b412132fe2d0e5d410c22073023e255af7f45256314d6
 * 归一化 0 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/election-original-source-oracle.json（meta.files["egyptianDays.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/election-original-source-parity.test.ts
 */// ── vendored-body-begin ──
// 埃及凶日(Dies Aegyptiaci)·中世纪历书传统 24 日表(每月两日,公历月/日)。
// 低严重度:历书类禁忌,现代实务仅作提醒,不与盘面因素同权。
export const EGYPTIAN_DAYS = {
	1: [1, 25], 2: [4, 26], 3: [1, 28], 4: [10, 20], 5: [3, 25], 6: [10, 16],
	7: [13, 22], 8: [1, 30], 9: [3, 21], 10: [3, 22], 11: [5, 28], 12: [7, 22],
};

// dateStr 'YYYY-MM-DD' → 是否埃及凶日
export function isEgyptianDay(dateStr){
	const m = /^\s*-?\d{1,4}-(\d{1,2})-(\d{1,2})/.exec(String(dateStr || ''));
	if(!m) return false;
	const mo = parseInt(m[1], 10); const d = parseInt(m[2], 10);
	const days = EGYPTIAN_DAYS[mo];
	return !!(days && days.indexOf(d) >= 0);
}

export default EGYPTIAN_DAYS;
