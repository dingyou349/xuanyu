// 印占瑜伽成立条件(后端按规则表逐条拼出的中文条件式)→ 英文。
// 条件式有括号与「且 / 或」嵌套,按句式整句套会把两条并列条件切错位,所以照它的文法拆:
//   式 = 项(,且 项)* | 项(,或 项)*;项 = (式) | 非 项 | 一条子句。有一条子句认不出就整式不译(返回 undefined)。
const PLANET = { 太阳: 'Sun', 月亮: 'Moon', 火星: 'Mars', 水星: 'Mercury', 木星: 'Jupiter', 金星: 'Venus', 土星: 'Saturn', 罗睺: 'Rahu', 计都: 'Ketu', 上升: 'Ascendant' };
const SIGN = { 白羊: 'Aries', 金牛: 'Taurus', 双子: 'Gemini', 巨蟹: 'Cancer', 狮子: 'Leo', 处女: 'Virgo', 天秤: 'Libra', 天蝎: 'Scorpio', 射手: 'Sagittarius', 摩羯: 'Capricorn', 水瓶: 'Aquarius', 双鱼: 'Pisces' };
const MODALITY = { 活动座: 'movable signs', 固定座: 'fixed signs', 双体座: 'dual signs' };
const HAS = Object.prototype.hasOwnProperty;

