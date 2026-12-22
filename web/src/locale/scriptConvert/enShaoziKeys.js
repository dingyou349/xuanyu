// 邵子神数「64 钥匙」的名称、说明与事项(后端按表送来,简繁都有)→ 英文。
// 词条是「卦名 + 卦变 + 象数」拼成的,说明按「某卦某某,主甲、乙、丙等象。」一个句式写;按词拆开译,有一个词认不出就整条不译(返回 undefined)。
// 卦名一律拼音;意思不明的旧语(父寿母、强又夫一类)用拼音,不猜。
import { HEX_PY as GUA } from './catalog/common';
import { enT2s } from './enT2s';

const HAS = Object.prototype.hasOwnProperty;
const NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
const BRANCH = { 子: 'Zi', 丑: 'Chou', 寅: 'Yin', 卯: 'Mao', 辰: 'Chen', 巳: 'Si', 午: 'Wu', 未: 'Wei', 申: 'Shen', 酉: 'You', 戌: 'Xu', 亥: 'Hai' };
// 人事与其他固定词(整项相等才用)
const ITEM = {
	克妻: 'Harms Wife', 克夫: 'Harms Husband', 克母: 'Harms Mother', 填房: 'Second Wife', 过房: 'Adoption', 贵子: 'Noble Son', 再醮: 'Remarriage of a Widow', 多子: 'Many Children', 无子: 'No Children', 有妻: 'Has a Wife',
	庶室: 'Concubine', 外室: 'Mistress', 文职: 'Civil Office', 武职: 'Military Office', 富贵: 'Wealth and Rank', 贫贱: 'Poverty and Low Rank', 孤: 'Solitary', 孤独: 'Solitude', 石皮: 'Shi Pi', 外室生子: 'Child by a Mistress', 随娘改嫁: 'Follows the Remarried Mother', 强夫: 'Strong Husband', 强又夫: 'Qiang You Fu',
	父母兄弟: 'Parents and Siblings', 妻子: 'Wife and Children', 父丧母: 'Fu Sang Mu', 父寿母: 'Fu Shou Mu', 交初坤得: 'Jiao Chu Kun De', 交中坤得: 'Jiao Zhong Kun De', 交上坤得: 'Jiao Shang Kun De',
	元神: 'Yuan Shen', 日月数: 'Sun and Moon Number', 元旦: 'Yuan Dan', 元吉: 'Supreme Good Fortune', 命元: 'Ming Yuan', 多寡: 'Many or Few', 身卦: 'Body Hexagram', 杂将: 'Za Jiang', 泰否转变: 'Tai–Pi Reversal', 否生时: 'Pi Sheng Shi', 否岁: 'Pi Year', 泰岁: 'Tai Year', 年泰: 'Year Tai', 月泰: 'Month Tai', 多坤: 'Many Kun', 两坤: 'Two Kun', 卦象: 'Hexagram Image',
	吉: 'Auspicious', 平常: 'Neutral', 中平: 'Middling', 大吉: 'Very Auspicious', 小吉: 'Slightly Auspicious',
};
const SENTENCE = {
	'乾为天、为父。主贵子、武职、文职、富贵、贫贱之分。': 'Qian is heaven and the father. Signifies a noble son, military office, civil office, and the divide between wealth and poverty.',
	'兑为泽、为喜悦。主填房、克妻、贵子、过房。': 'Dui is the marsh and joy. Signifies a second wife, harm to the wife, a noble son, and adoption.',
	'兑艮相对，主孤独、石皮、过房等象。较多见于婚姻有缺憾或独自奋斗者。': 'Dui and Gen face each other: signifies solitude, Shi Pi, adoption and similar images. Seen more often in those whose marriage falls short or who strive alone.',
	'坎为水、为险。主坤相乾相、泰家人、否生时、克妻。': 'Kan is water and danger. Signifies Kun Xiang, Qian Xiang, Tai–Jia Ren, Pi Sheng Shi, and harm to the wife.',
	'坤为地、为母。主填房、克夫、再醮、多子、贵子。': 'Kun is earth and the mother. Signifies a second wife, harm to the husband, remarriage of a widow, many children, and a noble son.',
	'巽为风、为长女。主否岁泰岁、解、革、比、随等变化。': 'Xun is wind and the eldest daughter. Signifies the changes of Pi Year, Tai Year, Xie, Ge, Bi, Sui and the like.',
	'此数主乾坎变化，带有转化、变动之意。常见于命盘中有明显起伏或转折者。': 'This number governs change between Qian and Kan and implies transformation and movement. Common in charts with marked ups and downs or turning points.',
	'艮为山、为止。主乾相坤相、家人、泰否之间。': 'Gen is the mountain and stillness. Signifies Qian Xiang, Kun Xiang, Jia Ren, and a state between Tai and Pi.',
	'离卦乾坤需象，主泰否、克夫、贵子之间的拉扯与转化。': 'Li Trigram, Qian–Kun–Xu Image: signifies the pull and shift between Tai and Pi, harm to the husband, and a noble son.',
	'离为火、为文明，乾坤为天地。主明暗交替、依附与分离、婚姻有波折但子女较佳。': 'Li is fire and brilliance; Qian and Kun are heaven and earth. Signifies alternating light and dark, attachment and separation, and a troubled marriage but better fortune in children.',
	'震为动、为长男。主外室生子、多坤、随娘改嫁等象。': 'Zhen is movement and the eldest son. Signifies a child by a mistress, Many Kun, following the remarried mother and similar images.',
	'阻滞、闭塞': 'Blocked and closed', '顺遂、亨通': 'Smooth and thriving', '无此项目资料': 'No data for this item', '查无此类别资料': 'No data in this category',
};
// 名称里的连接词
const WORD = { 变: ' changing to ', 得: ' obtaining ', 初: 'Initial ', 未: 'Not Yet ', 刻: ' Ke', 变数: ' Change Number', 卦: ' Trigram', 相: ' Xiang', 二象: ', Two Images', 象数: ', Image Number', 象: ' Image', 取数: ', Number Taken', 数: ' Number', 爻: ' Line', 之: '' };
const GUA_KEYS = Object.keys(GUA).sort((a, b)=>b.length - a.length);
const WORD_KEYS = Object.keys(WORD).sort((a, b)=>b.length - a.length);
const MID = ['日月数', '元神', '元旦', '元吉', '命元', '多寡', '身卦', '杂将', '年泰', '月泰'];

