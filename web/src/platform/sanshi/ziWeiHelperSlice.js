/* [vendored-sanshi] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/ziwei/ZiWeiHelper.js
 * 原版 sha256: 0891dc79758ab07ff25b49fe6c349884572805b6c2edc008f41d5dab2ebf647f
 * 区间: 415-444（逐字切片，区间 sha256 见 meta.files）
 * 归一化 0 处声明变更，逐条见 web/tests/fixtures/sanshi-original-source-oracle.json（meta.files["ziWeiHelperSlice.js"]）
 * 正文与原版逐字一致；还原校验: web/tests/sanshi-original-source-parity.test.ts
 */// ── vendored-imports-begin ──
import * as ZWConst from './zwConstSihuaSlice.js';
// ── vendored-body-begin ──
export function getLayerSihua(chartObj, gan){
	const res = [];
	if(!chartObj || !gan){
		return res;
	}
	const ganhua = ZWConst.getActiveSiHuaGan()[gan];
	if(!ganhua){
		return res;
	}
	const huaNames = ZWConst.SiHua.hua; // [禄,权,科,忌]
	const houses = chartObj.houses || [];
	for(let h=0; h<4; h++){
		const starName = ganhua[h];
		let houseIndex = -1;
		for(let i=0; i<houses.length; i++){
			const groups = ['starsMain','starsAssist','starsEvil','starsOthersGood','starsOthersBad','starsSmall','stars'];
			let found = false;
			for(const key of groups){
				const arr = houses[i] && houses[i][key] ? houses[i][key] : [];
				if(arr.some((s)=> (typeof s === 'string' ? s : (s && s.name)) === starName)){
					found = true;
					break;
				}
			}
			if(found){ houseIndex = i; break; }
		}
		res.push({ star: starName, hua: huaNames[h], houseIndex });
	}
	return res;
}
