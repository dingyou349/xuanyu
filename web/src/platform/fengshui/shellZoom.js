/* [vendored-fengshui · 移动端 shim] 原版 utils/shellZoom 的 getLayoutViewportHeight（布局视口高）。
 * 原版经 zoomDomain.measureLayoutViewport 实测 fixed inset:0 元素的布局高（CSS zoom 下 vh 不可靠）；
 * 移动端同法实测，量不到（未布局/SSR）回落 window.innerHeight。**移动端实现，不是原版逐字副本。**
 */
export function getLayoutViewportHeight() {
	try {
		const el = document.createElement('div');
		el.setAttribute('aria-hidden', 'true');
		el.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;visibility:hidden;pointer-events:none';
		document.body.appendChild(el);
		const h = el.offsetHeight;
		document.body.removeChild(el);
		if (h > 0) { return h; }
	} catch (e) { /* 走回落 */ }
	try { return Math.round(window.innerHeight) || 0; } catch (e) { return 0; }
}
