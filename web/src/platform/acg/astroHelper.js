/* [vendored-acg · 移动端 shim] 原版 components/astro/AstroHelper.js 的两个经纬字符串换算函数逐字提取
 * （原版 AstroHelper.js 其余 1400 余行依赖 divination/data/hellenisticData 与 antd 组件，ACG 闭包不引用）。
 * 原版路径: components/astro/AstroHelper.js
 * 原版 sha256: 69f70b37462cf6fb9de0a7319282853561ba80bea8ce44c35e01146f72da247b
 * 函数体一字未改（含 `export ` 前缀，与逐字复核同式）；复核见 web/tests/acg-original-source-parity.test.ts。
 */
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
