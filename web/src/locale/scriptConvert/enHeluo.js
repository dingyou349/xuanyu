// 河洛理数盘面与右栏里「拼出来」的短句 → 英文(简体归一后的写法;繁体原文由 toEn 归一后再进来)。认不出就返回 undefined,交回对照表。
import { HEX_PY, STEM_PY, BRANCH_PY, ELEM5_EN, cnNum } from './catalog/common';

const HAS = Object.prototype.hasOwnProperty;
const G8 = '[乾坤震巽坎离艮兑]';
const STATE = { 旺: 'prosperous', 相: 'strong', 休: 'resting', 囚: 'confined', 死: 'dead' };
const KIN = { 父: 'Parents', 兄: 'Siblings', 子: 'Offspring', 官: 'Officer', 财: 'Wealth' };
const NUM_STATE = { 过: 'excessive', 不足: 'insufficient', 得中: 'balanced' };
const ROLE = { 天元: 'Tian Yuan', 地元: 'Di Yuan', 化工: 'Hua Gong' };
const SRC = { 含: 'Contains', 藏: 'Hides', 覆: 'Inverts to' };
const SEASON = { 春: 'Spring', 夏: 'Summer', 秋: 'Autumn', 冬: 'Winter' };
const ERA = { 上元: 'Upper Era', 中元: 'Middle Era', 下元: 'Lower Era' };
const FIT = { 合: 'fits', 偏低: 'low', 偏高: 'high' };
const PLACE = { 当位: 'Correct position', 不当位: 'Not in its proper place', 有应: 'has response', 无应: 'no response', 顺气: 'with the season', 逆气: 'against the season' };
// 断语与十吉(本页与占星同字不同义的放这里:「得时」在占星是昼夜得时)
const PLAIN = {
	卦: 'Hexagram', 天数: 'Heaven Number', 紀年: 'Year Reckoning', 得时: 'Timely', 得势: 'Supported', 得体: 'Proper Form', 得位: 'Correct Position', 合理: 'In Accord', 有援: 'Has Aid', 卦名吉: 'Auspicious Hexagram Name', 爻位吉: 'Auspicious Line Position', 辞吉: 'Auspicious Text', 数顺时: 'Numbers Follow Season', 众宗: 'Zhong Zong',
	中凶: 'Moderately Inauspicious', 中吉: 'Moderately Auspicious', 小凶: 'Slightly Inauspicious', 大凶: 'Very Inauspicious', 父: 'Parents', 兄: 'Siblings', 财: 'Wealth', 官: 'Officer', 世: 'Self Line', 应: 'Other Line',
	'✓ 纳甲相逢': '✓ Na Jia match', '✓ 卦月相逢': '✓ Hexagram month match', '葉（藏元气/化工）': 'In harmony (hides Yuan Qi / Hua Gong)', 葉: 'In harmony', 纪年: 'Year Reckoning', 黄历纪年: 'Year Reckoning',
	'先后天正对体（凶·防灾咎）': 'Earlier and Later Heaven form an Opposite Pair (inauspicious · guard against trouble)', '先后天反对体（凶·防灾咎）': 'Earlier and Later Heaven form a Reversed Pair (inauspicious · guard against trouble)',
};
const hexFull = (tr, s)=>{ const v = tr(s); return typeof v === 'string' && !/[㐀-鿿]/.test(v) ? v : undefined; };
const lineName = (s)=>{ const m = s.match(/^(?:(初|上)([九六])|([九六])([二三四五]))$/); return m ? `${(m[2] || m[3]) === '九' ? 9 : 6} at Line ${{ 初: 1, 二: 2, 三: 3, 四: 4, 五: 5, 上: 6 }[m[1] || m[4]]}` : undefined; };
const elemState = (s)=>{ const m = s.match(/^([木火土金水])([旺相休囚死])$/); return m ? `${ELEM5_EN[m[1]]} ${STATE[m[2]]}` : undefined; };
const pair = (a, b)=>{ const x = elemState(a); const y = elemState(b); return x && y ? `Inner ${x} / Outer ${y}` : undefined; };
const guaList = (s)=>(new RegExp(`^${G8}(?:/${G8})*$`).test(s) ? s.split('/').map((x)=>HEX_PY[x]).join('/') : undefined);