function ord(n){
	const v = Number(n);
	const t = v % 100;
	if(t >= 11 && t <= 13){ return `${v}th`; }
	return `${v}${['th', 'st', 'nd', 'rd'][v % 10] || 'th'}`;
}
function point(s){
	const v = s.trim();
	if(HAS.call(PLANET, v)){ return PLANET[v]; }
	let m = v.match(/^(\d+)宫主$/);
	if(m){ return `${ord(m[1])} lord`; }
	m = v.match(/^(\d+)宫$/);
	if(m){ return `${ord(m[1])} house`; }
	m = v.match(/^(.+)的星主$/);
	if(m){ const p = point(m[1]); return p === undefined ? undefined : `dispositor of the ${p}`; }
	return undefined;
}
function points(s){
	const list = s.split('、').map(point);
	return list.some((p)=>p === undefined) ? undefined : list;
}
const houseList = (s)=>(/^\d+(、\d+)*$/.test(s) ? s.split('、').map(ord).join(', ') : undefined);
const many = (s)=>s.indexOf('、') >= 0;
function signs(s){
	const v = s.replace(/座$/, '');
	if(HAS.call(MODALITY, s)){ return MODALITY[s]; }
	const list = v.split('或').map((x)=>SIGN[x.replace(/座$/, '')]);
	return list.some((x)=>!x) ? undefined : list.join(' or ');
}
// [句式, 出英文的函数];写得具体的在前
const CLAUSES = [
	[/^昼生$/, ()=>'day birth'],
	[/^夜生$/, ()=>'night birth'],
	[/^七曜共占(\d+)座$/, (m)=>`the seven planets occupy ${m[1]} sign${m[1] === '1' ? '' : 's'}`],
	[/^七曜不入([\d、]+)宫$/, (m)=>{ const h = houseList(m[1]); return h && `none of the seven planets in the ${h} house${many(m[1]) ? 's' : ''}`; }],
	[/^七曜不入(.+)$/, (m)=>{ const s = signs(m[1]); return s && `none of the seven planets in ${s}`; }],
	[/^([\d、]+)宫各(恰有|至少有)(\d+)星$/, (m)=>{ const h = houseList(m[1]); return h && `${m[2] === '恰有' ? 'exactly' : 'at least'} ${m[3]} planet${m[3] === '1' ? '' : 's'} in ${many(m[1]) ? 'each of the' : 'the'} ${h} house${many(m[1]) ? 's' : ''}`; }],
	[/^([\d、]+)宫(恰有|至少有)(\d+)星$/, (m)=>{ const h = houseList(m[1]); return h && `${m[2] === '恰有' ? 'exactly' : 'at least'} ${m[3]} planet${m[3] === '1' ? '' : 's'} in the ${h} house${many(m[1]) ? 's' : ''}`; }],
	[/^(.+)之一在(.+)起第([\d、]+)宫$/, (m)=>{ const p = points(m[1]); const b = point(m[2]); const h = houseList(m[3]); return p && b && h && `one of ${p.join(', ')} in the ${h} house from the ${b}`; }],
	[/^(.+?)在(.+)起第([\d、]+)宫$/, (m)=>{ const p = point(m[1]); const b = point(m[2]); const h = houseList(m[3]); return p && b && h && `${p} in the ${h} house from the ${b}`; }],
	[/^(.+?)在(.+)的角宫$/, (m)=>{ const p = point(m[1]); const b = point(m[2]); return p && b && `${p} in an angle from the ${b}`; }],
	[/^(.+?)与(.+)同座$/, (m)=>{ const p = point(m[1]); const b = point(m[2]); return p && b && `${p} in the same sign as the ${b}`; }],
	[/^(.+)在角宫$/, (m)=>{ const p = point(m[1]); return p && `${p} in an angle`; }],
	[/^(.+)在([奇偶])座$/, (m)=>{ const p = point(m[1]); return p && `${p} in an ${m[2] === '奇' ? 'odd' : 'even'} sign`; }],
	[/^(.+)在([\d、]+)宫$/, (m)=>{ const p = point(m[1]); const h = houseList(m[2]); return p && h && `${p} in the ${h.replace(/, (?=[^,]*$)/, ' or ')} house`; }],
	[/^(.+)入旺$/, (m)=>{ const p = point(m[1]); return p && `${p} exalted`; }],
	[/^(.+?)照(.+)$/, (m)=>{ const p = point(m[1]); const b = point(m[2]); return p && b && `${p} aspects the ${b}`; }],
	[/^(.+?)在(.+)$/, (m)=>{ const p = point(m[1]); const s = signs(m[2]); return p && s && `${p} in ${HAS.call(MODALITY, m[2]) ? `a ${s.replace(/s$/, '')}` : s}`; }],
];
function clause(s){
	for(let i = 0; i < CLAUSES.length; i += 1){
		const m = s.match(CLAUSES[i][0]);
		if(m){ const out = CLAUSES[i][1](m); if(out){ return out.replace(/\bthe (Sun|Moon|Ascendant)\b/g, 'the $1').replace(/\bthe (Mars|Mercury|Jupiter|Venus|Saturn|Rahu|Ketu)\b/g, '$1'); } }
	}
	return undefined;
}
// 最外层按「,且 / ,或」切开(括号里的不切)
function splitTop(s){
	const parts = []; const joints = [];
	let depth = 0; let from = 0;
	for(let i = 0; i < s.length; i += 1){
		if(s[i] === '('){ depth += 1; }
		else if(s[i] === ')'){ depth -= 1; if(depth < 0){ return null; } }
		else if(depth === 0 && /^[,，][且或]/.test(s.slice(i, i + 2))){ parts.push(s.slice(from, i)); joints.push(s[i + 1]); from = i + 2; i += 1; }
	}
	if(depth !== 0){ return null; }
	parts.push(s.slice(from));
	return { parts, joints };
}
function expr(s){
	const cut = splitTop(s.trim());
	if(!cut){ return undefined; }
	const out = [];
	for(let i = 0; i < cut.parts.length; i += 1){
		const t = term(cut.parts[i].trim());
		if(t === undefined){ return undefined; }
		out.push(i ? `${cut.joints[i - 1] === '且' ? ', and ' : ', or '}${t}` : t);
	}
	return out.join('');
}
function term(s){
	if(/^非 ?/.test(s)){ const t = term(s.replace(/^非 ?/, '')); return t && `not ${/^\(/.test(t) ? t : `(${t})`}`; }
	if(/^\(/.test(s) && /\)$/.test(s)){ const t = expr(s.slice(1, -1)); return t && `(${t})`; }
	return clause(s);
}
export function vedicCondEn(text){
	const out = expr(`${text}`);
	return out ? out.charAt(0).toUpperCase() + out.slice(1) : undefined;
}
