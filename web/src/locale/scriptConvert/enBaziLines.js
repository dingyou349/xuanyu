// 八字右栏判语(格局成败 / 变格 / 杂格条件 / 盲派做功 / 五行三维)→ 英文。
// 这些句子由 utils/baziGejuYongShen · baziZaGe · baziMangPai · baziWuxing 用干支、五行、十神现拼,
// 组合有几千种,逐句对照收不全,所以照拼法逐项译。有一项认不出就整句不译(返回 undefined),不出半中半英。
// 改那四个文件里的句式时同步改这里;utils/__tests__/enBaziLines.test.js 用大量命例逐句核对。
const HAS = Object.prototype.hasOwnProperty;
const GAN = { 甲: 'Jia', 乙: 'Yi', 丙: 'Bing', 丁: 'Ding', 戊: 'Wu', 己: 'Ji', 庚: 'Geng', 辛: 'Xin', 壬: 'Ren', 癸: 'Gui' };
const ZHI = { 子: 'Zi', 丑: 'Chou', 寅: 'Yin', 卯: 'Mao', 辰: 'Chen', 巳: 'Si', 午: 'Wu', 未: 'Wei', 申: 'Shen', 酉: 'You', 戌: 'Xu', 亥: 'Hai' };
const EL = { 木: 'Wood', 火: 'Fire', 土: 'Earth', 金: 'Metal', 水: 'Water' };
const GOD = { 比: 'Friend', 劫: 'Rob Wealth', 食: 'Eating God', 伤: 'Hurting Officer', 才: 'Indirect Wealth', 财: 'Direct Wealth', 杀: 'Seven Killings', 官: 'Direct Officer', 枭: 'Indirect Resource', 印: 'Direct Resource', 日主: 'Day Master', 日元: 'Day Master' };
const PILLAR = { 年: 'Year', 月: 'Month', 日: 'Day', 时: 'Hour' };
const STATE = { 旺: 'Prosperous', 相: 'Strong', 休: 'Resting', 囚: 'Confined', 死: 'Dead' };
const ROOT = { 禄刃: 'Lu / Blade', 本气库: 'Main Qi, storage branch', 本气: 'Main Qi', 长生: 'Growth', 中气: 'Middle Qi', 余气: 'Residual Qi' };
// 坏格缘由(月令刑冲另拼)
const WHY = {
	伤官见官: 'Hurting Officer meets the Officer', 比劫夺财: 'Peers rob the Wealth', 财星坏印: 'Wealth damages the Resource', 枭神夺食: 'Indirect Resource seizes the Eating God',
	枭夺食伤局: 'Indirect Resource seizes the Output', '财党生杀攻身（无食制）': 'Wealth feeds the Killing against the Day Master, with no Eating God to restrain it',
	'刃旺无制（官杀食伤俱缺）': 'the Blade is strong and unchecked (no Officer, Killing or Output)', 比劫成群无泄无克: 'Peers crowd the chart with nothing to vent or control them',
};
const of = (tbl)=>(k)=>{ if(!HAS.call(tbl, k)){ throw MISS; } return tbl[k]; };
const MISS = new Error('bazi line');
const gan = of(GAN); const zhi = of(ZHI); const el = of(EL); const god = of(GOD); const pillar = of(PILLAR); const state = of(STATE); const root = of(ROOT);
const gz = (s)=>`${gan(s[0])} ${zhi(s[1])}`;
// 「年干」「日支」
const slot = (s)=>`${pillar(s[0])} ${s[1] === '干' ? 'Stem' : 'Branch'}`;
const cap = (s)=>s.charAt(0).toUpperCase() + s.slice(1);
const and = (list)=>(list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
// 同一缘由占两柱时原文照写两遍;英文合成一条、注明次数
function tally(list){
	const m = new Map();
	list.forEach((x)=>m.set(x, (m.get(x) || 0) + 1));
	return Array.from(m.entries()).map(([x, n])=>(n === 1 ? x : `${x} (${n === 2 ? 'twice' : `${n} times`})`));
}
function why(s){
	const m = s.match(/^月令(.)逢([冲刑])$/);
	if(m){ return `the Month Branch ${zhi(m[1])} is ${m[2] === '冲' ? 'clashed' : 'punished'}`; }
	return of(WHY)(s);
}
function rescue(s){
	let m = s.match(/^(.)被(.)合去$/);
	if(m){ return `${gan(m[1])} is combined away by ${gan(m[2])}`; }
	m = s.match(/^(.)\((.)\)克制(.)$/);
	if(m){ return `${gan(m[1])} (${el(m[2])}) restrains ${gan(m[3])}`; }
	throw MISS;
}
const oneOf = (chars)=>`[${chars}]`;   // 正则字符组(分开拼:整串写成 '[…]' 会被段头守卫当成导出段)
const G = oneOf('甲乙丙丁戊己庚辛壬癸'); const Z = oneOf('子丑寅卯辰巳午未申酉戌亥'); const E = oneOf('木火土金水'); const N = '\\d+(?:\\.\\d+)?';
const T = '(?:日主|日元|[比劫食伤才财杀官枭印])';
const r = (s)=>new RegExp(`^${s}$`);

// 杂格破条件
function broken(s){
	let m = s.match(r(`(${Z}{1,2})填实`));
	if(m){ return `${[...m[1]].map(zhi).join(' / ')} is filled in`; }
	m = s.match(r(`(${Z})冲开拱口`));
	if(m){ return `${zhi(m[1])} clashes the enclosure open`; }
	m = s.match(r(`(${Z})被(${Z})合绊`));
	if(m){ return `${zhi(m[1])} is bound by ${zhi(m[2])}`; }
	m = s.match(r(`(${Z})合(${Z})绊?`));
	if(m){ return `${zhi(m[1])} binds ${zhi(m[2])}`; }
	m = s.match(r(`(${Z})冲(${Z})`));
	if(m){ return `${zhi(m[1])} clashes ${zhi(m[2])}`; }
	m = s.match(r(`(${Z})冲填`));
	if(m){ return `${zhi(m[1])} clashes and fills in`; }
	m = s.match(r(`(${Z})破局`));
	if(m){ return `${zhi(m[1])} breaks the formation`; }
	m = s.match(r(`(${Z})(${Z})冲破局`));
	if(m){ return `the ${zhi(m[1])}–${zhi(m[2])} clash breaks the formation`; }
	m = s.match(r(`(${G})伤(${G})`));
	if(m){ return `${gan(m[1])} harms ${gan(m[2])}`; }
	m = s.match(r(`(${G}{2})(?:官杀)?显`));
	if(m){ return `${[...m[1]].map(gan).join(' / ')} is visible`; }
	if(s === '官杀显' || s === '官杀明现'){ return 'the Officer or Killing is visible'; }
	if(s === '官星明现'){ return 'the Officer is visible'; }
	throw MISS;
}

const CLIMATE = { 寒: 'Cold', 凉: 'Cool', 温: 'Mild', 暖: 'Warm', 燥: 'Dry', 湿: 'Damp', 平: 'Even' };
// 各格顺用 / 逆用
const GE_RULE = {
	'正官格顺用：财生官、印护身；忌伤官见官、刑冲。': 'Direct Officer, used with the flow: Wealth generates the Officer and the Resource protects the self. Avoid Hurting Officer meeting the Officer, punishments and clashes.',
	'七杀格逆用：食神制杀、印化杀；忌财党生杀攻身。': 'Seven Killings, used against the flow: the Eating God restrains the Killing or the Resource transforms it. Avoid Wealth feeding the Killing against the self.',
	'财格顺用：食伤生财、官护财；忌比劫夺财。': 'Direct Wealth, used with the flow: Output generates Wealth and the Officer guards it. Avoid Peers robbing the Wealth.',
	'偏财格顺用：食伤生财、官护财；忌比劫夺财。': 'Indirect Wealth, used with the flow: Output generates Wealth and the Officer guards it. Avoid Peers robbing the Wealth.',
	'正印格顺用：官杀生印；忌财坏印。': 'Direct Resource, used with the flow: the Officer or Killing generates the Resource. Avoid Wealth damaging the Resource.',
	'偏印格逆用：财制枭；忌枭夺食。': 'Indirect Resource, used against the flow: Wealth restrains it. Avoid it seizing the Eating God.',
	'食神格顺用：财泄食、身旺有气；忌枭印夺食。': 'Eating God, used with the flow: Wealth vents it and the Day Master has strength. Avoid the Indirect Resource seizing the Eating God.',
	'伤官格逆用：伤官配印、伤官生财；忌伤官见官。': 'Hurting Officer, used against the flow: pair it with the Resource or let it generate Wealth. Avoid it meeting the Officer.',
	'禄劫不立格：另取官杀/食伤/财为用；忌比劫再成群。': 'Lu and Rob Wealth set no structure of their own: use Officer/Killing, Output or Wealth instead. Avoid more Peers crowding in.',
	'阳刃格逆用：官杀制刃、食伤泄秀；忌群刃无制。': 'Yang Blade, used against the flow: Officer or Killing restrains the Blade and Output vents it. Avoid several Blades left unchecked.',
};

const LINES = [
	// ── 格局成败 ──
	[r(`月令${Z}逢[冲刑]`), (m)=>cap(why(m[0]))],
	[/^(.+)，忌神坏格无救。?$/, (m)=>`${cap(and(tally(m[1].split('、').map(why))))}; the structure is broken with no rescue.`],
	[/^(.+)；幸 (.+)，破而有救。?$/, (m)=>`${cap(and(tally(m[1].split('、').map(why))))}; but ${and(tally(m[2].split('、').map(rescue)))}, so the broken structure is rescued.`],
	[r(`相神(${E})透干\\((${G})\\)得力，格局有成。?`), (m)=>`The Assisting God ${el(m[1])} is revealed as ${gan(m[2])} and has strength; the structure holds.`],
	[r(`相神(${E})本气藏支得力，格局有成。?`), (m)=>`The Assisting God ${el(m[1])} is the main Qi of a branch and has strength; the structure holds.`],
	[r(`${G}被${G}合去|${G}\\(${E}\\)克制${G}`), (m)=>cap(rescue(m[0]))],
	[r(`月令(${T})·(月令.+|本气.+|[中余]气透干|杂气.+)`), (m, tr)=>{ const v = tr(m[2]); if(!v){ throw MISS; } return `Month Branch ${god(m[1])} · ${v}`; }],
	[r(`([正偏七食伤建阳月禄][官印财杀神禄刃劫]格|[比劫]格)·相神 (${E}(?:·${E})*)。(.+)`), (m)=>{ if(!HAS.call(GE_RULE, m[3])){ throw MISS; } return `Assisting God: ${m[2].split('·').map(el).join(' · ')}. ${GE_RULE[m[3]]}`; }],
	[/^([寒凉温暖燥湿平])；(调候派·.+)$/, (m, tr)=>{ const v = tr(m[2]) ; if(!v || !HAS.call(CLIMATE, m[1])){ throw MISS; } return `${CLIMATE[m[1]]} climate. ${v}`; }],
	// ── 变格 ──
	[r(`(${E})(${E})相([生成])两象`), (m)=>`${el(m[1])}–${el(m[2])} ${m[3] === '生' ? 'Generating' : 'Controlling'} Pair`],
	[r(`同党(${N})%·日主成势`), (m)=>`Same Side ${m[1]}% · Day Master dominates`],
	[r(`同党(${N})%·日主无本气根`), (m)=>`Same Side ${m[1]}% · Day Master has no main-Qi root`],
	[r(`同党(${N})%·食(${N})%财(${N})%官杀(${N})%三势均停`), (m)=>`Same Side ${m[1]}% · Output ${m[2]}%, Wealth ${m[3]}%, Officer/Killing ${m[4]}%: three even forces`],
	[r(`(${E})(${N})%·(${E})(${N})%·(余行近无|两行相战)`), (m)=>`${el(m[1])} ${m[2]}% · ${el(m[3])} ${m[4]}% · ${m[5] === '余行近无' ? 'other Elements nearly absent' : 'the two Elements in conflict'}`],
	[r(`日干合([月时])干·化神(当令|未必得令)`), (m)=>`Day Stem combines with the ${pillar(m[1])} Stem · transformed Element ${m[2] === '当令' ? 'in season' : 'may not be in season'}`],
	[r(`(${G})(${G})合化(${E})`), (m)=>`${gan(m[1])}–${gan(m[2])} Combination into ${el(m[3])}`],
	[/^若成立：用(.+)、忌(.+)$/, (m)=>`If it holds: use ${use(m[1])}; avoid ${use(m[2])}`],
	// ── 通关 / 病药 ──
	[r(`(${E})(${E})交战\\((${N})%/(${N})%\\)，取(${E})通关（${E}生${E}生${E}）；忌(${E})夺通关。?`), (m)=>`${el(m[1])} and ${el(m[2])} are in conflict (${m[3]}% / ${m[4]}%); ${el(m[5])} mediates (${el(m[1])} generates ${el(m[5])}, which generates ${el(m[2])}). Avoid ${el(m[6])}, which breaks the mediation.`],
	[r(`局病在(${E})\\((${N})%·(助身太过|克泄耗太过)\\)，取(${E})制病为药。?`), (m)=>`The illness is ${el(m[1])} (${m[2]}%, ${m[3] === '助身太过' ? 'too much support for the Day Master' : 'too much control, venting and drain'}); the medicine is ${el(m[4])}, which restrains it.`],
	// ── 杂格 ──
	[r(`日柱(${G}${Z})`), (m)=>`Day Pillar ${gz(m[1])}`],
	[r(`时柱(${G}${Z})`), (m)=>`Hour Pillar ${gz(m[1])}`],
	[r(`日坐天乙（(${G}${Z})）`), (m)=>`Day Pillar sits on Tian Yi (${gz(m[1])})`],
	[r(`日(${G}${Z})·(\\d)(${Z})(暗冲|遥合)(${Z})中官([星贵])`), (m)=>`${gz(m[1])} day · ${m[2]} ${zhi(m[3])} ${m[4] === '暗冲' ? 'secretly clash' : 'remotely combine with'} the Officer in ${zhi(m[5])}`],
	[r(`日(${G}${Z})·地支(${Z})(${Z})(${Z})全`), (m)=>`${gz(m[1])} day · ${zhi(m[2])}, ${zhi(m[3])} and ${zhi(m[4])} all present`],
	[r(`日(${G}${Z})·(\\d)(${Z})(?:(\\d)(${Z}))?`), (m)=>`${gz(m[1])} day · ${m[2]} ${zhi(m[3])}${m[4] ? `, ${m[4]} ${zhi(m[5])}` : ''}`],
	[r(`(${G})日(${G}${Z})时·时禄暗合官星`), (m)=>`${gan(m[1])} day, ${gz(m[2])} hour · the hour's Lu secretly combines with the Officer`],
	[r(`(${G})日·(\\d)(${Z})聚([乾艮])宫`), (m)=>`${gan(m[1])} day · ${m[2]} ${zhi(m[3])} gather in the ${m[4] === '乾' ? 'Qian' : 'Gen'} palace`],
	[r(`日支(${Z})时支(${Z})虚拱(禄位|天乙)(${Z})`), (m)=>`Day Branch ${zhi(m[1])} and Hour Branch ${zhi(m[2])} enclose the empty ${m[3] === '禄位' ? 'Lu' : 'Tian Yi'} position ${zhi(m[4])}`],
	[r(`(${Z})月库藏(${G}\\(${T}\\)(?:·${G}\\(${T}\\))*)`), (m)=>`${zhi(m[1])} month stores ${m[2].split('·').map((x)=>`${gan(x[0])} (${god(x.slice(2, -1))})`).join(' · ')}`],
	[/^｜?破[：:](.+)$/, (m)=>`${m[0].charAt(0) === '｜' ? ' | ' : ''}Broken: ${m[1].split('、').map(broken).join('; ')}`],
	[/^破局：(.+)$/, (m)=>`Broken by: ${m[1].split('、').map(broken).join('; ')}`],
	[/^(.+)｜破[：:](.+)$/, (m, tr)=>{ const a = tr(m[1]); if(!a){ throw MISS; } return `${a} | Broken: ${m[2].split('、').map(broken).join('; ')}`; }],
	// ── 盲派 ──
	[r(`([年月日时][干支])(${T})\\((${E})\\)(克取|生)([年月日时][干支])(${T})\\((${E})\\) — (?:取用|生用)做功`), (m)=>(m[4] === '生'
		? `${slot(m[1])} ${god(m[2])} (${el(m[3])}) generates ${slot(m[5])} ${god(m[6])} (${el(m[7])}): work by generating`
		: `${slot(m[1])} ${god(m[2])} (${el(m[3])}) controls ${slot(m[5])} ${god(m[6])} (${el(m[7])}): work by taking`)],
	[r(`([年月日时][干支])·(${T})`), (m)=>`${slot(m[1])} · ${god(m[2])}`],
	[r(`([年月日时])·([主宾])`), (m)=>`${pillar(m[1])} · ${m[2] === '主' ? 'Host' : 'Guest'}`],
	[r(`(${T})\\(([体用])\\)`), (m)=>tiyong(m[0])],
	[r(`废神：(${T}\\([体用]\\)(?:、${T}\\([体用]\\))*)`), (m)=>`Idle Gods: ${m[1].split('、').map(tiyong).join(', ')}`],
	// ── 五行三维 ──
	[/^得令：月令(.)（([+-]?\d+(?:\.\d+)?)）$/, (m)=>`Season: Day Master is ${state(m[1])} in the month (${m[2]})`],
	[/^得地：(.+)（(\+\d+(?:\.\d+)?)）$/, (m)=>`Roots: ${m[1].split('、').map((x)=>{ const p = x.match(r(`([年月日时]支)(${Z})\\((.+)\\)`)); if(!p){ throw MISS; } return `${slot(p[1])} ${zhi(p[2])} (${root(p[3])})`; }).join(', ')} (${m[2]})`],
	[/^得地：四支无根（虚浮）$/, ()=>'Roots: none in the four branches (floating)'],
	[/^得势：印比不透干$/, ()=>'Support: no Resource or Peer stem revealed'],
	[/^得势：(.+)（(\+\d+(?:\.\d+)?)）$/, (m)=>`Support: ${m[1].split('、').map((x)=>{ const p = x.match(r(`([年月日时]干)(${G})\\((${T})\\)`)); if(!p){ throw MISS; } return `${slot(p[1])} ${gan(p[2])} (${god(p[3])})`; }).join(', ')} (${m[2]})`],
	[/^([得失]令\(.\)·)?(得地\(\d根\)|不得地)·(得势\(\d透\)|不得势)$/, (m, tr)=>m[0].split('·').map((x)=>{ const v = tr(x); if(!v){ throw MISS; } return v; }).join(' · ')],
	[/^([得失])令\((.)\)$/, (m)=>`${m[1] === '得' ? 'In Season' : 'Out of Season'} (${state(m[2])})`],
	[/^得地\((\d)根\)$/, (m)=>`Rooted (${m[1]} ${m[1] === '1' ? 'root' : 'roots'})`],
	[/^得势\((\d)透\)$/, (m)=>`Supported (${m[1]} revealed)`],
];
function tiyong(s){ return `${god(s.slice(0, -3))} (${s.slice(-2, -1) === '体' ? 'Body' : 'Function'})`; }
// 变格的用 / 忌
const USE = {
	'顺势（印·比·食伤泄秀）': 'what follows the trend (Resource, Peers, Output)', '官杀（逆势引战）': 'Officer and Killing (they fight the trend)', '印·比劫（破从）': 'Resource and Peers (they break the following)',
	'两行流通为用（顺其气势）': 'the free flow of the two Elements', '第三行破象（尤忌克泄交加）': 'a third Element breaking the image (worst when it both controls and vents)', 无通关而两行交战: 'the two Elements fighting without a mediator',
};
function use(s){
	if(HAS.call(USE, s)){ return USE[s]; }
	let m = s.match(r(`顺三势·以(${E})\\(财\\)通关（食伤生财、财生官杀）`));
	if(m){ return `the three forces, with ${el(m[1])} (Wealth) as mediator: Output generates Wealth, Wealth generates the Officer`; }
	m = s.match(r(`顺(${E})之势`));
	if(m){ return `what follows ${el(m[1])}`; }
	m = s.match(r(`取(${E})通关（(${E})生${E}生(${E})）`));
	if(m){ return `${el(m[1])} as mediator (${el(m[2])} generates ${el(m[1])}, which generates ${el(m[3])})`; }
	m = s.match(r(`(生扶|克泄)(${E})`));
	if(m){ return m[1] === '生扶' ? `what supports ${el(m[2])}` : `what controls or vents ${el(m[2])}`; }
	throw MISS;
}

// 粗筛:没有这些字样的话不必逐条试
export const BAZI_LINE = /格·相神|；调候派·|逢[冲刑]|坏格|有救|合去|克制|相神|月令[比劫食伤才财杀官枭印日得旺相休囚死]|两象|同党\d|%·|合化|若成立|交战|局病|^[日时]柱|日坐|^[甲乙丙丁戊己庚辛壬癸]日|^日[甲乙丙丁戊己庚辛壬癸支干]|月库藏|破[：局]|做功|[干支]·|·[主宾]$|[(][体用][)]|日干合|得[令地势]|失令/;
export function baziLineEn(core, translate){
	for(let i = 0; i < LINES.length; i += 1){
		const m = core.match(LINES[i][0]);
		if(m){
			try{ return LINES[i][1](m, translate); }catch(e){ if(e !== MISS){ throw e; } }
		}
	}
	return undefined;
}
