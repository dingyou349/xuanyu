/* [vendored-election] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: divination/data/signFertility.js
 * 原版 sha256: 2f78ed398752c4e4afe3facab1335e8cd979edac3cd7d6ac415d6e3a4f901925
 * 归一化 0 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/election-original-source-oracle.json（meta.files["signFertility.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/election-original-source-parity.test.ts
 */// ── vendored-body-begin ──
// divination/data/signFertility.js
// 择日育性四档(播种/理发共用;择日文档口径,与 signs.js 的卜卦三档 fertility 字段并行不混用):
//   最肥沃=水象三座;肥沃=金牛(摩羯宜根茎);半育=天秤/摩羯;不育=白羊/双子/狮子/室女/人马/宝瓶。
export const SIGN_FERTILITY_4 = {
	cancer: 'most_fertile', scorpio: 'most_fertile', pisces: 'most_fertile',
	taurus: 'fertile',
	libra: 'semi_fertile', capricorn: 'semi_fertile',
	aries: 'barren', gemini: 'barren', leo: 'barren', virgo: 'barren', sagittarius: 'barren', aquarius: 'barren',
};

export const FERTILITY_CN = {
	most_fertile: '最肥沃', fertile: '肥沃', semi_fertile: '半育', barren: '不育/干',
};

export const FERTILE_SET = ['cancer', 'scorpio', 'pisces', 'taurus'];          // 播种可用
export const MOST_FERTILE_SET = ['cancer', 'scorpio', 'pisces'];               // 首推
export const BARREN_SET = ['aries', 'gemini', 'leo', 'virgo', 'sagittarius', 'aquarius'];

export function fertilityOf(sign){
	return SIGN_FERTILITY_4[sign] || null;
}

export default SIGN_FERTILITY_4;
