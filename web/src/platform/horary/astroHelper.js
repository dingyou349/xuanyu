/* [vendored-horary] generated 产物 · 移动端 shim：原版 components/astro/AstroHelper.js 的经纬度换算五函数逐字提取
 * （原版 AstroHelper.js 其余 1400 余行依赖 antd / divination/data/hellenisticData 全量数据，
 *   卜卦面板只需这五个纯函数：度分拆解、经纬度串 ↔ 十进制度。）
 * 原版路径: components/astro/AstroHelper.js
 * 原版 sha256: 69f70b37462cf6fb9de0a7319282853561ba80bea8ce44c35e01146f72da247b
 * 函数体一字未改，仅前置 `export `；逐字复核见 web/tests/horary-original-source-parity.test.ts。
 */
export function splitDegree(degree){
	let res = [];
	let degstr = degree + '';
	degstr = degstr.toLowerCase();
	let parts = degstr.split('e');
	let deg = parseFloat(degree + '');
	res[0] = parseInt(degree + '');
	let neg = false;
	if(deg < 0){
		neg = true;
		deg = Math.abs(deg);
		res[0] = Math.abs(res[0]);
	}

	if(parts.length === 2 && parseInt(parts[1]) < 0){
		res[0] = 0;
		deg = 0;
	}
	let minute = (deg - res[0]) * 60;
	res[1] = parseInt(Math.floor(minute) + '');
	let sec = (minute - res[1]) * 60;
	res[2] = parseInt(Math.round(sec) + '');
	if(res[2] === 60){
		res[1] = res[1] + 1;
		res[2] = 0;
	}
	if(res[1] === 60){
		res[0] = res[0] + 1;
		res[1] = 0;
	}
	if(neg){
		res[0] = 0 - res[0];
		res[3] = ['-'];
	}
	return res;
}

export function convertLatToStr(degree){
	// 方向按【原始值符号】判:|值|<1 时 splitDegree 的度部分=0、负号会丢(-0 === 0),
	// 若用 deg[0]>=0 判向会把 -0.12° 误判成北/东。度分一律取绝对值,补两位。
	const v = parseFloat(degree + '');
	const dir = (Number.isFinite(v) && v < 0) ? 's' : 'n';
	const deg = splitDegree(Math.abs(Number.isFinite(v) ? v : 0));
	const min = Math.abs(deg[1] || 0);
	return (Math.abs(deg[0] || 0)) + dir + (min >= 10 ? min : '0' + min);
}

export function convertLonToStr(degree){
	const v = parseFloat(degree + '');
	const dir = (Number.isFinite(v) && v < 0) ? 'w' : 'e';
	const deg = splitDegree(Math.abs(Number.isFinite(v) ? v : 0));
	const min = Math.abs(deg[1] || 0);
	return (Math.abs(deg[0] || 0)) + dir + (min >= 10 ? min : '0' + min);
}

export function convertLatStrToDegree(lat){
	if(lat === undefined || lat === null){
		return null;
	}
	const str = `${lat}`.toLowerCase().trim();
	let positive = 1;
	let parts = str.split('n');
	if(parts.length === 1){
		parts = str.split('s');
		positive = -1;
	}
	const deg = parseInt(parts[0], 10) || 0;
	const min = parts.length > 1 ? (parseInt(parts[1], 10) || 0) : 0;
	return (deg + min / 60.0) * positive;
}

export function convertLonStrToDegree(lon){
	if(lon === undefined || lon === null){
		return null;
	}
	const str = `${lon}`.toLowerCase().trim();
	let positive = 1;
	let parts = str.split('e');
	if(parts.length === 1){
		parts = str.split('w');
		positive = -1;
	}
	const deg = parseInt(parts[0], 10) || 0;
	const min = parts.length > 1 ? (parseInt(parts[1], 10) || 0) : 0;
	return (deg + min / 60.0) * positive;
}
