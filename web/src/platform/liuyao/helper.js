// 六爻工具沿用参考端入口，取数使用系统随机源。
import { randomInt } from '../castRandom';

export function randomStr(len) {
	const txt = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n',
		'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
		'_0', '_1', '_2', '_3', '_4', '_5', '_6', '_7', '_8', '_9', ];
	let length = len ? len : 8;
	const res = [];
	for (let i = 0; i < length; i++) {
		let idx = randomInt(txt.length);
		res.push(txt[idx]);
	}
	return res.join('');
}

export function randomNum(exp) {
	let expn = exp > 0 ? exp : 4;
	return randomInt(10 ** expn);
}

export function littleEndian(bits) {
	let n = 0;
	for (let i = 0; i < bits.length; i++) {
		let v = bits[i];
		if (v < 0) {
			return -1;
		}
		n = n | (v << i);
	}
	return n;
}

export function formatDate(dt) {
	let str = dt.getFullYear() + '-';
	let m = dt.getMonth() + 1;
	m = m < 10 ? '0' + m : m + '';
	let d = dt.getDate();
	d = d < 10 ? '0' + d : d + '';
	let h = dt.getHours();
	let min = dt.getMinutes();
	let sec = dt.getSeconds();
	h = h < 10 ? '0' + h : h + '';
	min = min < 10 ? '0' + min : min + '';
	sec = sec < 10 ? '0' + sec : sec + '';
	return str + m + '-' + d + ' ' + h + ':' + min + ':' + sec;
}
