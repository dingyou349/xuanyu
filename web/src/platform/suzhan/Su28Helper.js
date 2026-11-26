/* [vendored-suzhan] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/su28/Su28Helper.js
 * 原版 sha256: 3662c426f12264b64142f4619875f438b5133ceb6ec4ab42473ee84997684b91
 * 归一化 1 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.files["Su28Helper.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/suzhan-vendored-sha256.test.ts
 */// ── vendored-body-begin ──

import * as AstroConst from '../../renderers/astroClassical/astroConst.js';

export const Su28 = [
	'角', '亢', '氐', '房', '心', '尾', '箕',
	'斗', '牛', '女', '虚', '危', '室', '壁',
	'奎', '娄', '胃', '昴', '毕', '觜', '参',
	'井', '鬼', '柳', '星', '张', '翼', '轸'
];


let suToSign = [
	AstroConst.LIBRA, AstroConst.LIBRA,
	AstroConst.SCORPIO, AstroConst.SCORPIO, AstroConst.SCORPIO,
	AstroConst.SAGITTARIUS, AstroConst.SAGITTARIUS,
	AstroConst.CAPRICORN, AstroConst.CAPRICORN, 
	AstroConst.AQUARIUS, AstroConst.AQUARIUS, AstroConst.AQUARIUS, 
	AstroConst.PISCES, AstroConst.PISCES,
	AstroConst.ARIES, AstroConst.ARIES,
	AstroConst.TAURUS, AstroConst.TAURUS, AstroConst.TAURUS,
	AstroConst.GEMINI, AstroConst.GEMINI,
	AstroConst.CANCER, AstroConst.CANCER,
	AstroConst.LEO, AstroConst.LEO, AstroConst.LEO,
	AstroConst.VIRGO, AstroConst.VIRGO, AstroConst.VIRGO
];

// 宿色 / 宿底色一律按访问时的调色板求值(getSu28Color / getSu28ColorCircle / getSu28FillColorCircle):此前四个模块级数组在 import 期
// 就把 AstroConst.AstroColor 读死,切明暗后永远是亮主题的色,已删。
export function getSu28Color(i){
	let sig = suToSign[i];
	return AstroConst.AstroColor[sig];
}

export function getSu28ColorCircle(su){
	let sig = su.sign
	return AstroConst.AstroColor[sig];
}

export function getSu28PlanetColorCircle(planet, sumap, sigraList){
	let sn = planet.su28;
	let su = sumap.get(sn)					
	let suSig = su.sign;
	let sigidx = AstroConst.LIST_SIGNS.indexOf(suSig);
	let nxtsigidx = (sigidx + 1) % 12;
	let nxtsig = AstroConst.LIST_SIGNS[nxtsigidx];
	let sigra = sigraList[sigidx];
	let nxtsigra = sigraList[nxtsigidx];
	let prevra = sigra.ra;
	let nxtra = nxtsigra.ra;
	let chkra = planet.ra;
	if(nxtra < prevra){
		nxtra = nxtra + 360;
	}
	if(chkra < prevra){
		chkra  = chkra + 360
	}
	if(prevra <= chkra && chkra < nxtra){
		return AstroConst.AstroColor[suSig];
	}
	return AstroConst.AstroColor[nxtsig];
}

export function getSu28FillColorCircle(su){
	let sig = su.sign
	return AstroConst.AstroColor.SignFill[sig];
}

let suToSignMap = new Map();

export function getSu28Sign(su28){
	if(suToSignMap.size === 0){
		for(let i=0; i<Su28.length; i++){
			let su = Su28[i];
			let sign = suToSign[i];
			suToSignMap.set(su, sign);
		}
	}
	return suToSignMap.get(su28);
}

