/* [vendored-sanshi] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/astro/AstroHelper.js
 * 原版 sha256: 69f70b37462cf6fb9de0a7319282853561ba80bea8ce44c35e01146f72da247b
 * 区间: 34-69（逐字切片，区间 sha256 见 meta.files）
 * 归一化 0 处声明变更，逐条见 web/tests/fixtures/sanshi-original-source-oracle.json（meta.files["astroHelper.js"]）
 * 正文与原版逐字一致；还原校验: web/tests/sanshi-original-source-parity.test.ts
 */// ── vendored-imports-begin ──
// ── vendored-body-begin ──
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