export function heluoEn(text, tr){
	const s = `${text || ''}`.trim();
	if(!s){ return undefined; }
	if(HAS.call(PLAIN, s)){ return PLAIN[s]; }
	const line = lineName(s);
	if(line){ return line; }
	let m = s.match(/^(父|兄|子|官|财)([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])(?:\s*([世应]))?$/);
	if(m){ return `${KIN[m[1]]} ${STEM_PY[m[2]]}-${BRANCH_PY[m[3]]}${m[4] ? ` ${PLAIN[m[4]]}` : ''}`; }
	m = s.match(/^(.+?)\s*·\s*元堂$/);
	if(m && lineName(m[1])){ return `${lineName(m[1])} · Yuan Tang`; }
	m = s.match(/^元堂\s*·\s*(.+)$/);
	if(m && lineName(m[1])){ return `Yuan Tang · ${lineName(m[1])}`; }
	// 「泽地萃（九四）」「九四·中平（三四）」
	m = s.match(/^(\S{2,4})（(.+)）$/);
	if(m && lineName(m[2])){ const h = hexFull(tr, m[1]); return h ? `${h} · ${lineName(m[2])}` : undefined; }
	m = s.match(/^([初上九六][九六二三四五])·(上吉|次吉|中平|下)（(五最尊|二得中|三四|初上位卑)）$/);
	if(m){ return `${lineName(m[1])} · ${{ 上吉: 'most auspicious (Line 5, the most honored)', 次吉: 'next most auspicious (Line 2, central)', 中平: 'middling (Lines 3 and 4)', 下: 'low (Lines 1 and 6)' }[m[2]]}`; }
	// 元气化工
	m = s.match(new RegExp(`^天元 (${G8})・地元 (${G8})・化工 (.+)$`));
	if(m){ const g = m[3] === '—' ? '—' : guaList(m[3]); return g ? `Tian Yuan ${HEX_PY[m[1]]} · Di Yuan ${HEX_PY[m[2]]} · Hua Gong ${g}` : undefined; }
	m = s.match(new RegExp(`^([含藏覆])(${G8})(为|反)(天元|地元|化工)$`));
	if(m){ return `${SRC[m[1]]} ${HEX_PY[m[2]]}: ${m[3] === '反' ? 'reverse ' : ''}${ROLE[m[4]]}`; }
	m = s.match(new RegExp(`^(${G8}(?:/${G8})*)（(命卦藏·应|命卦无|藏(${G8}+))）$`));
	if(m){ return `${guaList(m[1])} (${m[3] ? `hides ${[...m[3]].map((x)=>HEX_PY[x]).join(', ')}` : (m[2] === '命卦无' ? 'absent from the life hexagram' : 'hidden in the life hexagram · responding')})`; }
	m = s.match(new RegExp(`^(${G8})变([上中下])$`));
	if(m){ return `${HEX_PY[m[1]]}, ${{ 上: 'upper', 中: 'middle', 下: 'lower' }[m[2]]} line changes`; }
	// 数
	m = s.match(/^居([阳阴])爻，在([上下])卦，天数(足|不足)，值([阳阴])令$/);
	if(m){ return `On a ${m[1] === '阳' ? 'Yang' : 'Yin'} line, in the ${m[2] === '上' ? 'upper' : 'lower'} trigram; Heaven number ${m[3] === '足' ? 'sufficient' : 'insufficient'}; in the ${m[4] === '阳' ? 'Yang' : 'Yin'} half of the year`; }
	m = s.match(/^天(\d+)·(过|不足|得中)／地(\d+)·(过|不足|得中)$/);
	if(m){ return `Heaven ${m[1]} · ${NUM_STATE[m[2]]} / Earth ${m[3]} · ${NUM_STATE[m[4]]}`; }
	m = s.match(/^([天地])数领命·([顺反])数(?:／([春夏秋冬])宜·天(合|偏低|偏高)地(合|偏低|偏高))?$/);
	if(m){ return `${m[1] === '天' ? 'Heaven' : 'Earth'} number leads the life · numbers ${m[2] === '顺' ? 'in order' : 'reversed'}${m[3] ? ` / ${SEASON[m[3]]}: Heaven ${FIT[m[4]]}, Earth ${FIT[m[5]]}` : ''}`; }
	m = s.match(/^(当位|不当位)·(有应|无应)·(顺气|逆气)$/);
	if(m){ return `${PLACE[m[1]]} · ${PLACE[m[2]]} · ${PLACE[m[3]]}`; }
	m = s.match(/^(\d+\/10)\s+(.+)$/);
	if(m){ const l = m[2].split('、').map((x)=>(HAS.call(PLAIN, x) ? PLAIN[x] : undefined)); return l.some((x)=>!x) ? undefined : `${m[1]}  ${l.join(', ')}`; }
	// 「十吉·缺」一行:只列名目
	if(s.indexOf('、') > 0){ const l = s.split('、').map((x)=>(HAS.call(PLAIN, x) ? PLAIN[x] : undefined)); if(l.every(Boolean)){ return l.join(', '); } }
	// 节气行尾的土用标记
	m = s.match(/^(.+) · 土用$/);
	if(m){ const t = heluoEn(m[1], tr) || hexFull(tr, m[1]); return t ? `${t} · Earth Season` : undefined; }
	// 气运 / 值月 / 纪年
	m = s.match(/^([一-鿿]{2})([初二三])候·\1后$/);
	if(m){ const t = hexFull(tr, m[1]); return t ? `${t}, ${{ 初: '1st', 二: '2nd', 三: '3rd' }[m[2]]} Pentad` : undefined; }
	m = s.match(/^(正|[一二三四五六七八九十]{1,2})月建([子丑寅卯辰巳午未申酉戌亥])·(.+)$/);
	if(m){ const h = hexFull(tr, m[3]); const n = m[1] === '正' ? 1 : cnNum(m[1]); return h && n ? `Month ${n} (${BRANCH_PY[m[2]]}) · ${h}` : undefined; }
	m = s.match(/^黄帝 (\d+) 年 · ([上中下]元)(\d)运 · ([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])$/);
	if(m){ return `Yellow Emperor Year ${m[1]} · ${ERA[m[2]]}, Period ${m[3]} · ${STEM_PY[m[4]]}-${BRANCH_PY[m[5]]}`; }
	// 卦气旺衰
	m = s.match(/^卦气 · 内(\S{2})／外(\S{2})$/);
	if(m){ const p = pair(m[1], m[2]); return p ? `Hexagram Qi · ${p}` : undefined; }
	m = s.match(/^([旺相休囚死])\/([旺相休囚死])$/);   // 流月表的旺衰格:内卦 / 外卦
	if(m){ return `${STATE[m[1]]}/${STATE[m[2]]}`; }
	m = s.match(/^内 ?(\S{2})／外 ?(\S{2})$/);
	if(m){ return pair(m[1], m[2]); }
	m = s.match(/^先天 内(\S{2})\/外(\S{2})\s+后天 内(\S{2})\/外(\S{2})$/);
	if(m){ const a = pair(m[1], m[2]); const b = pair(m[3], m[4]); return a && b ? `Early Heaven: ${a}; Later Heaven: ${b}` : undefined; }
	return undefined;
}