// 一段连写的卦变(损变家人二象 / 乾需坤恒数 / 坤十一)
function name(s){
	if(HAS.call(ITEM, s)){ return ITEM[s]; }
	let out = ''; let i = 0; let prev = '';
	while(i < s.length){
		const rest = s.slice(i);
		const mid = MID.find((k)=>rest.startsWith(k));
		if(mid){ out += `${out ? (prev === 'word' && / $/.test(out) ? '' : ', ') : ''}${ITEM[mid]}`; i += mid.length; prev = 'item'; continue; }
		const g = GUA_KEYS.find((k)=>rest.startsWith(k));
		if(g){
			out += `${prev === 'gua' ? '–' : (out && !/ $/.test(out) ? ', ' : '')}${GUA[g]}`; i += g.length; prev = 'gua';
			const n = prev === 'gua' && s.slice(i).match(/^(十一|十二|十|[一二三四五六七八九])/);
			if(n && s.slice(i, i + 2) !== '二象'){ out += ` ${NUM[n[1]]}`; i += n[1].length; prev = 'num'; }
			continue;
		}
		const w = WORD_KEYS.find((k)=>rest.startsWith(k));
		if(!w){ return undefined; }
		out += (w === '初' || w === '未') && out && !/ $/.test(out) ? `, ${WORD[w]}` : WORD[w];
		i += w.length; prev = 'word';
	}
	const t = out.trim().replace(/^, /, '').replace(/ {2,}/g, ' ').replace(/changing to$/, 'changing');
	return t.charAt(0).toUpperCase() + t.slice(1);
}
const all = (l)=>(l.some((x)=>x === undefined) ? undefined : l);
// 整条都由连接词凑成的(「未」「变卦」「初刻」「卦」)不是钥匙名,是这一页的普通用字:交回对照表
const hasKeyWord = (s)=>s.split(/[、：；。\s]+/).some((x)=>HAS.call(ITEM, x) || MID.some((k)=>x.includes(k)) || GUA_KEYS.some((k)=>x.includes(k)));
// 表里「寅睽」= 时支 + 卦
function branchGua(s){
	const l = s.split(' / ').map((x)=>(HAS.call(BRANCH, x[0]) && HAS.call(GUA, x.slice(1)) ? `${BRANCH[x[0]]}: ${GUA[x.slice(1)]}` : undefined));
	return all(l) ? l.join(' / ') : undefined;
}
function value(s){ return s === '是' ? 'yes' : (s === '否' ? 'no' : (branchGua(s) || name(s))); }

