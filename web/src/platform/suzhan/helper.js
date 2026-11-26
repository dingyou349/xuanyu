/* [vendored-suzhan · 移动端 shim] 原版 utils/helper.js 的宿盘绘图闭包子集（mobile 降级实现，不冒充原版逐字副本）。
 * 原版路径: utils/helper.js
 * 原版 sha256: 6858007fd2e1c0af9c1b8a2b6fbe5b25799651fc5ba67280b1cc201086b5b99b
 * 逐字提取: randomStr / detectOS / distanceInCircleAbs（生成产物，逐条见
 *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.extracted["helper.js"].slices））。
 * 移动端不移植原版工具提示富文本子系统（antd/Msg/forge 依赖不可随包）：宿盘宿主一律传 divTooltip=null，
 * 原版 setupToolTip/genTooltip 在该入参下亦整体早退，故此四处为显式移动端 stub，不伪造任何提示内容。
 */

export function genHtml(){ return ''; }
export function setupFloatingTooltip(){}
export function positionFloatingTooltip(){}
export function creatTooltip(){ return null; }

export function randomStr(len){
	const txt = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n',
		'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z', 
		'_0', '_1', '_2', '_3', '_4', '_5', '_6', '_7', '_8', '_9', ];
	let length = len ? len : 8;
	const res= [];
	for(let i=0; i<length; i++){
		let idx = Math.floor(Math.random()*1000) % txt.length;
		res.push(txt[idx]);
	}
	return res.join('');
}

export function detectOS() {
	let sUserAgent = navigator.userAgent;
	 
	let isIPhone = new RegExp('\\biPhone\\b|\\biPod\\b', 'i').test(window.navigator.userAgent);
	let isIPad = new RegExp('\\biPad\\b', 'i').test(window.navigator.userAgent);
	let isWin = (navigator.platform === "Win32") || (navigator.platform === "Win64") || (navigator.platform === "Windows");
	let isMac = (navigator.platform === "Mac68K") || (navigator.platform === "MacPPC") || (navigator.platform === "Macintosh") || (navigator.platform === "MacIntel");
	if (isMac || isIPhone || isIPad) return "Mac";
	let isUnix = (navigator.platform === "X11") && !isWin && !isMac;
	if (isUnix) return "Unix";
	let isLinux = (String(navigator.platform).indexOf("Linux") > -1);
	 
	let isAndroid = new RegExp('\\bAndroid\\b', 'i').test(window.navigator.userAgent);
	let bIsAndroid = isAndroid | sUserAgent.toLowerCase().indexOf('android') > -1;
	if (isLinux) {
		if(bIsAndroid) 
			return "Android";
		else 
			return "Linux";
	}
	if (isWin) {
		return 'Windows'
	}
	return "other";
}

export function distanceInCircleAbs(ang1, ang2){
	if(ang1 > 270 && ang2 >=0 && ang2 <= 90){
		return 360 - ang1 + ang2;
	}else if(ang2 > 270 && ang1 >=0 && ang1 <= 90){
		return 360 - ang2 + ang1;
	}

	let delta = Math.abs(ang2 - ang1);
	if(delta > 180){
		// 原 `360 - 180` 把所有 >180 的分离一律折成常量 180(应为 360-delta)
		delta = 360 - delta;
	}
	return delta;
}
