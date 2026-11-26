/* [vendored-suzhan · 移动端 shim] 原版 components/astro/AstroHelper.js 的 splitDegree 单函数逐字提取
 * （原版 AstroHelper.js 其余 1400 余行依赖 divination/data/hellenisticData 与 antd 组件，宿盘绘图闭包不引用）。
 * 原版路径: components/astro/AstroHelper.js
 * 原版 sha256: 69f70b37462cf6fb9de0a7319282853561ba80bea8ce44c35e01146f72da247b
 * 函数体一字未改，仅前置 `export `；逐字复核见 web/tests/suzhan-vendored-sha256.test.ts。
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