export function shaoziKeyEn(text){
	const s = enT2s(`${text || ''}`.trim());
	if(!s || s === '否' || s === '是'){ return undefined; }   // 单独一个「否」在这一页多半是「不是」,不当卦名
	if(HAS.call(SENTENCE, s)){ return SENTENCE[s]; }
	if(!hasKeyWord(s)){ return undefined; }
	// 「损家人：是；元吉：是」
	if(/^[^：；。]+：[^：；。]+(?:；\s*[^：；。]+：[^：；。]+)*$/.test(s)){
		const l = all(s.split(/；\s*/).map((x)=>{ const p = x.split('：'); const k = name(p[0]); const v = value(p[1]); return k === undefined || v === undefined ? undefined : `${k}: ${v}`; }));
		return l ? l.join('; ') : undefined;
	}
	// 「震卦损家人元吉，主损家人、元吉等象。」
	const m = s.match(/^([乾坤震巽坎离艮兑需])卦(.+?)，主(.+?)(?:(等(?:吉|阻滞之|动)?象|等变化)|(之象))?。$/);
	if(m){
		const title = name(m[2]); const last = m[5] ? m[3].replace(/、中平$/, '') : m[3];
		const list = all(last.split('、').map(name));
		if(title === undefined || !list){ return undefined; }
		const tail = { 等象: ' and similar images', 等吉象: ' and similar auspicious images', 等阻滞之象: ' and similar images of obstruction', 等动象: ' and similar images of movement', 等变化: ' and similar changes' }[m[4]] || (last !== m[3] ? '; a middling image' : '');
		return `${GUA[m[1]]} Trigram, ${title}: signifies ${list.join(', ')}${tail}.`.replace('Xu Trigram', 'Xu Hexagram');
	}
	if(s.indexOf('、') > 0){ const l = all(s.split('、').map(name)); return l ? l.join(', ') : undefined; }
	const t = s.match(/^([乾坤震巽坎离艮兑需]|兑·艮)(刻)? (.+)$/);
	if(t){
		const l = all(t[3].split(' ').map(name));
		return l ? `${t[1] === '兑·艮' ? 'Dui–Gen' : GUA[t[1]]}${t[2] ? ' Ke' : ''}: ${l.join('; ')}` : undefined;
	}
	if(s === '兑·艮数'){ return 'Dui–Gen Number'; }
	// 完整结构的卦象:余数入中时是「坤中宫」
	const c = s.match(/^([乾坤震巽坎离艮兑])中[宫宮]$/) || s.match(/^中[宫宮]([乾坤震巽坎离艮兑])$/);
	if(c){ return s.charAt(0) === '中' ? `Center Palace–${GUA[c[1]]}` : `${GUA[c[1]]}–Center Palace`; }
	return branchGua(s) || name(s);
}
