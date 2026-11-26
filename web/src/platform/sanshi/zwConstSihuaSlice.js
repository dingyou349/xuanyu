/* [vendored-sanshi] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: constants/ZWConst.js
 * 原版 sha256: 9c885d0d6a7ae12ef98e72769ada9d7225f903374540fa03b37f39c1df777cf7
 * 区间: 17-71（逐字切片，区间 sha256 见 meta.files）
 * 归一化 0 处声明变更，逐条见 web/tests/fixtures/sanshi-original-source-oracle.json（meta.files["zwConstSihuaSlice.js"]）
 * 正文与原版逐字一致；还原校验: web/tests/sanshi-original-source-parity.test.ts
 */// ── vendored-imports-begin ──
import { SIHUA_BASE as ZW_SIHUA_BASE, sihuaTable as zwSihuaTable } from './ziweiSchools.js';
// ── vendored-body-begin ──
export const SiHuaTables = {
	beipai: Object.assign({}, ZW_SIHUA_BASE),      // 通用/飞星口径(＝SIHUA_BASE)
	zhongzhou: zwSihuaTable('zhongzhou'),
	quanshu: zwSihuaTable('quanshu'),
	beixiang: zwSihuaTable('beixiang_tianxiang'),  // 真·北派:天同科·天相忌
};

// 当前流派（可变单例，镜像 ZWChart；默认=现状）。
export const ZWSchool = { school: 'beipai' };

// [A4] 挂载/导出侧临时注入的自定义四化表(可变单例;非 null 时 custom 档优先于 localStorage)。
// 挂载 builder set → 用毕 finally 清 null,绝不写 LS ——崩溃残留也不会污染用户本机偏好。
export const ZWSihuaCustom = { override: null };

// 自定义四化表归一/校验:接受对象或 JSON 字符串,形状={干:[禄,权,科,忌]}(每干 4 星名)。
// 至少一干合法即返归一表(缺干=该干回落通用表);全坏/空返 null(调用侧不注入=零行为)。
export function normalizeSihuaCustomTable(raw){
	let obj = raw;
	if(typeof raw === 'string'){
		if(!raw.trim()){ return null; }
		try{ obj = JSON.parse(raw); }catch(e){ return null; }
	}
	if(!obj || typeof obj !== 'object' || Array.isArray(obj)){ return null; }
	const out = {};
	'甲乙丙丁戊己庚辛壬癸'.split('').forEach((g)=>{
		const row = obj[g];
		if(Array.isArray(row) && row.length === 4 && row.every((x)=>typeof x === 'string' && x.trim())){
			out[g] = row.map((x)=>x.trim());
		}
	});
	return Object.keys(out).length ? Object.assign({}, SiHuaTables.beipai, out) : null;
}

// 取当前流派的十干四化表；custom 先查注入单例(挂载侧)再读 localStorage，缺/坏一律回退 beipai（安全兜底）。
export function getActiveSiHuaGan(){
	const s = ZWSchool.school;
	if(s === 'custom'){
		if(ZWSihuaCustom.override && typeof ZWSihuaCustom.override === 'object'){ return ZWSihuaCustom.override; }
		try{
			const c = JSON.parse(localStorage.getItem('ziweiSihuaCustom'));
			if(c && typeof c === 'object'){ return c; }
		}catch(e){ /* 解析失败回退 */ }
		return SiHuaTables.beipai;
	}
	return SiHuaTables[s] || SiHuaTables.beipai;
}

// 兼容垫片：保留 SiHua.gan 旧引用（RuleSihua/ZWIndicator 等读它），切流派时刷新即可跟随。
export let SiHua = {
	hua: ["禄", "权", "科", "忌"],
	gan: SiHuaTables.beipai
};
export function refreshActiveSiHua(){
	SiHua.gan = getActiveSiHuaGan();
}
