// ─── vendored · 原版逐字节复制（仅 import 路径/模块格式归一化） ───
// 来源: astrostudyui/src/components/liureng/LRPanStyle.js
// 原文件 sha256: c8e7fc748e503beb7b1ac56160995e8083d4170a3d553a3ee25150be7e55b7dd
// 本文件正文 sha256: 941377db2b1cdc643c7aef077004dc7e58b05f1bc964dd5cd02c16fcdd4f2cd0
// import 归一化: ./LRConst → ./LRConst.js
// 模块格式: 原样 ESM
// @vendored-body-below
import * as LRConst from './LRConst.js';

const TWELVE_PAN_STYLE_NAMES = [
	'伏吟式',
	'进连茹式',
	'进间传式',
	'生胎式',
	'顺三合式',
	'四墓覆生式',
	'反吟式',
	'四绝体式',
	'逆三合式',
	'病胎式',
	'退间传式',
	'退连茹式',
];

const TWELVE_PAN_STYLE_DISTANCE_LABELS = [
	'原位',
	'前一',
	'前二',
	'前三',
	'前四',
	'前五',
	'前六',
	'前七',
	'前八',
	'前九',
	'前十',
	'前十一',
];

function normalizeBranch(raw){
	const txt = `${raw || ''}`;
	for(let i=txt.length - 1; i>=0; i--){
		const ch = txt.substr(i, 1);
		if(LRConst.ZiList.indexOf(ch) >= 0){
			return ch;
		}
	}
	return '';
}

export function resolveLiuRengTwelvePanStyle(yueBranch, timeBranch){
	const yue = normalizeBranch(yueBranch);
	const time = normalizeBranch(timeBranch);
	if(!yue || !time){
		return null;
	}
	const yueIndex = LRConst.ZiList.indexOf(yue);
	const timeIndex = LRConst.ZiList.indexOf(time);
	if(yueIndex < 0 || timeIndex < 0){
		return null;
	}
	const distance = (yueIndex - timeIndex + 12) % 12;
	return {
		index: distance,
		name: TWELVE_PAN_STYLE_NAMES[distance] || '',
		distanceLabel: TWELVE_PAN_STYLE_DISTANCE_LABELS[distance] || '',
		yueBranch: yue,
		timeBranch: time,
	};
}

