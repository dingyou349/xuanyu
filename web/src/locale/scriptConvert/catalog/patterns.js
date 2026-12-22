// 正则句式:引擎拼出来的行按结构译
// 从 enCatalog.js 按职责拆出(门面保留原导入路径与对外导出;读源码的检查读「子模块 + 门面」全集,见 scripts/source-sets.json)。
import { need, yearSpanEn, surnamePy, JIANCHU_EN, YAO11_EN, MEWA_EN, GEO_EL, GEO_BODY, DIR_EN, GEO_T3, lcGeo, GEO_HK, GEO_GRADE, cnNum, SPEED, DIR, DIGNITY_TAIL, pointName, LUNAR_M_RE, LUNAR_D_RE, cnYear, ordinal, lunarMonth, lunarDay, STEM_PY, BRANCH_PY, ZODIAC_EN, XIU_PY, TRAD_XIU, ok, ELEM4_EN, MODE3_EN, GRAHA_EN, ORD, GUA8_PY, ELEM5_EN, TAROT_UNIT, TAROT_PLANET, WEEK_EN, tarotGaze, tarotSum, LR_PAGES, lrFact, QM_PAGES, gz2, QM_GAN_XIANG, lcFirst, QM_SUBST, QM_KIN, FN_CLASS, FN_NATURE, wordList, BODY_EN, REGION_EN, HEX_PY, HEX_SIMP, STAGE12_EN, XCT_XUN, xctNum, XCT_FORM, XCT_LUCK, QM_VOID, GEO_TONE, SY_EN, YAO_NO, TRI_DIR, XIU_POS, xiuPos, topSplit, DIR_KV, SIGN, LQ6_EN, CN_DIGIT, WXQ_EN, gzList, PIP_EN, tySituation, tyDeploy, TY_GOD12, ty2s, JK_KIN, LQ_RE, lyStates, lyLines, LY_SKY, lrGen, HAS_OWN, LR_LABEL, LY_CHECK, SHAO_MARK, TAROT_SIGN_BRIEF, TAROT_PLANET_THEME, DIR_EN8, isoDate, LUNAR_MON, pad2, MONTH_DAYS, MON, SUIT, COURT, PAIR_HEAD_VERB, PAIR_TAIL_PARTICLE, orLead, both, GZ_PY, TAIYI_T2S, TAROT_RANK, POINT } from './common';
import { YI_PATTERNS } from './patternsYi';

function geoCardPatterns(){
	const G = ['geomancy'];
	const fig = (t, tr)=>need(tr, t);
	return [
		[/^外元素([火气风水地土])$/, (m)=>`Outer element: ${GEO_EL[m[1]]}`, G],
		[/^身体([一-鿿]+)$/, (m, tr)=>`Body: ${GEO_BODY[m[1]] || need(tr, m[1])}`, G],
		[/^稳定性(稳·慢·长|变·快·短)$/, (m)=>(m[1][0] === '稳' ? 'Stable: slow, lasting' : 'Mobile: fast, brief'), G],
		[/^稳定性(稳·慢·长|变·快·短)( · .+)$/, (m, tr)=>`${m[1][0] === '稳' ? 'Stable: slow, lasting' : 'Mobile: fast, brief'} · ${need(tr, m[2].slice(3))}`, G],
		[/^(奇数卦:主观意志、内在|偶数卦:客观事实、外在) · 源质(.+)$/, (m, tr)=>`${need(tr, m[1])} · Sephira: ${m[2].replace(/·/g, ', ')}`, G],
		[/^奇数卦:主观意志、内在$/, ()=>'Odd figure: subjective will, inner', G],
		[/^偶数卦:客观事实、外在$/, ()=>'Even figure: objective fact, outer', G],
		[/^源质(.+)$/, (m)=>`Sephira: ${m[1].replace(/·/g, ', ')}`, G],
		[/^古典(白羊|金牛|双子|巨蟹|狮子|处女|天秤|天蝎|射手|摩羯|水瓶|双鱼)　行星(.+?)　行星乙(.+)$/, (m, tr)=>`Sign: classical ${need(tr, m[1])}; planetary ${need(tr, m[2])}; planetary B ${need(tr, m[3])}`, G],
		[/^(自逆转　)?在场:([火气风水地土]+|无)$/, (m)=>`${m[1] ? 'Palindrome; ' : ''}Active elements: ${m[2] === '无' ? 'none' : [...m[2]].map((x)=>GEO_EL[x]).join(', ')}`, G],
		[/^图数(\d+)\((点数|行星序|字母值)\)(?:　方位(东南|东北|西南|西北|东|南|西|北))?$/, (m)=>`Figure number: ${m[1]} (${{ 点数: 'points', 行星序: 'planetary order', 字母值: 'letter value' }[m[2]]})${m[3] ? `; Direction: ${DIR_EN[m[3]]}` : ''}`, G],
		[/^对:.+$/, (m, tr)=>m[0].split('　').map((x)=>{ const q = x.match(/^(对|倒逆|倒|逆|减):(.+)$/); return `${{ 对: 'Opposite', 倒: 'Reverse', 逆: 'Inverse', 倒逆: 'Converse', 减: 'Reduction' }[q[1]]}: ${fig(q[2], tr)}`; }).join('; '), G],
		[/^阿:.+$/, (m)=>m[0].split('　').map((x)=>x.replace(/^阿:/, 'Arabic: ').replace(/^希:/, 'Greek: ').replace(/^伯:/, 'Hebrew: ').replace(/^约:/, 'Yoruba: ').replace(/^主形:/, 'Odu: ')).join('; ').replace(/; \(/g, ' ('), G],
		[/^传(弱吉|吉|凶|中)$/, (m)=>`Text: ${GEO_T3[m[1]]}`, G],
		[/^(?:(.+?);)?左证(.+?)\((.)\)·法官(.+?)\((.)\)·右证(.+?)\((.)\) → (.+)$/, (m, tr)=>`${m[1] ? `${need(tr, m[1])}. ` : ''}Left Witness ${fig(m[2], tr)} (${GEO_T3[m[3]]}), Judge ${fig(m[4], tr)} (${GEO_T3[m[5]]}), Right Witness ${fig(m[6], tr)} (${GEO_T3[m[7]]}) → ${need(tr, m[8])}`, G],
		[/^([吉凶中])([吉凶中])([吉凶中]) → (.+)$/, (m, tr)=>`${GEO_T3[m[1]]} / ${GEO_T3[m[2]]} / ${GEO_T3[m[3]]} → ${need(tr, m[4])}`, G],
		[/^井渫不食,为我心恻,可用汲,受福$/, ()=>'“The well is cleaned yet no one drinks; it grieves my heart. It could be drawn from, and blessing received.”', G],
		[/^传本表未载此组合,当具体分析$/, ()=>'this combination is not in the traditional table; judge case by case', G],
		[/^传本表只列吉凶两态,此局有「中」图,当具体分析$/, ()=>'the traditional table covers only favorable and unfavorable; a neutral figure is present, so judge case by case', G],
		[/^总 (\d+) 点·(奇→否\/动|偶→是\/稳)\(取样:(.+?)\)( ⚠ .+)?$/, (m, tr)=>`${m[1]} points in total, ${m[2][0] === '奇' ? 'odd → no / unstable' : 'even → yes / stable'} (sample: ${need(tr, m[3])})${m[4] ? ' ⚠ This sample is always even, so it cannot discriminate.' : ''}`, G],
		[/^(断于.+|贯通);总点(奇→否\/动|偶→是\/稳)$/, (m, tr)=>`${need(tr, m[1])}; total points ${m[2][0] === '奇' ? 'odd → no / unstable' : 'even → yes / stable'}`, G],
		[/^总点(奇→否\/动|偶→是\/稳)$/, (m)=>`total points ${m[1][0] === '奇' ? 'odd → no / unstable' : 'even → yes / stable'}`, G],
		[/^(速|迟)·以「(.+?)」计(?:·(角宫快|续宫中|果宫慢)?\(宫角由所问宫定\))?$/, (m, tr)=>`${m[1] === '速' ? 'Fast' : 'Slow'}; counted in ${({ 时: 'hours', 日: 'days', 天: 'days', 周: 'weeks', 月: 'months', 年: 'years' })[m[2]] || need(tr, m[2])}${m[3] ? `; ${{ 角宫快: 'angular house: faster', 续宫中: 'succedent house: medium', 果宫慢: 'cadent house: slower' }[m[3]]} (by the quesited house)` : ''}`, G],
		[/^(多|中|少)\(总 (\d+) 点·域 (\d+)–(\d+)\)$/, (m)=>`${{ 多: 'Many', 中: 'Medium', 少: 'Few' }[m[1]]} (${m[2]} points in total, range ${m[3]}–${m[4]})`, G],
		[/^贯通\((.+)\)$/, (m, tr)=>`Unbroken (${m[1].split('→').map((x)=>fig(x, tr)).join(' → ')})`, G],
		[/^断于(.+)$/, (m, tr)=>`Broken at ${lcGeo(need(tr, m[1]))}`, G],
		[/^所问 (.+?)\(([吉凶中—])\)落第 (\d+) 宫·(吉宫|平宫|凶宫)；问者 (.+?)\(([吉凶中—])\)落第 (\d+) 宫·(吉宫|平宫|凶宫)$/, (m, tr)=>`Quesited: ${fig(m[1], tr)} (${GEO_T3[m[2]]}) in house ${m[3]}, ${GEO_HK[m[4]]}; Querent: ${fig(m[5], tr)} (${GEO_T3[m[6]]}) in house ${m[7]}, ${GEO_HK[m[8]]}`, G],
		[/^所问落(吉宫|平宫|凶宫)$/, (m)=>`quesited falls in ${/^u/.test(GEO_HK[m[1]]) ? 'an' : 'a'} ${GEO_HK[m[1]]}`, G],
		[/^.+?现于[\d\/]+宫\(\d+次\)(?:；.+?现于[\d\/]+宫\(\d+次\))*$/, (m, tr)=>m[0].split('；').map((x)=>{ const q = x.match(/^(.+?)现于([\d/]+)宫\((\d+)次\)$/); return `${fig(q[1], tr)} in houses ${q[2].replace(/\//g, ', ')} (${q[3]} times)`; }).join('; '), G],
		[/^(.+?)\(第 ([\d\/]+) 宫\)(?:；(问者|所问)移就)?$/, (m, tr)=>`${m[1].split('、').map((x)=>fig(x, tr)).join(', ')} (house ${m[2]})${m[3] ? `; the ${m[3] === '问者' ? 'querent' : 'quesited'} moves` : ''}`, G],
		[/^(问者|所问)移就$/, (m)=>`The ${m[1] === '问者' ? 'querent' : 'quesited'} moves`, G],
		[/^(有|无)精准相位·事主([吉凶中])·对象([吉凶中]) → (.+)$/, (m, tr)=>`${m[1] === '有' ? 'Exact aspect' : 'No exact aspect'}; querent ${GEO_T3[m[2]]}, quesited ${GEO_T3[m[3]]} → ${need(tr, m[4])}`, G],
		[/^(?:右证|左证|判官|宣判).+?入[火风水土]位·.+$/, (m, tr)=>m[0].split('；').map((x)=>{ const q = x.match(/^(右证|左证|判官|宣判)(.+?)入([火风水土])位·(.+)$/); return `${{ 右证: 'Right Witness', 左证: 'Left Witness', 判官: 'Judge', 宣判: 'Sentence' }[q[1]]} ${fig(q[2], tr)} in ${GEO_EL[q[3]]}: ${GEO_GRADE[q[4]] || need(tr, q[4])}`; }).join('; '), G],
		[/^[火风水土]:(?:至盾位|断于|法官此行).+$/, (m, tr)=>m[0].split('；').map((x)=>{
			const q = x.match(/^([火风水土]):(?:至盾位(\d+)\((我方|对方)\(.+?\)\)|断于(.+)|(法官此行阴爻,不可由此寻))$/);
			return `${GEO_EL[q[1]]}: ${q[2] ? `reaches shield position ${q[2]} (${q[3] === '我方' ? 'own side' : 'other side'})` : (q[4] ? `broken at ${lcGeo(need(tr, q[4]))}` : 'no path (the Judge is passive on this line)')}`;
		}).join('; '), G],
		[/^[火风水土]\d爻·(?:充沛|匮乏).*$/, (m)=>m[0].split('；').map((x)=>{ const q = x.match(/^([火风水土])(\d)爻·(充沛|匮乏)(?:·(元素自给|元素借贷))?$/); return `${GEO_EL[q[1]]}: ${q[2]} active, ${q[3] === '充沛' ? 'abundant' : 'scarce'}${q[4] ? `, ${q[4] === '元素自给' ? 'self-supplied' : 'borrowed'}` : ''}`; }).join('; '), G],
		[/^福点第 (\d+) 宫\(总 (\d+) 点\)；灵点第 (\d+) 宫\(阳爻 (\d+)\)$/, (m)=>`Point of Fortune in house ${m[1]} (${m[2]} points); Point of Spirit in house ${m[3]} (${m[4]} active lines)`, G],
		[/^补卦 (.+?)\((\d+) 点\)·(.+)$/, (m, tr)=>`Reconciler ${fig(m[1], tr)} (${m[2]} points): ${need(tr, m[3])}`, G],
		[/^奇数卦:主观意志、内在 → 事偏于虚$/, ()=>'odd figure, subjective and inner → the matter leans to the insubstantial', G],
		[/^偶数卦:客观事实、外在 → 事偏于实$/, ()=>'even figure, objective and outer → the matter leans to the substantial', G],
		[/^(.+?)\(([吉凶中])相位\)$/, (m, tr)=>`${need(tr, m[1])} (${GEO_T3[m[2]]} aspect)`, G],
		[/^(.+?)；(?:同伴 (\d+) 对|无同伴)$/, (m, tr)=>`${need(tr, m[1])}; ${m[2] ? `${m[2]} companion pair${m[2] === '1' ? '' : 's'}` : 'no companions'}`, G],
		[/^问者 第 (\d+) 宫 · 所问 第 (\d+) 宫$/, (m)=>`Querent: house ${m[1]} · Quesited: house ${m[2]}`, G],
		[/^第 (\d+) 宫强凶图阻断$/, (m)=>`Blocked by a strongly unfavorable figure in house ${m[1]}`, G],
		[/^(.+?)现于第 (\d+) 宫\((.+)\)$/, (m, tr)=>`${fig(m[1], tr)} appears in house ${m[2]} (${need(tr, m[3])})`, G],
		[/^借相位\((.+?)\)成局$/, (m, tr)=>`Perfected by aspect (${need(tr, m[1])})`, G],
		[/^经中介成局\((.+?)\)$/, (m, tr)=>`Perfected through an intermediary (${need(tr, m[1])})`, G],
		[/^([火风水土气地])线(?:贯通(.*)|断于(.+)|:法官此行阴爻,不可由此寻源)?$/, (m, tr)=>`${GEO_EL[m[1]]} line${m[3] ? ` broken at ${lcGeo(need(tr, m[3]))}` : (m[0].includes('贯通') ? ` unbroken${m[2] ? ` ${need(tr, m[2])}` : ''}` : (m[0].includes('阴爻') ? ': no path (the Judge is passive on this line)' : ''))}`, G],
		[/^→ 盾位(\d+)·(.+)$/, (m, tr)=>`→ shield position ${m[1]} · ${need(tr, m[2])}`, G],
		[/^宫 ([\d\/]+)(?:\(([火风水土])三方\))?$/, (m)=>`Houses ${m[1]}${m[2] ? ` (${GEO_EL[m[2]]} triplicity)` : ''}`, G],
		[/^已选(.+?) —— 本式非十二宫盘,不呈现落星;切至十二宫盘\/方形宫盘\/北印度式\/中世纪盘可见。$/, (m, tr)=>`${need(tr, m[1])} is selected, but this view is not a twelve-house chart, so planets are not shown. Switch to the house wheel, square, North Indian or medieval chart to see them.`, G],
	];
}

// 典籍:字数(万字 → k / M)、影印册页、底本与注记里带书名的句子;书名照原文留在引号里
const wanChars = (n)=>{ const v = Number(n) * 10000; return v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M chars` : `${Math.round(v / 1000)}k chars`; };
const groupNum = (n)=>`${n}`.replace(/,/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const plural = (n, one, many)=>`${groupNum(n)} ${Number(n) === 1 ? one : many}`;
const LIBRARY = { 维基文库: 'Chinese Wikisource', 中国国家图书馆: 'National Library of China', 哈佛燕京图书馆: 'Harvard-Yenching Library', '台湾「国家图书馆」': 'National Central Library, Taiwan', 天一阁博物院: 'Tianyi Ge Museum', 超星数字图书馆: 'Chaoxing Digital Library',
	故宫珍本丛刊: 'Palace Museum Rare Books series', 'CADAL 大学数字图书馆国际合作计划': 'CADAL Digital Library', '汉籍 Repository': 'Kanseki Repository', '正統道藏': 'Zhengtong Daoist Canon', 涵芬樓影印本: 'Hanfenlou facsimile', '【四庫全書・文淵閣】': 'Siku Quanshu, Wenyuange copy', '【四部叢刊】': 'Sibu Congkan' };
const BOOK_PY = { 戎事類占: 'Rongshi Leizhan', 觀象玩占: 'Guanxiang Wanzhan', 字觸補: 'Zichu Bu', 易通變: 'Yi Tongbian', 太玄本旨: 'Taixuan Benzhi', 皇極經世書解: 'Huangji Jingshi Shu Jie' };
const bookPy = (s)=>(Object.prototype.hasOwnProperty.call(BOOK_PY, s) ? `“${BOOK_PY[s]}”` : `《${s}》`);
const DIANJI_PATTERNS = [
	[/^(\d+) 种 · ([\d.]+ ?万字|[\d,]+ ?字)(?: · 其中影印本 (\d+) 种)? · 单击看来历,双击开读$/, (m)=>`${plural(m[1], 'title', 'titles')} · ${/万/.test(m[2]) ? wanChars(m[2].replace(/ ?万字/, '')) : plural(m[2].replace(/[ ,字]/g, ''), 'char', 'chars')}${m[3] ? ` · ${plural(m[3], 'facsimile', 'facsimiles')}` : ''} · click for details, double-click to read`, ['dianji']],
	// 书封的悬停说明与读屏名:书名、朝代、作者照书上的写法,篇幅与完整程度是界面文字
	[/^(.+) · ([\d.]+ ?万字|[\d,]+ ?字|影印 \d+ 页)$/, (m, tr)=>`${m[1].replace(/ · 佚名$/, ' · Anonymous')} · ${need(tr, m[2])}`, ['dianji']],
	[/^(.+),(.+),(全本|按来源完整|类书辑录|残本|片段|影印本),([\d.]+ ?万字|[\d,]+ ?字|影印 \d+ 页)$/, (m, tr)=>`${m[1]}, ${m[2] === '佚名' ? 'Anonymous' : m[2]}, ${need(tr, m[3])}, ${need(tr, m[4])}`, ['dianji']],
	[/^· 其中影印本 (\d+) 种$/, (m)=>`· ${m[1]} facsimile${Number(m[1]) === 1 ? '' : 's'}`, ['dianji']],
	[/^([\d.]+) ?万字$/, (m)=>wanChars(m[1]), ['dianji']],
	[/^([\d,]+) ?字$/, (m)=>plural(m[1], 'char', 'chars'), ['dianji']],
	[/^影印 (\d+) 页$/, (m)=>`${groupNum(m[1])} pp.`, ['dianji']],
	[/^影印 (\d+) 册 · (\d+) 页$/, (m)=>`${plural(m[1], 'vol.', 'vols')} · ${groupNum(m[2])} pp.`, ['dianji']],
	[/^([\d.]+ ?万字|[\d,]+ ?字) · (\d+) 卷$/, (m, tr)=>`${need(tr, m[1])} · ${plural(m[2], 'vol.', 'vols')}`, ['dianji']],
	[/^([\d.]+ ?万字|[\d,]+ ?字) · (\d+) 卷 · (\d+) 篇$/, (m, tr)=>`${need(tr, m[1])} · ${plural(m[2], 'vol.', 'vols')} · ${plural(m[3], 'chapter', 'chapters')}`, ['dianji']],
	[/^(· )?(\d+) (卷|篇|处|段|册|种)$/, (m)=>`${m[1] || ''}${plural(m[2], ...{ 卷: ['vol.', 'vols'], 篇: ['chapter', 'chapters'], 处: ['place', 'places'], 段: ['paragraph', 'paragraphs'], 册: ['vol.', 'vols'], 种: ['title', 'titles'] }[m[3]])}`, ['dianji']],
	[/^(\d+) ([卷册]) · 细条长短 = (字数|页数)$/, (m)=>`${plural(m[1], 'vol.', 'vols')} · bar length = ${m[3] === '字数' ? 'characters' : 'pages'}`, ['dianji']],
	[/^正在打开第 (\d+) [卷册]…$/, 'Opening volume $1…', ['dianji']],
	[/^(· )?原书 (.+)$/, (m, tr)=>`${m[1] || ''}original ${/^[叶葉]/.test(m[2]) ? need(tr, m[2]) : `p. ${m[2]}`}`, ['dianji']],
	[/^(· )?[叶葉] ?(\d+[a-z]?)$/, '$1leaf $2', ['dianji']],
	[/^看底本这一页\((.+)\)$/, (m, tr)=>`See this page in the source (${need(tr, m[1])})`, ['dianji']],
	[/^划线 (\d+) · 批注 (\d+) · 整段收藏 (\d+)$/, (m)=>`${plural(m[1], 'highlight', 'highlights')} · ${plural(m[2], 'note', 'notes')} · ${plural(m[3], 'saved paragraph', 'saved paragraphs')}`, ['dianji']],
	[/^(.+?)(?:;原书有 (\d+) 处图在来源里就缺)?(?:;原书图 (\d+) 幅\(图版是可选数据,见下\))?$/, (m, tr)=>(m[2] || m[3] ? [need(tr, m[1]), m[2] ? `${plural(m[2], 'figure', 'figures')} missing in the source` : '', m[3] ? `${plural(m[3], 'original figure', 'original figures')} (plates are optional data, see below)` : ''].filter(Boolean).join('; ') : undefined), ['dianji']],
	[/^(维基文库|中国国家图书馆|哈佛燕京图书馆|天一阁博物院|超星数字图书馆|故宫珍本丛刊|汉籍 Repository|CADAL 大学数字图书馆国际合作计划|台湾「国家图书馆」)(?:[((](\d+)[))])?$/, (m)=>`${LIBRARY[m[1]]}${m[2] ? ` (${m[2]})` : ''}`, ['dianji']],
	[/^收影印 (\d+) 件、共 (\d+) 页$/, (m)=>`Facsimile: ${plural(m[1], 'item', 'items')}, ${groupNum(m[2])} pages`, ['dianji']],
	[/^(.+)；收影印 (\d+) 件、共 (\d+) 页$/, (m, tr)=>`${need(tr, m[1]).replace(/\.$/, '')}. Facsimile: ${plural(m[2], 'item', 'items')}, ${groupNum(m[3])} pages`, ['dianji']],
	[/^(.+)；另一套扫描单列为《(.+?)（別本）》$/, (m, tr)=>`${need(tr, m[1]).replace(/\.$/, '')}. A second scan is listed separately as ${bookPy(m[2])} (second copy)`, ['dianji']],
	[/^另一套扫描单列为《(.+?)（別本）》$/, (m)=>`A second scan is listed separately as ${bookPy(m[1])} (second copy)`, ['dianji']],
	[/^与《(.+?)》所收是同一部书的另一套扫描\(来源编号另起\)；两套分开著录,不拼卷$/, (m)=>`A second scan of the same book as ${bookPy(m[1])}, with its own source number; the two are listed separately and not merged`, ['dianji']],
	[/^来源的繁简转换在干支、星名、引语处有系统误字\(如(.+)\),阅读层已按语境改回 (\d+) 处;底本层保留来源原样$/, (m)=>`The source's character conversion left systematic errors in stems and branches, star names and quotations (such as ${m[1].replace(/」「/g, '”, “').replace(/「/g, '“').replace(/」/g, '”')}). The reading layer corrects ${plural(m[2], 'place', 'places')} by context; the base-text layer keeps the source as it is`, ['dianji']],
	[/^(维基文库|中国国家图书馆|哈佛燕京图书馆|台湾「国家图书馆」|天一阁博物院|超星数字图书馆|故宫珍本丛刊|CADAL 大学数字图书馆国际合作计划|丛书集成初编\(商务印书馆\)|HFL|WYG|SBCK|TLS) · (.+)$/, (m)=>[m[1], ...m[2].split(' · ')].map((x)=>{
		if(Object.prototype.hasOwnProperty.call(LIBRARY, x)){ return LIBRARY[x]; }
		let q = x.match(/^(\d+) 冊$/); if(q){ return plural(q[1], 'vol.', 'vols'); }
		q = x.match(/^(\d+) 頁$/); if(q){ return `${groupNum(q[1])} pp.`; }
		return x.replace(/\(修订号 (\d+)(?: 等 (\d+) 页)?\)$/, (all, rev, n)=>` (revision ${rev}${n ? ` and others, ${n} pages` : ''})`);
	}).filter((x, i, l)=>l.indexOf(x) === i).join(' · '), ['dianji']],
];
export const PATTERNS = [
	...YI_PATTERNS,
	...DIANJI_PATTERNS,
	// 地支相对:合 / 冲 / 刑 / 害 / 破(不是星体相位)
	[/^([子丑寅卯辰巳午未申酉戌亥])(六合|合|冲|刑|害|破)([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`${BRANCH_PY[m[1]]} ${{ 六合: 'combines with', 合: 'combines with', 冲: 'clashes with', 刑: 'punishes', 害: 'harms', 破: 'breaks' }[m[2]]} ${BRANCH_PY[m[3]]}`],
	// 129 年系统的口径行
	[/^起始星=(.+?)、次序=(.+?)、年制=(.+?)、子限=(.+)$/, (m, tr)=>{
		const sect = m[1].match(/^区分光体 → (.+)$/);
		const start = sect ? `sect light → ${POINT[sect[1]] || need(tr, sect[1])}` : (POINT[m[1]] || need(tr, m[1]));
		return `Starting planet: ${start}; order: ${/^黄道/.test(m[2]) ? 'zodiacal (natal longitude ascending)' : need(tr, m[2]).replace(/^Chaldean order/, 'Chaldean')}; year: ${need(tr, m[3])}; sub-periods: ${need(tr, m[4])}`;
	}, ['direction']],
	[/^第(\d+)座·小年(\d+)$/, 'sign $1 · minor years $2', ['direction']],
	[/^(\d+(?:\.\d+)?) 分$/, '$1 pts', ['indiachart']],
	// 皇极历史对照:没有终年的条目
	[/^(-?\d+)年起$/, 'from $1', ['cnyibu']],
	// 择日阿拉伯点:句尾的受照段「；受吉星木星拱、金星六合；受凶星土星冲」
	[/^；受[吉凶]星.+$/, (m, tr)=>{
		const segs = m[0].slice(1).split('；').map((s)=>{
			const q = s.match(/^受([吉凶])星(.+)$/);
			const list = q && q[2].split('、').map((x)=>{ const k = x.match(/^(.+?)(合|六合|刑|拱|冲)$/); return k && POINT[k[1].replace(/星$/, '')] ? `${{ 合: 'conjunction', 六合: 'sextile', 刑: 'square', 拱: 'trine', 冲: 'opposition' }[k[2]]} from ${POINT[k[1].replace(/星$/, '')]}` : undefined; });
			return list && list.every(ok) ? `${q[1] === '吉' ? 'benefic' : 'malefic'} ${list.join(', ')}` : undefined;
		});
		return segs.every(ok) ? `; ${segs.join('; ')}` : undefined;
	}],
	// 卜卦:主星会恒星「命主·月亮：北落师门（差0.6°)」,几条用「；」相连
	[/^[^：；]+·[^：；]+：[^；]+（差[\d.]+°\)(?:；[^：；]+·[^：；]+：[^；]+（差[\d.]+°\))*$/, (m, tr)=>m[0].split('；').map((s)=>{
		const i = s.indexOf('：');
		return `${s.slice(0, i).split('·').map((x)=>x.split('/').map((y)=>({ 命主: 'Querent', 事项: 'Quesited' })[y] || need(tr, y)).join(' / ')).filter((x, k, l)=>l.indexOf(x) === k).join(' · ')}: ${s.slice(i + 1).split('、').map((x)=>{ const k = x.match(/^(.+?)（差([\d.]+)°\)$/); return k ? `${need(tr, k[1])} (orb ${k[2]}°)` : need(tr, x); }).join(', ')}`;
	}).join('; ')],
	// 七政择日小盘上的星点「火6」「木27R」(星名单字 + 宫内度数 + 逆行):西方两字母缩写
	[/^([日月水金木火土天海冥升顶孛罗计炁])(\d{1,2})(R?)$/, (m)=>`${({ 日: 'Su', 月: 'Mo', 水: 'Me', 金: 'Ve', 木: 'Ju', 火: 'Ma', 土: 'Sa', 天: 'Ur', 海: 'Ne', 冥: 'Pl', 升: 'As', 顶: 'MC', 孛: 'Li', 罗: 'Ra', 计: 'Ke', 炁: 'Zi' })[m[1]]} ${m[2]}${m[3] ? ' R' : ''}`, ['zeri', 'guolao', 'sanshiunited']],
	// 埃及民用历日期(游移年:三季各四月,季名 Akhet 泛滥 / Peret 生长 / Shemu 收获)
	[/^(-?\d+) 年 (泛滥季|生长季|收获季)第 (\d) 月\(([A-Za-z]+)\) (\d+) 日$/, (m)=>`Year ${m[1]}, ${({ 泛滥季: 'Akhet (Inundation)', 生长季: 'Peret (Growing)', 收获季: 'Shemu (Harvest)' })[m[2]]} month ${m[3]} (${m[4]}), day ${m[5]}`, ['egypt']],
	[/^(-?\d+) 年 闰余第 (\d) 日(?:\((.+?) 诞\))?$/, (m)=>`Year ${m[1]}, epagomenal day ${m[2]}${m[3] ? ` (birth of ${m[3]})` : ''}`, ['egypt']],
	[/^第(十[一二]?|[一二三四五六七八九])宫$/, (m)=>`House ${cnNum(m[1])}`],
	[/^(-?[\d.]+|NaN)度$/, '$1°'],
	[/^<\s*([\d.]+)度$/, '<$1°'],
	[/^(-?[\d.]+|NaN)度(；逆行)?;\s*(平均|慢速|快速|停滞)$/, (m)=>`${m[1]}°/day${m[2] ? '; retrograde' : ''}; ${SPEED[m[3]]}`],
	[/^(-?[\d.]+|NaN)度；逆行$/, '$1°/day; retrograde'],
	[/^([\d.]+)º，(东|西|南|北)偏(东|西|南|北)([\d.]+)º$/, (m)=>`${m[1]}°, ${DIR[m[2]]} ${m[4]}° ${DIR[m[3]]}`],
	[/^\(距日\s*([\d.]+)°\)$/, '($1° from Sun)'],
	[/^第\s*(\d+)\s*宫$/, 'House $1'],
	// 尊贵项用「+」连着(本垣+夜三分+界)
	[/^[^+\d，。；：]+(?:\+[^+\d，。；：]+)+$/, (m, t)=>{ const v = m[0].split('+').map((x)=>t(x.trim())); return v.some((x)=>!x) ? undefined : v.map((x, i)=>(i && DIGNITY_TAIL.test(m[0].split('+')[i].trim()) ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(' + '); }],
	// 数量 / 序次短语(星运各表的计数行、表头)
	[/^(\d+(?:\.\d+)?)\s*天$/, (m)=>`${m[1]} day${Number(m[1]) === 1 ? '' : 's'}`],
	[/^满\s*(\d+)\s*岁$/, 'age $1 (completed)'],
	[/^共\s*(\d+)\s*段$/, (m)=>`${m[1]} period${m[1] === '1' ? '' : 's'}`],
	[/^共\s*(\d+)\s*段主限$/, (m)=>`${m[1]} major period${m[1] === '1' ? '' : 's'}`],
	[/^第\s*(\d+)\s*座$/, 'Sign $1'],
	[/^第\s*(\d+)\s*回$/, 'Return $1'],
	[/^(\d+)\s*宫$/, 'H$1'],
	[/^共\s*(\d+)\s*条$/, '$1 items'],
	[/^(\d+(?:\.\d+)?)\s*岁$/, 'age $1'],
	[/^([\d.]+)\s*岁\s*[-–~]\s*([\d.]+)\s*岁$/, 'age $1–$2'],
	// 印占大运:出生前已历的首段 / 出生余额(至多两位年数,不吃「2026年11月」这类年月)
	[/^出生前([\d.]+)年\s*[-–~]\s*([\d.]+)\s*岁$/, '$1 yr before birth – age $2'],
	[/^出生前([\d.]+)年$/, '$1 yr before birth'],
	[/^(\d{1,2})年(\d{1,2})月$/, '$1 yr $2 mo'],
	[/^日\/年[(（]全大运族统一取用[)）]$/, 'days/yr (shared by all dasha systems)'],
	// 主限法星点:★名 + 右 / 左(dexter / sinister)+ 度
	[/^(★?)(.+?)(左|右)(\d+(?:\.\d+)?)°$/, (m, tr)=>{
		const nm = pointName(m[2], tr);
		return nm === undefined || nm === null ? undefined : `${m[1]}${nm} ${m[3] === '右' ? 'dexter' : 'sinister'} ${m[4]}°`;
	}],
	[/^(\d+)年(\d+)个月$/, '$1 yr $2 mo'],
	// 农历日期:二〇二六年冬月初四 / 正月初十 / 闰四月初一(可带「日」:二零二六年冬月初七日)
	// 年后可隔空格,句尾可带时辰(二〇二六年 冬月初八 寅时)
	// 公元前写「前二〇二六年…」→ 2026 BCE;位数不限四位(前五七一年)
	[new RegExp(`^(?:(前)?([〇零一二三四五六七八九]{1,5})年 ?)?${LUNAR_M_RE}${LUNAR_D_RE}日?(?: ([子丑寅卯辰巳午未申酉戌亥])时)?$`),
		(m)=>`${m[2] ? `${cnYear(m[2])}${m[1] ? ' BCE' : ''}, ` : ''}${m[3] ? 'Leap ' : ''}${ordinal(lunarMonth(m[4]))} Month, Day ${lunarDay(m[5])}${m[6] ? `, ${BRANCH_PY[m[6]]} Hour` : ''}`],
	// 干支 + 年 / 月 / 日 / 时(整串一个文字节点时):壬戌日 → Ren Xu Day;属相:属马 → Year of the Horse
	[/^([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])([年月日时])$/, (m)=>`${STEM_PY[m[1]]} ${BRANCH_PY[m[2]]} ${({ 年: 'Year', 月: 'Month', 日: 'Day', 时: 'Hour' })[m[3]]}`],
	// 单个天干 / 地支 + 日 / 时 / 月(「己日」「丑月」);纯数字的「7日」不走这里
	[/^([甲乙丙丁戊己庚辛壬癸])日$/, (m)=>`${STEM_PY[m[1]]} Day`],
	[/^([子丑寅卯辰巳午未申酉戌亥])([月日时時])$/, (m)=>`${BRANCH_PY[m[1]]} ${({ 月: 'Month', 日: 'Day' })[m[2]] || 'Hour'}`],
	// 两支关系(四柱掌课断:子丑相合 / 辰戌相冲)
	[/^([子丑寅卯辰巳午未申酉戌亥])([子丑寅卯辰巳午未申酉戌亥])相([合冲刑害破])$/, (m)=>`${BRANCH_PY[m[1]]}-${BRANCH_PY[m[2]]} ${({ 合: 'combine', 冲: 'clash', 刑: 'punish each other', 害: 'harm each other', 破: 'break each other' })[m[3]]}`],
	// 公历年单独成字「2026年」;24 小时制的「13时」
	[/^([12]\d{3})\s*年$/, '$1'],
	[/^(\d{3})日$/, '$1 days'],
	[/^([01]?\d|2[0-4])时$/, '$1:00'],
	// 六十四卦名后带「卦」(奇门八宫、三式合一):按卦名译;卦名没有对照就整条不译
	[/^([㐀-鿿]{2,4})卦$/, (m, tr)=>{ const n = tr(m[1]); return n && /\(.+ over .+\)$/.test(n) ? n : undefined; }],
	// 太乙局数「陰遁六十八局」
	[/^([阴陰阳陽])遁第?([一二三四五六七八九十]{1,4}|\d{1,3})局$/, (m)=>{ const n = /^\d/.test(m[2]) ? Number(m[2]) : cnNum(m[2]); return n === undefined ? undefined : `${/[阴陰]/.test(m[1]) ? 'Yin' : 'Yang'} Dun Ju ${n}`; }],
	// 太乙诸将落格「客参将掩」
	[/^(主大将|主参将|客大将|客参将|定大将|定参将|文昌|始击)([掩迫击囚关格])$/, (m, tr)=>{ const n = tr(m[1]); return n ? `${n}: ${({ 掩: 'Yan', 迫: 'Po', 击: 'Ji', 囚: 'Qiu', 关: 'Guan', 格: 'Ge' })[m[2]]}` : undefined; }],
	// 六壬空亡「本命上神丑空」「行年上神丑空」
	[/^(本命上神|行年上神)([子丑寅卯辰巳午未申酉戌亥])空$/, (m, tr)=>{ const n = tr(m[1]); return n ? `${n}: ${BRANCH_PY[m[2]]}, Void` : undefined; }],
	// 三式合一某柱值虚「虚日时」
	[/^虚([年月日时]{2,4})$/, (m)=>`Empty: ${[...m[1]].map((c)=>({ 年: 'Year', 月: 'Month', 日: 'Day', 时: 'Hour' })[c]).join(', ')}`],
	// 奇门克应「人休」= 人盘八门
	[/^人([休生伤杜景死惊开])$/, (m, tr)=>{ const n = tr(`${m[1]}门`); return n ? `Human ${n}` : undefined; }, ['dunjia', 'sanshiunited', 'zeri']],
	// 命 / 身入宫「身入相貌宮」
	[/^([命身])入([㐀-鿿]{2})[宮宫]$/, (m, tr)=>{ const n = tr(`${m[2]}宫`) || tr(`${m[2]}宮`); return n ? `${m[1] === '命' ? 'Life' : 'Body'} in ${n}` : undefined; }],
	[/^属([鼠牛虎兔龙蛇马羊猴鸡狗猪])$/, (m)=>`Year of the ${ZODIAC_EN[m[1]]}`],
	// 黄历:冲煞的「冲X」、日禄的「X命互禄 / X命进禄」(几干同进禄时以逗号分开,逐段走这里)
	[/^冲([鼠牛虎兔龙蛇马羊猴鸡狗猪])$/, (m)=>`Clash ${ZODIAC_EN[m[1]]}`],
	// 宿度:轸十五度 → Zhen 15°(古籍原文的繁体「軫」同)
	[/^([角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸婁參張虛畢軫])([一二三四五六七八九十]{1,3})度$/, (m)=>{ const n = cnNum(m[2]); return n === undefined ? undefined : `${XIU_PY[TRAD_XIU[m[1]] || m[1]]} ${n}°`; }],
	// 只写度数的中文数字:三度 / 十五度
	[/^([一二三四五六七八九十]{1,3})度$/, (m)=>{ const n = cnNum(m[1]); return n === undefined ? undefined : `${n}°`; }],
	// 太玄方州部家:三方一州二部二家 → Region 3, Province 1, Department 2, Family 2
	[/^([一二三])方([一二三])州([一二三])部([一二三])家$/, (m)=>`Region ${cnNum(m[1])}, Province ${cnNum(m[2])}, Department ${cnNum(m[3])}, Family ${cnNum(m[4])}`],
	// 印占星期:日界取日出时民用日另记 —— 民用日为星期二 → civil day is Tuesday
	[/^民用日为(星期[一二三四五六日天])$/, (m, tr)=>{ const w = tr(m[1]); return ok(w) ? `civil day is ${w}` : undefined; }],
	// 寿命推算的释放位判定:第 3 宫非释放位
	[/^第(\d+|\?)宫非释放位$/, 'House $1 is not a releasing place'],
	// 塔罗四要素互动:火+水=相制费力 / 火+风=气机相生 / 单独的「火+水」;缺火、土=缺该性质;风中土 = Earth of Air
	[/^([火水风土])\+([火水风土])(?:=(气机相生|相制费力))?$/, (m)=>`${ELEM4_EN[m[1]]}+${ELEM4_EN[m[2]]}${m[3] ? `=${m[3] === '气机相生' ? 'Mutually Generating' : 'Conflicting & Strained'}` : ''}`],
	[/^缺([火水风土])$/, (m)=>`No ${ELEM4_EN[m[1]]}`],
	[/^(缺)?([火水风土])=缺该性质$/, (m)=>`${m[1] ? 'No ' : ''}${ELEM4_EN[m[2]]} = that quality is missing`],
	[/^([火水风土])中([火水风土])$/, (m)=>`${ELEM4_EN[m[2]]} of ${ELEM4_EN[m[1]]}`],
	// 牌名 + 花色记号拼成一串(宝剑侍从♠):牌名译得出来才拼
	[/^(.*[^♠♥♦♣◆♢✦\s])([♠♥♦♣◆♢✦])$/, (m, tr)=>{ const n = tr(m[1]); return ok(n) ? `${n}${m[2]}` : undefined; }],
	// —— 以下只在指定页面分区里用(第三项)——
	// 塔罗判定行:元素:火2 水1 风0 土1 / 三态:本位1 固定2 变动0→偏固定
	[/^([火水风土])(\d+)$/, (m)=>`${ELEM4_EN[m[1]]} ${m[2]}`, ['tarot']],
	[/^(本位|固定|变动)(\d+)(?:→偏(本位|固定|变动))?$/, (m)=>`${MODE3_EN[m[1]]} ${m[2]}${m[3] ? ` → leans ${MODE3_EN[m[3]]}` : ''}`, ['tarot']],
	// 印占:曜 + 力量值(金20.025×2)/ 序号 + 曜(1土 … 8命)/ 第 N 足 / 特殊相位「7视」/ 宫N / 主 + 英文曜名 / 星座 + 吉凶
	[/^([日月火水木金土])(\d+(?:\.\d+)?)(?:×(\d+))?$/, (m)=>`${GRAHA_EN[m[1]]} ${m[2]}${m[3] ? ` ×${m[3]}` : ''}`, ['indiachart']],
	[/^([1-9])([日月火水木金土命])$/, (m)=>`${m[1]} ${GRAHA_EN[m[2]]}`, ['indiachart']],
	[/^第([1-4])pada$/, 'Pada $1', ['indiachart']],
	[/^(\d{1,2})视$/, (m)=>`${ORD(m[1])} aspect`, ['indiachart']],
	[/^宫(\d{1,2})$/, 'House $1', ['indiachart']],
	[/^主([A-Z][a-z]+)$/, 'ruler $1', ['indiachart']],
	[/^(白羊|金牛|双子|巨蟹|狮子|处女|天秤|天蝎|射手|摩羯|水瓶|双鱼)(吉|凶)$/, (m, tr)=>{ const a = tr(m[1]); const b = tr(m[2]); return ok(a) && ok(b) ? `${a} ${b}` : undefined; }, ['indiachart']],
	// 印占:月亮–火星 一类曜对 / 上升第12宫 = 自上升起第 12 宫 / 11宫主在6
	[/^(太阳|月亮|火星|水星|木星|金星|土星|罗睺|计都)–(太阳|月亮|火星|水星|木星|金星|土星|罗睺|计都)$/, (m, tr)=>{ const a = tr(m[1]); const b = tr(m[2]); return ok(a) && ok(b) ? `${a}–${b}` : undefined; }, ['indiachart']],
	[/^(上升|太阳|月亮)第(\d{1,2})宫$/, (m, tr)=>{ const a = tr(m[1]); return ok(a) ? `${ORD(m[2])} from ${a}` : undefined; }, ['indiachart']],
	[/^(\d{1,2})宫主在(\d{1,2})$/, 'lord of $1 in $2', ['indiachart']],
	// 太乙:始击临3艮(宫数 + 卦名)
	[/^(始击|太乙|文昌|计神|合神|定目)临([1-9])([乾坎艮震巽离坤兑])$/, (m, tr)=>{ const a = tr(m[1]); return ok(a) ? `${a} at ${m[2]} ${GUA8_PY[m[3]]}` : undefined; }, ['taiyi']],
	// 八字:天干 + 十神简称(辛枭)
	[/^([甲乙丙丁戊己庚辛壬癸])(枭|印|官|杀|财|才|食|伤|比|劫)$/, (m, tr)=>{ const g = tr(m[2]); return ok(g) ? `${STEM_PY[m[1]]} ${g}` : undefined; }, ['bazi']],
	// 玄史:卷 N;星盘:地平上 N 星
	// 日期里单独成字的「15日」(流日条、月历格)
	[/^([1-9]|[12]\d|3[01])日$/, 'Day $1'],
	[/^([金木水火土])弱$/, (m)=>`${{ 金: 'Metal', 木: 'Wood', 水: 'Water', 火: 'Fire', 土: 'Earth' }[m[1]]} weak`],
	// 奇门「九星旺衰」卡:「星心」「门死」是九星 / 八门的单字简写拼上「星」「门」,按全名译
	[/^星([蓬芮冲沖辅輔禽心柱任英])$/, (m, tr)=>need(tr, `天${m[1]}`), ['dunjia', 'sanshiunited', 'zeri']],
	[/^门([休生伤傷杜景死惊驚开開])$/, (m, tr)=>need(tr, `${m[1]}门`), ['dunjia', 'sanshiunited', 'zeri']],
	// 行星年龄页副标题(拆段会拼成「age Ptolemy's … Now about−1」)
	[/^托勒密人生七阶 · 当前约 (-?\d+) 岁$/, (m)=>`Ptolemy’s Seven Ages of Life · now about age ${m[1]}`],
	[/^卷(\d+)$/, 'Vol. $1', ['xuanshi']],
	// 事件行的出处「《三国志》卷13」:书名与卷号之间空一格(逐节点译会贴成「”Vol.」)
	[/^《([^《》]+)》卷(\d+)$/, (m, tr)=>`“${need(tr, m[1])}” Vol. ${m[2]}`, ['xuanshi']],
	// 玄学史:公元前年段与日期(前1046–前771、前202—8、前139年3月（儒略历）)、柱图悬停、页码
	[/^(?:(公历|儒略历) )?(前)?(\d{1,4})年(?:(\d{1,2})月)?(?:(\d{1,2})日)?(起)?(?:（(公历|儒略历)）)?$/, (m)=>{
		const day = m[5] ? `${MON[+m[4] - 1]} ${+m[5]}, ` : (m[4] ? `${MON[+m[4] - 1]} ` : '');
		const cal = m[1] || m[7];
		return m[4] && !MON[+m[4] - 1] ? undefined : `${m[6] ? 'from ' : ''}${day}${m[3]}${m[2] ? ' BCE' : (+m[3] < 1000 ? ' CE' : '')}${cal ? ` (${cal === '公历' ? 'Gregorian' : 'Julian'})` : ''}`;
	}, ['xuanshi']],
	// 天象详情的起盘说明:只到年 / 年段 / 月的近似日期,与儒略历的确切日期
	[/^约 (公元前|公元) (\d+)$/, (m)=>`c. ${m[2]} ${m[1] === '公元' ? 'CE' : 'BCE'}`, ['xuanshi']],
	[/^(约 .+?)（(史料只.+?)(·儒略历)?） —— (排此历史日之盘.+)$/, (m, tr)=>`${need(tr, m[1])} (${need(tr, m[2])}${m[3] ? ' · Julian' : ''}) ${need(tr, `—— ${m[4]}`).replace(/^:/, '—')}`, ['xuanshi']],
	[/^约 (前?\d{1,4}年\d{1,2}月)$/, (m, tr)=>`c. ${need(tr, m[1])}`, ['xuanshi']],
	[/^儒略历 (\S+) 起盘$/, (m, tr)=>`${need(tr, m[1])} (Julian)`, ['xuanshi']],
	[/^(.{1,4})\((前?\d+)—(前?\d+)\) (\d+) 条$/, (m, tr)=>`${need(tr, m[1])} (${yearSpanEn(`${m[2]}—${m[3]}`) || `${m[2]}–${m[3]} CE`}): ${m[4]} ${m[4] === '1' ? 'event' : 'events'}`, ['xuanshi']],
	[/^(\d+)—(\d+)$/, '$1–$2', ['xuanshi']],
	// 行星卡标题「☉(太阳)」:英文写「☉ Sun」;括号里本身带括号的(Lot of Necessity (Mercury))不再套一层
	[/^\((.+)\)$/, (m, tr)=>need(tr, m[1]), ['astropt']],
	[/^(.{1,4}) · (.{2,4}) · (\d+) 条$/, (m, tr)=>`${need(tr, m[1])} · ${need(tr, m[2])} · ${m[3]} ${m[3] === '1' ? 'event' : 'events'}`, ['xuanshi']],
	[/^\/ (\d+) 页$/, 'of $1', ['xuanshi']],
	[/^在 (\d+) 条史料中被提及$/, 'Mentioned in $1 source records', ['xuanshi']],
	[/^在玄学史研究材料中被引用 (\d+) 次(?:，主要见于(.{1,4}))?$/, (m, tr)=>`Cited ${m[1]} times in the research material${m[2] ? `, mostly under the ${need(tr, m[2])}` : ''}`, ['xuanshi']],
	// 多个主题标签用分号连写:逐个译
	[/^[^;；。]{2,14}(?:;[^;；。]{2,14})+$/, (m, tr)=>m[0].split(';').map((x)=>need(tr, x)).join('; '), ['xuanshi']],
	// 神数类:南极(建除 + 宿 · 宫部)、北极(宫 · 码 · 姓)、蠢子数(宿 + 曜 + 度 + 支)
	[/^([子丑寅卯辰巳午未申酉戌亥])部$/, (m)=>`${BRANCH_PY[m[1]]} Section`, ['shusuan']],
	[/^([建除满平定执破危成收开闭])([角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸])(?: · ([子丑寅卯辰巳午未申酉戌亥])部)?$/, (m)=>`${JIANCHU_EN[m[1]]} · ${XIU_PY[m[2]]}${m[3] ? ` · ${BRANCH_PY[m[3]]} Section` : ''}`, ['shusuan']],
	[/^([乾坎艮震巽离坤兑])宫 · 码 (\d+)(?: · 姓 ([㐀-鿿]{1,2}))?$/, (m)=>`${GUA8_PY[m[1]]} Palace · Code ${m[2]}${m[3] ? ` · Surname ${need(surnamePy, m[3])}` : ''}`, ['shusuan']],
	[/^· 姓([㐀-鿿]{1,2})$/, (m)=>`· Surname ${need(surnamePy, m[1])}`, ['shusuan']],
	[/^([角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴昂毕觜嘴参井鬼柳星张翼轸])([木火土金水日月阳阴紫孛罗计])(\d+)([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`${XIU_PY[{ 昂: '昴', 嘴: '觜' }[m[1]] || m[1]]} · ${YAO11_EN[m[2]]} ${m[3]}° ${BRANCH_PY[m[4]]}`, ['shusuan']],
	[/^([木火土金水日月阳阴紫孛罗计]) · (\d+)度 · ([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`${YAO11_EN[m[1]]} · ${m[2]}° · ${BRANCH_PY[m[3]]}`, ['shusuan']],
	// 藏占:年名与胜生周、流年八卦、九宫
	[/^([木火土铁水])([阳阴])([鼠牛虎兔龙蛇马羊猴鸡狗猪]) · (?:第 (\d+) 胜生周第 (\d+) 年|早于胜生周纪年\(第一胜生周始于 1027 年\),六十年周期中第 (\d+) 年)$/, (m)=>`${m[2] === '阳' ? 'Yang' : 'Yin'} ${m[1] === '铁' ? 'Iron' : ELEM5_EN[m[1]]} ${ZODIAC_EN[m[3]]} · ${m[4] ? `Rabjung cycle ${m[4]}, year ${m[5]}` : `before the Rabjung reckoning (cycle 1 starts in 1027), year ${m[6]} of the sixty-year cycle`}`, ['mingother']],
	[/^([乾坎艮震巽离坤兑]) ([A-Za-z]+) · (东北|西北|东南|西南|东|南|西|北)(?: · ([木火土铁水]|天\(铁\)|山\(土\)|风\(木\))\((\d+) 岁\))?$/, (m)=>`${GUA8_PY[m[1]]} (${m[2]}) · ${DIR_EN[m[3]]}${m[4] ? ` · ${({ 铁: 'Iron', '天(铁)': 'Sky (Iron)', '山(土)': 'Mountain (Earth)', '风(木)': 'Wind (Wood)' })[m[4]] || ELEM5_EN[m[4]]} (age ${m[5]})` : ''}`, ['mingother']],
	[/^(\d) (白|黑|蓝|绿|黄|红)(?: \/ (\d) (白|黑|蓝|绿|黄|红))?$/, (m)=>`${m[1]} ${MEWA_EN[m[2]]}${m[3] ? ` / ${m[3]} ${MEWA_EN[m[4]]}` : ''}`, ['mingother']],
	[/^(\d{1,2}) ([A-Z][A-Za-z']+) ([一-鿿]{1,2})$/, (m, tr)=>`${m[1]} ${need(tr, `${m[2]} ${m[3]}`)}`, ['mingother']],
	[/^地平(上|下)(\d+)星$/, (m)=>`${m[2]} ${m[2] === '1' ? 'planet' : 'planets'} ${m[1] === '上' ? 'above' : 'below'} the horizon`, ['astrochart']],
	// 八字杂格破格条件:子填实 / 午冲开拱口 / 日支亥时支丑虚拱禄位子 / 时支丑 / 时干癸
	[/^([子丑寅卯辰巳午未申酉戌亥])填实$/, (m)=>`${BRANCH_PY[m[1]]} fills it`, ['bazi']],
	[/^([子丑寅卯辰巳午未申酉戌亥])冲开拱口$/, (m)=>`${BRANCH_PY[m[1]]} clashes the enclosed gap open`, ['bazi']],
	[/^日支([子丑寅卯辰巳午未申酉戌亥])时支([子丑寅卯辰巳午未申酉戌亥])虚拱禄位([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`Day Branch ${BRANCH_PY[m[1]]} and Hour Branch ${BRANCH_PY[m[2]]} enclose the empty Lu position ${BRANCH_PY[m[3]]}`, ['bazi']],
	[/^时支([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`Hour Branch ${BRANCH_PY[m[1]]}`, ['bazi']],
	[/^时干([甲乙丙丁戊己庚辛壬癸])$/, (m)=>`Hour Stem ${STEM_PY[m[1]]}`, ['bazi']],
	[/^(\d+)-(\d+)岁$/, '$1-$2 yrs', ['bazi']],
	// 太乙三算厄会:主算重阴厄 / 定算无门厄
	[/^(主算|客算|定算)(重阴厄|重阳厄|无门厄)$/, (m, tr)=>{ const a = tr(m[1]); const b = tr(m[2]); return ok(a) && ok(b) ? `${a} ${b}` : undefined; }, ['taiyi']],
	// 六爻手动起卦:几个背面
	// 六爻:卦名 + 宫属(「天泽履-艮宫土」)/ 世应爻位 / 间爻对世应的关系 / 世应之间的位置说明
	[/^([\u4e00-\u9fff]{2,4})\s?[- ]\s?([乾兑离震巽坎艮坤])宫([木火土金水])$/, (m, tr)=>{ const g = tr(m[1]); return ok(g) ? `${g} · ${GUA8_PY[m[2]]} Palace (${ELEM5_EN[m[3]]})` : undefined; }, ['guazhan']],
	[/^(\d) 个爻动$/, (m)=>(m[1] === '0' ? 'No moving lines' : `${m[1]} moving line${m[1] === '1' ? '' : 's'}`), ['guazhan']],
	// 塔罗:计时 / 对流 / 视线 / 综合摘要(花色与元素计数、主导元素、三态、行星线……)
	[/^约 (\d+|一段时期|\?) (日|周|时辰\/小时|月|年)(?:\(旬星日期段 ([\d~-]+)\))?$/, (m)=>{ const u = TAROT_UNIT[m[2]]; return `${m[1] === '一段时期' ? `a period of ${u}s` : `about ${m[1]} ${u}${m[1] === '1' ? '' : 's'}`}${m[3] ? ` (decan dates ${m[3]})` : ''}`; }, ['tarot']],
	[/^(.{1,12})[:：] ?(.{1,10}) → (约 .+)$/, (m, tr)=>`${need(tr, m[1])}: ${need(tr, m[2])} → ${need(tr, m[3])}`, ['tarot']],
	[/^(日|月|火|水|木|金|土|太阳|月亮|火星|水星|木星|金星|土星)主日\((周[一二三四五六日])?\)$/, (m)=>`${TAROT_PLANET[m[1]]} day${m[2] ? ` (${WEEK_EN[m[2][1]]})` : ''}`, ['tarot']],
	[/^(对应|计时)[:：] ?(.+)$/, (m, tr)=>`${m[1] === '对应' ? 'Corresp.' : 'Timing'}: ${need(tr, m[2])}`, ['tarot']],
	[/^十进对=(.+?)(\(同阵相会!\))?(?:；和21补牌=(.+?)(\(同阵相会!\))?)?$/, (m, tr)=>`Decade pair: ${need(tr, m[1])}${m[2] ? ' (both in this spread!)' : ''}${m[3] ? `; sum-21 pair: ${need(tr, m[3])}${m[4] ? ' (both in this spread!)' : ''}` : ''}`, ['tarot']],
	[/^和21补牌=(.+?)(\(同阵相会!\))?$/, (m, tr)=>`Sum-21 pair: ${need(tr, m[1])}${m[2] ? ' (both in this spread!)' : ''}`, ['tarot']],
	[/^((?:.+?)(?:直视观者|面向右侧的|面向左侧的|背向|望向更右)——?.*)$/, (m, tr)=>{ const l = m[1].split('；').map((x)=>tarotGaze(x, tr)); return l.every(Boolean) ? l.join('; ') : undefined; }, ['tarot']],
	[/^(四元素互动\(简法\)|四要素互动\(简法\))[:：] ?(.+)$/, (m, tr)=>{ const l = m[2].split('；').map((x)=>tarotSum(x, tr)); return l.every(Boolean) ? `Four-Element Interplay (simple method): ${l.join('; ')}` : undefined; }, ['tarot']],
	[/^(?:(总体|综合)[:：] ?)?(花色[:：]权杖\d.+)$/, (m, tr)=>{ const l = m[2].split('；').map((x)=>tarotSum(x, tr)); return l.every(Boolean) ? `${m[1] ? 'Overall: ' : ''}${l.join('; ')}` : undefined; }, ['tarot']],
	[/^(缺[火水风土](?:、[火水风土])*=缺该性质)$/, (m, tr)=>tarotSum(m[1], tr), ['tarot']],
	// 六壬:行年 / 本命附注、来意决的判据、五行判据行
	[/^(?:(行年|本命) ?[子丑寅卯辰巳午未申酉戌亥][　 ]+)?([子丑寅卯辰巳午未申酉戌亥])(已入课传——以身应之、重参|不入课传——专看其上神)(?:，上神([子丑寅卯辰巳午未申酉戌亥])(（旬空）)?)?(?:，(行年上神空亡——一年无成|命上神空亡——一生无成))?$/, (m)=>`${m[1] ? `${m[1] === '行年' ? 'Moving Year' : 'Natal'} · ` : ''}${BRANCH_PY[m[2]]} ${m[3][0] === '已' ? 'is in the prognostications and transmissions: the person is involved, weigh it heavily' : 'is not in the prognostications or transmissions: look only at the spirit above it'}${m[4] ? `; spirit above: ${BRANCH_PY[m[4]]}${m[5] ? ' (void)' : ''}` : ''}${m[6] ? (m[6][0] === '行' ? '; it is void — a year without results' : '; it is void — a life without results') : ''}`, LR_PAGES],
	[/^(.{1,8})见(天乙|贵人|六合|螣蛇|朱雀|勾陈|青龙|天空|白虎|太常|元武|玄武|太阴|天后)临([子丑寅卯辰巳午未申酉戌亥])$/, (m, tr)=>`${need(tr, m[1])} meets ${need(tr, m[2])} at ${BRANCH_PY[m[3]]}`, LR_PAGES],
	[/^((?:日干|日支|德干|德寄支|刑支系|初传|中传|末传|发用|德刑五行|天盘.{1,4}（[子丑寅卯辰巳午未申酉戌亥]）加临地盘|判定|斗罡加临)[:：].+)$/, (m, tr)=>{ const l = m[1].split('；').map((x)=>lrFact(x, tr)); return l.every(Boolean) ? l.join('; ') : undefined; }, LR_PAGES],
	// 太乙:限运行、六子关 / 对、十二神落支
	[/^大限太乙临([子丑寅卯辰巳午未申酉戌亥])\(每宫(\d+)年\)·小限文昌临([子丑寅卯辰巳午未申酉戌亥])\(每宫(\d+)年\)·二限大游(\d)宫·([乾兑离震巽坎艮坤中])\/小游(\d)宫·([乾兑离震巽坎艮坤中])$/, (m)=>`Major limit: Tai Yi at ${BRANCH_PY[m[1]]} (${m[2]} years per palace) · Minor limit: Wen Chang at ${BRANCH_PY[m[3]]} (${m[4]} year${m[4] === '1' ? '' : 's'} per palace) · Second limits: Da You Palace ${m[5]} ${GUA8_PY[m[6]] || 'Center'}, Xiao You Palace ${m[7]} ${GUA8_PY[m[8]] || 'Center'}`, ['taiyi']],
	[/^(始击|客大将|客参将|主大将|主参将|文昌)关(始击|客大将|客参将|主大将|主参将|文昌)$/, (m, tr)=>`${need(tr, m[1])} blocks ${need(tr, m[2])}`, ['taiyi']],
	[/^文昌对$/, ()=>'Wen Chang opposite', ['taiyi']],
	[/^([子丑寅卯辰巳午未申酉戌亥](?:贵人|螣蛇|朱雀|六合|勾陈|青龙|天空|白虎|太常|玄武|太阴|天后)(?:、[子丑寅卯辰巳午未申酉戌亥](?:贵人|螣蛇|朱雀|六合|勾陈|青龙|天空|白虎|太常|玄武|太阴|天后))+)$/, (m, tr)=>m[1].split('、').map((x)=>`${BRANCH_PY[x[0]]} ${need(tr, x.slice(1))}`).join(', '), ['taiyi']],
	[/^((?:(?:始击|客大将|客参将|主大将|主参将|文昌).{1,5}、)+(?:始击|客大将|客参将|主大将|主参将|文昌).{1,5})$/, (m, tr)=>m[1].split('、').map((x)=>need(tr, x)).join('; '), ['taiyi']],
	[/^飞鸟方向不明确，和$/, ()=>'Flying Bird direction unclear: a draw', ['taiyi']],
	// 奇门 盘上标记 / 概览 / 推演:入墓 · 击刑 · 门迫(可连写)/ 月令 / 四柱行 / 卦名 / 格局条目 / 用神宫
	[/^[甲乙丙丁戊己庚辛壬癸]入墓（[乾兑离震巽坎艮坤]\d宫）(?:[、；][甲乙丙丁戊己庚辛壬癸]入墓（[乾兑离震巽坎艮坤]\d宫）)*$/, (m)=>m[0].split(/[、；]/).map((x)=>`${STEM_PY[x[0]]} in Tomb (${GUA8_PY[x[4]]} ${x[5]})`).join('; '), QM_PAGES],
	[/^[甲乙丙丁戊己庚辛壬癸]击刑（[乾兑离震巽坎艮坤]\d宫）(?:[、；][甲乙丙丁戊己庚辛壬癸]击刑（[乾兑离震巽坎艮坤]\d宫）)*$/, (m)=>m[0].split(/[、；]/).map((x)=>`${STEM_PY[x[0]]} Ji Xing (${GUA8_PY[x[4]]} ${x[5]})`).join('; '), QM_PAGES],
	[/^[休生伤杜景死惊开]门迫（[乾兑离震巽坎艮坤]\d宫）(?:[、；][休生伤杜景死惊开]门迫（[乾兑离震巽坎艮坤]\d宫）)*$/, (m, tr)=>m[0].split(/[、；]/).map((x)=>`${need(tr, `${x[0]}门`)} Men Po (${GUA8_PY[x[4]]} ${x[5]})`).join('; '), QM_PAGES],
	[/^(旺衰 )?月令 ([子丑寅卯辰巳午未申酉戌亥])（([木火土金水])令）$/, (m)=>`${m[1] ? 'Seasonal Strength · ' : ''}Month Branch ${BRANCH_PY[m[2]]} (${ELEM5_EN[m[3]]} season)`, QM_PAGES],
	[/^年([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])\s*月([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])\s*日([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])\s*时([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`Year ${gz2(m[1])} · Month ${gz2(m[2])} · Day ${gz2(m[3])} · Hour ${gz2(m[4])}`],
	[/^(.{2,6}卦)（外卦([乾兑离震巽坎艮坤])，内卦([乾兑离震巽坎艮坤])）$/, (m, tr)=>`${need(tr, m[1])} (outer ${GUA8_PY[m[2]]}, inner ${GUA8_PY[m[3]]})`],
	[/^([乾兑离震巽坎艮坤])为([天地水火雷风山泽])卦?$/, (m)=>`${GUA8_PY[m[1]]} (doubled)`],
	[/^(·日干宫|·时干宫)（$/, (m)=>(m[1] === '·日干宫' ? ' · Day Stem palace (' : ' · Hour Stem palace ('), QM_PAGES],
	[/^(\d+) 处需护$/, (m)=>`${m[1]} to protect`, QM_PAGES],
	[/^诸干：$/, ()=>'Stems: ', QM_PAGES],
	[/^([乾兑离震巽坎艮坤])(?:(\d))?宫（(.+)）$/, (m, tr)=>`${GUA8_PY[m[1]]} Palace${m[2] ? ` ${m[2]}` : ''} (${need(tr, m[3])})`, QM_PAGES],
	[/^(\d+)（和 (\d+) → 用神宫 (\d)·([乾兑离震巽坎艮坤])(正?[东南西北]{1,2}|中)?；以余数定用神宫，出处未查到）$/, (m)=>`${m[1]} (sum ${m[2]} → Useful God Palace ${m[3]} · ${GUA8_PY[m[4]]}${m[5] ? ` ${DIR_EN[m[5]] || DIR_EN[m[5].replace('正', '')] || ''}` : ''}; palace set by the remainder, source not found)`, QM_PAGES],
	[/^数字和 (\d+) ÷9 余 → 用神宫$/, (m)=>`Digit sum ${m[1]}, remainder of ÷9 → Useful God Palace`, QM_PAGES],
	[/^用神宫空亡，信息转看对冲([乾兑离震巽坎艮坤])宫$/, (m)=>`The Useful God palace is void; look to the opposite ${GUA8_PY[m[1]]} Palace`, QM_PAGES],
	[/^本宫空亡，信息转看对冲([乾兑离震巽坎艮坤])宫$/, (m)=>`This palace is void; look to the opposite ${GUA8_PY[m[1]]} Palace`, QM_PAGES],
	[/^星门全伏吟，用神宫转看先天位([乾兑离震巽坎艮坤])宫$/, (m)=>`All stars and doors are in Fu Yin; the Useful God turns to the Early Heaven position, ${GUA8_PY[m[1]]} Palace`, QM_PAGES],
	[/^中五宫([甲乙丙丁戊己庚辛壬癸]|—)：地盘寄([乾兑离震巽坎艮坤])宫?，天盘随星寄([乾兑离震巽坎艮坤])宫?$/, (m)=>`Center 5 ${STEM_PY[m[1]] || '—'}: lodges in ${GUA8_PY[m[2]]} on the Earth Plate, and with its star in ${GUA8_PY[m[3]]} on the Heaven Plate`, QM_PAGES],
	[/^随寄宫之星落([乾兑离震巽坎艮坤])宫?$/, (m)=>`Follows the star of its lodging palace to ${GUA8_PY[m[1]]}`, QM_PAGES],
	[/^暗干分布：(.+)$/, (m, tr)=>`Hidden Stems: ${m[1].split('、').map((x)=>need(tr, x)).join(', ')}`, QM_PAGES],
	[/^([上下])翻第 (\d) 步（往(过去|将来)）$/, (m)=>`Flip ${m[1] === '上' ? 'back' : 'forward'}, step ${m[2]} (toward the ${m[3] === '过去' ? 'past' : 'future'})`, QM_PAGES],
	[/^盘上标记：?$/, ()=>'Marks on the Chart:', QM_PAGES],
	// 奇门「化解」「用神」:物象短串(色·质，如…)/ 支象 / 化解步骤 / 用神定位
	[/^([一-鿿]{2})·([一-鿿]{2})(?:，如(.+))?$/, (m)=>{ const g = QM_GAN_XIANG[`${m[1]}·${m[2]}`]; return g ? (m[3] ? `${g[0]}, e.g. ${g[1]}` : g[0]) : undefined; }, ['dunjia']],
	[/^([子丑寅卯辰巳午未申酉戌亥])＝([鼠牛虎兔龙蛇马羊猴鸡狗猪])象$/, (m)=>`${BRANCH_PY[m[1]]} = ${ZODIAC_EN[m[2]]} image`, ['dunjia']],
	[/^(· ?)?找出天盘干「(.)」的现实物（([^（）]+)），移出本方位（(.+)）。$/, (m, tr)=>{ const o = tr(m[3]); const r = tr(m[4]); return ok(o) && ok(r) ? `${m[1] ? '· ' : ''}Find the real object matching Heaven Plate Stem "${STEM_PY[m[2]]}" (${o}) and move it out of this direction. Rule: ${lcFirst(r)}.` : undefined; }, ['dunjia']],
	[/^(· ?)?拆走与「(.)门」对应的现实物。$/, (m, tr)=>{ const d = tr(`${m[2]}门`); return ok(d) ? `${m[1] ? '· ' : ''}Remove the real object matching the "${d}".` : undefined; }, ['dunjia']],
	[/^(放)?「([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥])」（(.+)）$/, (m, tr)=>{ const o = tr(m[3]); return ok(o) ? `${m[1] ? 'Place ' : ''}"${STEM_PY[m[2]] || BRANCH_PY[m[2]]}" (${o})` : undefined; }, ['dunjia']],
	[/^补「(.)」（(.+)）的现实物，缺啥补啥$/, (m, tr)=>{ const o = tr(m[2]); return ok(o) ? `Add a real object for "${STEM_PY[m[1]]}" (${o}): supply whatever is missing` : undefined; }, ['dunjia']],
	[/^本宫（或对宫 ([乾兑离震巽坎艮坤])·(.+)）$/, (m, tr)=>{ const d = tr(m[2]); return ok(d) ? `Same Palace (or Opposite: ${GUA8_PY[m[1]]} · ${d})` : undefined; }, ['dunjia']],
	[/^(※ ?)?龙\/蛇\/虎之象普通人把握不住，可用替代物：(.+)。$/, (m)=>{ const l = m[2].split('、').map((x)=>QM_SUBST[x]); return l.every(Boolean) ? `${m[1] ? '※ ' : ''}Dragon / Snake / Tiger images are hard for most people to handle; use substitutes: ${l.join(', ')}.` : undefined; }, ['dunjia']],
	[/^于 ([乾兑离震巽坎艮坤])·(.+) 用「(.)（(.)）」六合住$/, (m, tr)=>{ const d = tr(m[2]); return ok(d) ? `At ${GUA8_PY[m[1]]} · ${d}, bind it with its Six Harmony partner "${BRANCH_PY[m[3]]} (${ZODIAC_EN[m[4]]})"` : undefined; }, ['dunjia']],
	[/^用神＝日干「(.)」（([阴阳])·(.+)），落 (.+?)；时干为平台（(.+)）。$/, (m, tr)=>{ const r = tr(m[3]); const q = tr(m[5]); const h = m[4].match(/^([乾兑离震巽坎艮坤])(\d)宫$/); return ok(r) && ok(q) ? `Useful God = Day Stem "${STEM_PY[m[1]]}" (${m[2] === '阴' ? 'Yin' : 'Yang'} · ${r}), ${h ? `in ${GUA8_PY[h[1]]} ${h[2]} Palace` : 'not in chart'}; the Hour Stem is the platform (${lcFirst(q)}).` : undefined; }, ['dunjia']],
	[/^(父母长辈|兄弟同辈|自己|子女晚辈)\((.)(?:([乾兑离震巽坎艮坤])(\d)宫|未现)\)$/, (m)=>`${QM_KIN[m[1]]} (${STEM_PY[m[2]] || m[2]}${m[3] ? `, ${GUA8_PY[m[3]]} ${m[4]} Palace` : ', not in chart'})`, ['dunjia']],
	[/^(六亲[:：] ?)((?:父母长辈|兄弟同辈|自己|子女晚辈)\(.+\))$/, (m, tr)=>{ const l = m[2].split(/[\s　]+/).map((x)=>tr(x)); return l.every(ok) ? `Six Relations: ${l.join(' · ')}` : undefined; }, ['dunjia']],
	[/^落「([一-鿿]+)」之宫，宜移出该宫或就地化解。$/, (m, tr)=>{ const r = tr(m[1]); return ok(r) ? `Falls in a "${r}" palace: move it out or remedy it there.` : undefined; }, ['dunjia']],
	[/^人([休生伤杜景死惊开])加地([休生伤杜景死惊开])$/, (m, tr)=>{ const a = tr(`${m[1]}门`); const b = tr(`${m[2]}门`); return ok(a) && ok(b) ? `Human ${a} over Earth ${b}` : undefined; }, ['dunjia']],
	[/^人([休生伤杜景死惊开])加天([甲乙丙丁戊己庚辛壬癸])$/, (m, tr)=>{ const a = tr(`${m[1]}门`); return ok(a) ? `Human ${a} over Heaven ${STEM_PY[m[2]]}` : undefined; }, ['dunjia']],
	[/^([一-鿿]{2})加([休生伤杜景死惊开])门$/, (m, tr)=>{ const g = tr(m[1]); const a = tr(`${m[2]}门`); return ok(g) && ok(a) ? `${g} over ${a}` : undefined; }, ['dunjia']],
	[/^「([甲乙丙丁戊己庚辛壬癸])」$/, (m)=>`"${STEM_PY[m[1]]}"`, ['dunjia']],
	// 印度盘「功能吉凶」推理链:「土星：自然凶星 主管 第2宫(中性)、第3宫(成长凶) → 双宫吉凶相杂，按优先级取「成长凶」⇒ 凶 ；亦为 马拉卡(主2/7夺命宫)」
	[/^([^：\s]{1,4})：(自然[吉凶]星|[^\s]{1,8}) (不主管任何宫|主管 [^→]+?) → (.+?)(?: ；亦为 (.+))?$/, (m, tr)=>{
		const pl = tr(m[1]);
		const own = m[3] === '不主管任何宫' ? 'rules no house' : `rules ${m[3].slice(3).split('、').map((x)=>{ const h = x.match(/^第(\d+)宫\((.+)\)$/); return h && FN_CLASS[h[2]] ? `H${h[1]} (${FN_CLASS[h[2]]})` : '汉'; }).join(', ')}`;
		const mix = m[4].match(/^双宫吉凶相杂，按优先级取「(.+)」⇒ (.+)$/);
		const concl = mix ? `${FN_CLASS[mix[1]] ? `its two houses disagree; “${FN_CLASS[mix[1]]}” takes priority` : '汉'} ⇒ ${FN_NATURE[mix[2]] || '汉'}` : (m[4] === '同主角宫与三角宫 ⇒ 瑜伽卡拉卡(最强吉)' ? 'rules both a kendra and a trikona ⇒ Yogakaraka (strongest benefic)' : (m[4] === '命主(第1宫) ⇒ 恒吉' ? 'Lagna lord (H1) ⇒ always benefic' : (FN_NATURE[m[4]] || '汉')));
		const also = m[5] ? m[5].split('、').map((x)=>{ const b = x.match(/^障碍星\(第(\d+)宫主\)$/); return b ? `Badhaka (lord of H${b[1]})` : (x === '马拉卡(主2/7夺命宫)' ? 'Maraka (rules H2/H7, the death-inflicting houses)' : '汉'); }).join(', ') : '';
		const nat = FN_NATURE[m[2]] || tr(m[2]);
		const out = `${pl}: ${nat} ${own} → ${concl}${also ? `; also ${also}` : ''}`;
		return ok(pl) && ok(nat) && ok(out) ? out : undefined;
	}, ['indiachart']],
	[/^第 ?(\d+) ?宫 CSL = (.+)$/, (m, tr)=>{ const p = tr(m[2]); return ok(p) ? `CSL of H${m[1]} = ${p}` : undefined; }, ['indiachart']],
	// 宿盘悬停:「土星 12º戌15'」(星名 + 地支宫内度分)
	[/^(.+?) (\d+)º([子丑寅卯辰巳午未申酉戌亥])(\d+)'$/, (m, tr)=>{ const p = tr(m[1]); return ok(p) ? `${p} ${m[2]}º ${BRANCH_PY[m[3]]} ${m[4]}'` : undefined; }],
	[/^([一-鿿]{1,4}(?:、[一-鿿]{1,4})+)$/, (m)=>wordList(BODY_EN, m[1])],
	[/^((?:白羊|金牛|双子|巨蟹|狮子|处女|天秤|天蝎|射手|摩羯|水瓶|双鱼)座?) · ([一-鿿]{1,5}(?:\/[一-鿿]{1,5})*)$/, (m, tr)=>{ const l = wordList(BODY_EN, m[2], '/'); return l && `${need(tr, m[1])} · ${l}`; }],
	[/^(.+（(?:白羊|金牛|双子|巨蟹|狮子|处女|天秤|天蝎|射手|摩羯|水瓶|双鱼)座?）)→ ([一-鿿]{1,5}(?:、[一-鿿]{1,5})*)((?: · .+)?)$/, (m, tr)=>{ const l = wordList(BODY_EN, m[2]); return l && `${need(tr, m[1])} → ${l}${m[3] ? m[3].split(' · ').map((x)=>(x ? need(tr, x) : x)).join(' · ') : ''}`; }],
	[/^((?:[^、:：]+、)+[^、:：]+)$/, (m)=>wordList(REGION_EN, m[1])],
	[/^(分野|地区|国家):((?:[^、:：]+、)*[^、:：]+)$/, (m, tr)=>{ const l = wordList(REGION_EN, m[2]); return l && `${need(tr, m[1])}: ${l}`; }],
	// 卜卦围攻:「木星（对分(冲) 差4.9°·逆）＋金星（三合 差6.2°）」
	[/^[^（＋]+（[^＋]+ 差[\d.—]+°(?:·逆)?）(?:＋[^（＋]+（[^＋]+ 差[\d.—]+°(?:·逆)?）)*$/, (m, tr)=>m[0].split('＋').map((x)=>{ const q = x.match(/^([^（]+)（(.+) 差([\d.—]+)°(·逆)?）$/); return `${need(tr, q[1])} (${need(tr, q[2])}, orb ${q[3]}°${q[4] ? ', retrograde' : ''})`; }).join(' + ')],
	[/^主限时间钥匙（左栏「流派口径」里，当前 (.+?)）：主限弧几度折一年，只影响这里的主限命中(；.+)$/, (m, tr)=>`Primary-direction time key (left panel, under School Settings; now ${need(tr, m[1])}): how many degrees of arc equal one year. It only affects the primary-direction hits listed here.${m[2].includes('还没选本命盘') ? ' No natal chart is selected yet, so this setting has no effect for now.' : ' After changing it, the hits already loaded are discarded; click “Load Primary-Direction Hits” again to apply.'}`],
	[/^元素偏盛 ?([火土风水])象 ?（火(\d+)·土(\d+)·风(\d+)·水(\d+)） ?(.*)$/, (m, tr)=>`Dominant element: ${{ 火: 'Fire', 土: 'Earth', 风: 'Air', 水: 'Water' }[m[1]]} (Fire ${m[2]}, Earth ${m[3]}, Air ${m[4]}, Water ${m[5]}) ${m[6] ? need(tr, m[6]) : ''}`.trim()],
	// 巴比伦:现象表「距生日 N 日」、当前位置、三算法
	[/^(\d+) 日$/, (m)=>`${m[1]} day${m[1] === '1' ? '' : 's'}`, ['auxchart']],
	[/^当前位置:(.+?) (\d+;\d+)°\(L=([\d.]+)°\)$/, (m, tr)=>`Current position: ${need(tr, m[1])} ${m[2]}° (L = ${m[3]}°)`],
	[/^·「十二分」dodecatemorion:宫内度 ([\d;]+)° × 12 → (.+?) ([\d;]+)°$/, (m, tr)=>`· Dodecatemorion: ${m[1]}° within the sign × 12 → ${need(tr, m[2])} ${m[3]}°`],
	[/^· 命名微段:(.+?)第 (\d+) 段 → 微宫 (.+)$/, (m, tr)=>`· Named micro-segment: ${need(tr, m[1])}, segment ${m[2]} → micro-sign ${need(tr, m[3])}`],
	[/^· ×13\(图式月\):13×L mod 360 = ([\d.]+)°\((.+?) ([\d;]+)°\)$/, (m, tr)=>`· ×13 (schematic Moon): 13 × L mod 360 = ${m[1]}° (${need(tr, m[2])} ${m[3]}°)`],
	[/^· ×277\(历日逆映射\):277×L mod 360 = ([\d.]+)° → 图式 (\d+) 月 (\d+) 日$/, (m)=>`· ×277 (inverse map to a calendar day): 277 × L mod 360 = ${m[1]}° → schematic month ${m[2]}, day ${m[3]}`],
	[/^出生时(可见|不可见)\(自 ([\d\-: ]+)(;这一次因高纬夏夜天光推迟到离日 40° 以外)?\)$/, (m)=>`${m[1] === '可见' ? 'Visible' : 'Not visible'} at birth (since ${m[2]}${m[3] ? '; delayed this time until more than 40° from the Sun by summer twilight at high latitude' : ''})`],
	// 通摄法:爻位判语、三界阴阳、五友动态
	[/^([1-6])爻（(.+?)）为([阴阳])（([认否])）。我(看重|蔑视)【(.+?)】。$/, (m, tr)=>`Line ${m[1]} (${need(tr, m[2])}) is ${m[3] === '阳' ? 'Yang' : 'Yin'} (${m[4] === '认' ? 'Accept' : 'Reject'}). I ${m[5] === '看重' ? 'value' : 'disdain'} [${need(tr, m[6])}].`],
	[/^三界阴阳：天界([阴阳]) · 人界([阴阳]) · 地界([阴阳])$/, (m)=>{ const y = (c)=>(c === '阳' ? 'Yang' : 'Yin'); return `Yin-Yang of the Three Realms: Heaven ${y(m[1])} · Human ${y(m[2])} · Earth ${y(m[3])}`; }],
	[/^((?:[左右][1-6]（[^（）]+·[子丑寅卯辰巳午未申酉戌亥][木火土金水]）、?)+)为([鬼爱制同义])；(.+)$/, (m, tr)=>{
		const list = m[1].split('、').map((x)=>{ const q = x.match(/^([左右])([1-6])（(.+)·(.)(.)）$/); return `${q[1] === '左' ? 'L' : 'R'}${q[2]} (${need(tr, q[3])}, ${BRANCH_PY[q[4]]} ${ELEM5_EN[q[5]]})`; }).join(', ');
		if(m[2] === '义'){ const r = m[3].match(/^(.+?)会成为助力、保护与恩惠之源，给人力量。$/); return r && `Benefactor: ${list}. ${r[1].split('、').map((x)=>need(tr, x)).join(', ')} become${r[1].includes('、') ? '' : 's'} a source of help, protection and favour, and give${r[1].includes('、') ? '' : 's'} strength.`; }
		const tail = { 鬼: 'These levels exert pressure and restraint; they make one obedient and cautious, and hard to step out of line.', 爱: 'These levels are where the heart turns; they show what one hopes to gain, draw near to or achieve.', 制: 'These levels are easily seen as resources one can control, direct and draw on.', 同: 'These levels are close to one’s own aims; they can walk together for shared gain, or clash through rivalry between equals.' }[m[2]];
		return `${{ 鬼: 'Ghost', 爱: 'Beloved', 制: 'Controlled', 同: 'Fellow' }[m[2]]}: ${list}. ${tail}`;
	}],
	// 五兆:乡 · 名目、本兆干支、与日支关系、旬空、兆之所主
	[/^([木火土金水])乡·(.+)$/, (m, tr)=>`${ELEM5_EN[m[1]]} Xiang · ${need(tr, m[2])}`],
	[/^([木火土金水])乡（(.+?)）见([木火土金水])支$/, (m, tr)=>`${ELEM5_EN[m[1]]} Xiang (${need(tr, m[2])}) meets a ${ELEM5_EN[m[3]]} branch`],
	[/^行(.+?)伏(.+)$/, (m, tr)=>`Moving ${need(tr, m[1])}, hidden ${need(tr, m[2])}`, ['wuzhao']],
	[/^(本兆|乡|支)([木火土金水])：([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥](?:、[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])*)$/, (m)=>`${{ 本兆: 'Main omen', 乡: 'Xiang', 支: 'Branch' }[m[1]]} ${ELEM5_EN[m[2]]}: ${m[3].split('、').map((g)=>`${STEM_PY[g[0]]}-${BRANCH_PY[g[1]]}`).join(', ')}`],
	[/^(乡.：.+?)　(支.：.+)$/, (m, tr)=>`${need(tr, m[1])}; ${need(tr, m[2])}`],
	[/^与日支([子丑寅卯辰巳午未申酉戌亥])：(冲|合|刑|害|破|三合([木火土金水])局)$/, (m)=>`With day branch ${BRANCH_PY[m[1]]}: ${m[3] ? `Three Harmonies, ${ELEM5_EN[m[3]]} frame` : { 冲: 'clash', 合: 'combination', 刑: 'punishment', 害: 'harm', 破: 'break' }[m[2]]}`],
	[/^([木火土金水])能生([木火土金水])，([甲乙丙丁戊己庚辛壬癸])([木火土金水])属([子丑寅卯辰巳午未申酉戌亥])，名伏。$/, (m)=>`${ELEM5_EN[m[1]]} generates ${ELEM5_EN[m[2]]}; ${STEM_PY[m[3]]} ${ELEM5_EN[m[4]]} belongs to ${BRANCH_PY[m[5]]}: this is called Hidden (fu).`],
	[/^官鬼属([木火土金水])，当令为(.+)。$/, (m, tr)=>`Officer-Ghost is ${ELEM5_EN[m[1]]}; in the current season it is ${({ 王: 'prosperous', 相: 'supported', 囚: 'imprisoned', 死: 'dead', 休: 'resting', 废: 'abandoned', 休废: 'resting / abandoned', 胎: 'in embryo', 没: 'sunken' })[m[2]] || need(tr, m[2])}.`],
	[/^日支([子丑寅卯辰巳午未申酉戌亥])属([木火土金水])，克本兆([木火土金水])，克我者为君子。$/, (m)=>`Day branch ${BRANCH_PY[m[1]]} is ${ELEM5_EN[m[2]]} and controls the main omen ${ELEM5_EN[m[3]]}: what controls me is the gentleman.`],
	[/^本兆([木火土金水])克日支([子丑寅卯辰巳午未申酉戌亥])（属([木火土金水])），我克者为小人。$/, (m)=>`The main omen ${ELEM5_EN[m[1]]} controls day branch ${BRANCH_PY[m[2]]} (${ELEM5_EN[m[3]]}): what I control is the petty person.`],
	[/^本盘入([甲乙丙丁戊己庚辛壬癸]{2})乡（([木火土金水])）(，盘中见此支)?$/, (m)=>`This chart enters the ${STEM_PY[m[1][0]]}-${STEM_PY[m[1][1]]} Xiang (${ELEM5_EN[m[2]]})${m[3] ? '; this branch appears in the chart' : ''}`],
	[/^入何方·(.+)$/, (m, tr)=>`Which direction it enters · ${need(tr, m[1])}`],
	[/^原卷存疑：(.+)$/, (m, tr)=>{ const t = tr(m[1]); return t && `Doubtful in the manuscript: ${t}`; }],
	// 皇极:「䷫ 姤，动爻：6」、体用、起止年
	[/^([䷀-䷿]) ([一-鿿]{1,2})(?:，动爻：(\d))?$/, (m)=>(HEX_PY[m[2]] ? `${m[1]} ${HEX_PY[m[2]]}${m[3] ? `, moving line ${m[3]}` : ''}` : undefined)],
	[/^[体體]([乾兑兌离離震巽坎艮坤])\(([木火土金水])\) (.+) 用([乾兑兌离離震巽坎艮坤])\(([木火土金水])\)$/, (m, tr)=>`Body ${GUA8_PY[HEX_SIMP[m[1]] || m[1]]} (${ELEM5_EN[m[2]]}) · ${need(tr, m[3])} · Use ${GUA8_PY[HEX_SIMP[m[4]] || m[4]]} (${ELEM5_EN[m[5]]})`],
	[/^((?:长生|沐浴|冠带|临官|帝旺|衰|病|死|墓|绝|絕|胎|养)(?:、(?:长生|沐浴|冠带|临官|帝旺|衰|病|死|墓|绝|絕|胎|养))+)$/, (m)=>m[1].split('、').map((x)=>STAGE12_EN[x]).join(', ')],
	[/^(\d+)起，(\d+)年$/, (m)=>`from ${m[1]}, ${m[2]} years`],
	// 金口诀
	[/^代时之支＝([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`substitute hour branch = ${BRANCH_PY[m[1]]}`],
	[/^换日干＝([甲乙丙丁戊己庚辛壬癸](?:、[甲乙丙丁戊己庚辛壬癸])*)$/, (m)=>`replacement day stem = ${m[1].split('、').map((x)=>STEM_PY[x]).join(', ')}`],
	[/^神煞：(.+)临之。$/, (m, tr)=>`Shen Sha present: ${m[1].split('、').map((x)=>need(tr, x)).join(', ')}.`],
	[/^(.+?)　→ ((?:代时之支|换日干)＝.+)$/, (m, tr)=>`${need(tr, m[1])} → ${need(tr, m[2])}`],
	[/^(喜神|财神|福神|阳贵神|阴贵神|贵神) · ([乾兑离震巽坎艮坤])（(东南|东北|西南|西北|东|南|西|北)）$/, (m, tr)=>`${need(tr, m[1])} · ${GUA8_PY[m[2]]} (${DIR_EN[m[3]]})`],
	// 宿盘悬停:「二十八宿：毕」「星曜：上升 3˚毕1分」
	[/^二十八宿：([一-鿿])$/, (m, tr)=>`Lunar mansion: ${need(tr, `${m[1]}宿`)}`],
	[/^星曜：(.+?) (\d+)˚([一-鿿])(\d+)分$/, (m, tr)=>`Body: ${need(tr, m[1])} ${m[2]}°${m[4].padStart(2, '0')}′ in ${need(tr, `${m[3]}宿`)}`],
	// 地占 · 技法卡
	...geoCardPatterns(),
	// 小成图 · 应期与取象
	[/^用宫得 ([乾兑离震巽坎艮坤]) 卦 → (?:(上|中|下)旬|(前|后)半月\(([阴阳])\)|属([阴阳])支)$/, (m)=>`The use palace holds ${GUA8_PY[m[1]]} → ${m[2] ? `${XCT_XUN[m[2]]} ten days of the month` : (m[3] ? `${m[3] === '前' ? 'first' : 'second'} half of the month (${m[4] === '阳' ? 'yang' : 'yin'})` : `${m[5] === '阳' ? 'yang' : 'yin'} branches`)}`],
	[/^用宫 (\d)([乾兑离震巽坎艮坤])宫,天盘得([乾兑离震巽坎艮坤])$/, (m)=>`Use palace ${m[1]} ${GUA8_PY[m[2]]}; its heaven plate holds ${GUA8_PY[m[3]]}`],
	[/^([乾兑离震巽坎艮坤])之宫为(\d)\(([乾兑离震巽坎艮坤])宫\),其天盘得([乾兑离震巽坎艮坤]),([乾兑离震巽坎艮坤])数(\d+)$/, (m)=>`The palace of ${GUA8_PY[m[1]]} is ${m[2]} (${GUA8_PY[m[3]]}); its heaven plate holds ${GUA8_PY[m[4]]}, and the number of ${GUA8_PY[m[5]]} is ${m[6]}`],
	[/^每月有(初?[一二三四五六七八九十]+)、([一二三四五六七八九十]+)、([一二三四五六七八九十]+),此三个([一二三四五六七八九十]),须三分法定之$/, (m)=>`Each month has days ${xctNum(m[1])}, ${xctNum(m[2])} and ${xctNum(m[3])}; the three-part method chooses among these three`],
	[/^([乾兑离震巽坎艮坤])旁推至 (\d)([乾兑离震巽坎艮坤])宫得([乾兑离震巽坎艮坤]),([乾兑离震巽坎艮坤])为(上|中|下)主爻卦 → (上|中|下)旬,即(初?[一二三四五六七八九十]+)$/, (m)=>`Side derivation from ${GUA8_PY[m[1]]} to palace ${m[2]} ${GUA8_PY[m[3]]} gives ${GUA8_PY[m[4]]}; the ruling line of ${GUA8_PY[m[5]]} is the ${{ 上: 'top', 中: 'middle', 下: 'bottom' }[m[6]]} one → ${XCT_XUN[m[7]]} ten days, that is day ${xctNum(m[8])}`],
	[/^月当从日上推:([乾兑离震巽坎艮坤])数(\d+),自 (\d)([乾兑离震巽坎艮坤])宫旁推至 (\d)([乾兑离震巽坎艮坤])宫得([乾兑离震巽坎艮坤]),([乾兑离震巽坎艮坤])坐([子丑寅卯辰巳午未申酉戌亥]{1,2})([一二])月建$/, (m)=>`The month is derived from the day: the number of ${GUA8_PY[m[1]]} is ${m[2]}; side derivation from palace ${m[3]} ${GUA8_PY[m[4]]} to palace ${m[5]} ${GUA8_PY[m[6]]} gives ${GUA8_PY[m[7]]}, and ${GUA8_PY[m[8]]} holds the month${m[10] === '二' ? 's' : ''} ${[...m[9]].map((b)=>BRANCH_PY[b]).join(' and ')}`],
	[/^([乾兑离震巽坎艮坤])只坐一支,直取([子丑寅卯辰巳午未申酉戌亥]),无须两分$/, (m)=>`${GUA8_PY[m[1]]} holds only one branch, so ${BRANCH_PY[m[2]]} is taken directly without the two-part method`],
	[/^又用([乾兑离震巽坎艮坤])正推视 (\d)([乾兑离震巽坎艮坤])宫为([乾兑离震巽坎艮坤]),([乾兑离震巽坎艮坤])属([阴阳])支,两分法于([子丑寅卯辰巳午未申酉戌亥])、([子丑寅卯辰巳午未申酉戌亥])中得([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`Then forward derivation from ${GUA8_PY[m[1]]} shows ${GUA8_PY[m[4]]} in palace ${m[2]} ${GUA8_PY[m[3]]}; ${GUA8_PY[m[5]]} belongs to the ${m[6] === '阳' ? 'yang' : 'yin'} branches, so the two-part method picks ${BRANCH_PY[m[9]]} from ${BRANCH_PY[m[7]]} and ${BRANCH_PY[m[8]]}`],
	[/^([子丑寅卯辰巳午未申酉戌亥])为农历([正一二三四五六七八九十冬腊]+)月$/, (m)=>`${BRANCH_PY[m[1]]} is lunar month ${xctNum(m[2])}`],
	[/^农历([正一二三四五六七八九十冬腊]+)月((?:初|廿)?[一二三四五六七八九十]+)$/, (m)=>`Lunar month ${xctNum(m[1])}, day ${xctNum(m[2])}`],
	[/^(本卦|之卦)([一-鿿]{2,4})$/, (m, tr)=>{ const h = tr(m[2]); return h && `${m[1] === '本卦' ? 'Original hexagram' : 'Resulting hexagram'}: ${h}`; }, ['cnyibu']],
	[/^([闢辟闔阖往來来])(?:\(([吉凶害利亨悔贞貞吝])\))? · (离心|向心|外引|内引) · 上([乾兑离震巽坎艮坤])([↑↓])下([乾兑离震巽坎艮坤])([↑↓]) · (得配为情|失配为伪):([吉凶害利亨悔贞貞吝])$/, (m)=>`${XCT_FORM[m[1]]}${m[2] ? ` (${XCT_LUCK[m[2]]})` : ''} · ${{ 离心: 'centrifugal', 向心: 'centripetal', 外引: 'drawing outward', 内引: 'drawing inward' }[m[3]]} · upper ${GUA8_PY[m[4]]} ${m[5]}, lower ${GUA8_PY[m[6]]} ${m[7]} · ${m[8] === '得配为情' ? 'matched (true feeling)' : 'mismatched (false feeling)'}: ${XCT_LUCK[m[9]]}`],
	[/^(手动|铜钱|数字|时间):([一-鿿]{2,4}) 动 (无|[\d、,]+)$/, (m, tr)=>`${need(tr, m[1])}: ${need(tr, m[2])}, moving lines: ${m[3] === '无' ? 'none' : m[3].replace(/、/g, ', ')}`],
	// 奇门盘表头:空亡 / 旬首;中宫「五合戊」
	[/^((?:[年月日时]空|日空亡|时空亡|空亡)-[子丑寅卯辰巳午未申酉戌亥]{2}(?:[· ][年月日时]空-[子丑寅卯辰巳午未申酉戌亥]{2})*)(?: 旬首-(.+))?$/, (m, tr)=>`${m[1].split(/[· ]/).map((x)=>{ const q = x.split('-'); return `${QM_VOID[q[0]]} ${[...q[1]].map((b)=>BRANCH_PY[b]).join('-')}`; }).join(' · ')}${m[2] ? ` · Decade Head ${[...m[2]].map((c)=>STEM_PY[c] || BRANCH_PY[c] || need(tr, c)).join('-')}` : ''}`, ['dunjia', 'sanshiunited', 'zeri']],
	[/^五合([甲乙丙丁戊己庚辛壬癸])$/, (m)=>`Combines ${STEM_PY[m[1]]}`, ['dunjia', 'sanshiunited', 'zeri']],
	// 奇门盘表头「直接时间：16:30  真太阳时：16:32」
	[/^直接时间：(\S+)\s+真太阳时：(\S+)$/, (m)=>`Clock Time: ${m[1]}  ·  True Solar Time: ${m[2]}`],
	// 小成图推导:「第1步」「坎宫见天盘兑(宫数7)」
	[/^第(\d+)步$/, (m)=>`Step ${m[1]}`],
	[/^([乾兑离震巽坎艮坤])宫见天盘([乾兑离震巽坎艮坤])\(宫数(\d+)\)$/, (m)=>`Palace ${GUA8_PY[m[1]]} meets Heaven-plate ${GUA8_PY[m[2]]} (palace number ${m[3]})`],
	// 地占:图 × 宫断语「宫位主题：★断语。综合基调：大吉；倾向：是/稳成。」(「大吉」在本页另是图名,基调单列一张表)
	[/^([^：]+)：(★)?(.+?)。综合基调：(大吉|吉|小吉\/偏吉|中性|偏凶|凶|大凶)；倾向：(是\/稳成|否\/变动)。$/, (m, tr)=>{ const h = tr(m[1]); const b = tr(m[3]); return ok(h) && ok(b) ? `${h}: ${m[2] ? '★ ' : ''}${b}. Overall tone: ${GEO_TONE[m[4]]}; tendency: ${m[5] === '是/稳成' ? 'yes / steady success' : 'no / change'}.` : undefined; }, ['geomancy']],
	// 小成图:正推链 / 本卦之卦
	[/^((?:[乾兑离震巽坎艮坤]宫[乾兑离震巽坎艮坤]卦(?:→|而止)?)+)$/, (m)=>m[1].replace(/([乾兑离震巽坎艮坤])宫([乾兑离震巽坎艮坤])卦/g, (a, x, y)=>`${GUA8_PY[x]} Palace: ${GUA8_PY[y]}`).replace('而止', ' (ends here)').replace(/→/g, ' → '), ['cnyibu']],
	[/^本卦[:：]? ?([一-鿿]{1,4}) ?之 ?([一-鿿]{1,4})$/, (m, tr)=>{ const a = tr(m[1]); const b = tr(m[2]); return ok(a) && ok(b) ? `Original ${a} → Resulting ${b}` : undefined; }, ['cnyibu']],
	// 小六壬:掌位 / 传序 / 五行方位
	[/^(食指|中指|无名指)·第([一二三])节$/, (m)=>`${{ 食指: 'Index', 中指: 'Middle', 无名指: 'Ring' }[m[1]]} Finger · Joint ${'一二三'.indexOf(m[2]) + 1}`, ['cnyibu']],
	[/^([一二三])传((?:大安|留连|速喜|赤口|小吉|空亡|病符|桃花|天德))?$/, (m, tr)=>{ const r = m[2] ? tr(m[2]) : ''; return m[2] && !ok(r) ? undefined : `Stage ${'一二三'.indexOf(m[1]) + 1}${r ? `: ${r}` : ''}`; }, ['cnyibu']],
	[/^一传(.+) · 二传(.+) · 三传(.+)$/, (m, tr)=>{ const l = [m[1], m[2], m[3]].map((x)=>tr(x)); return l.every(ok) ? l.map((x, i)=>`${i + 1}. ${x}`).join(' · ') : undefined; }, ['cnyibu']],
	[/^([一二三])传 · (.+)$/, (m, tr)=>{ const r = tr(m[2]); return ok(r) ? `Stage ${'一二三'.indexOf(m[1]) + 1} · ${r}` : undefined; }, ['cnyibu']],
	[/^(?:([乾兑离震巽坎艮坤])宫? · )?([木火土金水]) · (正?[东南西北]|[东西][南北]|内|中)$/, (m)=>`${m[1] ? `${GUA8_PY[m[1]]} · ` : ''}${ELEM5_EN[m[2]]} · ${DIR_EN[m[3].replace('正', '')]}`, ['cnyibu']],
	[/^动$/, ()=>'Moving', ['guazhan']],
	[/^([世应])([1-6])$/, (m)=>`${SY_EN[m[1]]} (Line ${m[2]})`, ['guazhan']],
	[/^([冲合生克])([世应])$/, (m)=>`${({ 冲: 'Clashes with', 合: 'Combines with', 生: 'Generates', 克: 'Controls' })[m[1]]} ${SY_EN[m[2]]}`, ['guazhan']],
	[/^得([世应])生$/, (m)=>`Generated by ${SY_EN[m[1]]}`, ['guazhan']],
	[/^受([世应])克$/, (m)=>`Controlled by ${SY_EN[m[1]]}`, ['guazhan']],
	[/^与([世应])比和$/, (m)=>`Same element as ${SY_EN[m[1]]}`, ['guazhan']],
	[/^世([初二三四五上])应([初二三四五上])之间(?:·(.+))?$/, (m, tr)=>{ const r = m[3] ? tr(m[3]) : ''; return m[3] && !ok(r) ? undefined : `Between Shi (Line ${YAO_NO[m[1]]}) and Ying (Line ${YAO_NO[m[2]]})${r ? ` · ${r}` : ''}`; }, ['guazhan']],
	[/^([乾兑离震巽坎艮坤])宫·本宫六世$/, (m)=>`${GUA8_PY[m[1]]} Palace · Pure Hexagram (6th-Line Shi)`, ['guazhan']],
	// 盘头「卦身:卯」上卦时不带「伏」字,同一条认
	[/^卦身[:：]([子丑寅卯辰巳午未申酉戌亥])(伏)?$/, (m)=>`Hexagram Body: ${BRANCH_PY[m[1]]}${m[2] ? ' (Hidden)' : ''}`, ['guazhan']],
	[/^([0-3])背$/, (m)=>`${m[1]} ${m[1] === '1' ? 'back' : 'backs'}`, ['guazhan']],
	// 卦象符号 + 卦名(☳雷)
	[/^([☰☱☲☳☴☵☶☷])\s?(天|泽|火|雷|风|水|山|地)$/, (m)=>`${m[1]} ${({ 天: 'Heaven', 泽: 'Lake', 火: 'Fire', 雷: 'Thunder', 风: 'Wind', 水: 'Water', 山: 'Mountain', 地: 'Earth' })[m[2]]}`],
	// 日禄整行「寅命互禄 癸命进禄」「巳命互禄 丁,己命进禄」(命 = 生人的年命)
	[/^(?:([子丑寅卯辰巳午未申酉戌亥])命互禄)?(?:(^| )([甲乙丙丁戊己庚辛壬癸](?:,[甲乙丙丁戊己庚辛壬癸])*)命进禄)?$/, (m)=>{
		const out = [];
		if(m[1]){ out.push(`${BRANCH_PY[m[1]]}-born: Mutual Lu`); }
		if(m[3]){ out.push(`${m[3].split(',').map((g)=>STEM_PY[g]).join('/')}-born: Gaining Lu`); }
		return out.length ? out.join('; ') : undefined;
	}],
	// 九宫方位列表(忌动土方 / 年神方位):坎(北)、离(南)… 与「坎(北)（子）」—— 括号会被切段,整串在这里一次对照
	[new RegExp(`^(${TRI_DIR}(?:、${TRI_DIR})*)(?:（([子丑寅卯辰巳午未申酉戌亥])）)?$`), (m, tr)=>{
		const parts = m[1].split('、').map((x)=>tr(x));
		if(parts.some((x)=>!ok(x))){ return undefined; }
		return `${parts.join(', ')}${m[2] ? ` (${BRANCH_PY[m[2]]})` : ''}`;
	}],
	// 干支纪年的农历日期(可带时辰):丙午年冬月初四午时
	[new RegExp(`^([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])年${LUNAR_M_RE}${LUNAR_D_RE}(?:([子丑寅卯辰巳午未申酉戌亥])时)?$`),
		(m)=>`${STEM_PY[m[1]]} ${BRANCH_PY[m[2]]} Year, ${m[3] ? 'Leap ' : ''}${ordinal(lunarMonth(m[4]))} Month, Day ${lunarDay(m[5])}${m[6] ? `, ${BRANCH_PY[m[6]]} Hour` : ''}`],
	// 同一日期折成两行的两截:丙午年闰五月 / 初七申时
	[new RegExp(`^([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])年${LUNAR_M_RE}$`),
		(m)=>`${STEM_PY[m[1]]} ${BRANCH_PY[m[2]]} Year, ${m[3] ? 'Leap ' : ''}${ordinal(lunarMonth(m[4]))} Month`],
	[new RegExp(`^${LUNAR_D_RE}([子丑寅卯辰巳午未申酉戌亥])时$`), (m)=>`Day ${lunarDay(m[1])}, ${BRANCH_PY[m[2]]} Hour`],
	// 二十八宿盘「星曜：福点 4˚亢10分、上升 15˚氐26分」
	[new RegExp(`^(?:(星曜)[：:]\\s*)?${XIU_POS}(?:、${XIU_POS})*$`), (m, tr)=>`${m[1] ? 'Planets: ' : ''}${xiuPos(m[0].replace(/^星曜[：:]\s*/, ''), tr)}`],
	[/^二十八宿[：:]\s*([㐀-鿿])$/, (m)=>(XIU_PY[TRAD_XIU[m[1]] || m[1]] ? `Mansion: ${XIU_PY[TRAD_XIU[m[1]] || m[1]]}` : undefined)],
	// 快照里的宫位表行:| 卯—大火—天蝎座—第1宫 | 亢、氐 | 福点 4˚亢10分 |
	[/^\|\s*([子丑寅卯辰巳午未申酉戌亥])—([㐀-鿿]{2})—([㐀-鿿]{2,3})—第(\d+)宫\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$/, (m, tr)=>{
		const xiu = m[5] === '无' ? 'none' : m[5].split('、').map((c)=>XIU_PY[TRAD_XIU[c] || c]);
		if(Array.isArray(xiu) && xiu.some((x)=>!x)){ return undefined; }
		return `| ${BRANCH_PY[m[1]]} — ${need(tr, m[2])} — ${need(tr, m[3])} — House ${m[4]} | ${Array.isArray(xiu) ? xiu.join(', ') : xiu} | ${m[6] === '无' ? 'none' : xiuPos(m[6], tr)} |`;
	}],
	[/^人事十二宫起盘[：:]\s*(.+)$/, (m, tr)=>`Twelve Affairs Palaces: ${need(tr, m[1])}`],
	// 推运设置摘要:发放点=上升、时间算法=…、年长=…；上升黄经 73.59°。底色行 = 今日所在期。
	[/^宫 = (Koch 宫|上升起等宫)(。?)$/, (m)=>`Houses: ${m[1] === 'Koch 宫' ? 'Koch' : 'equal from the Ascendant'}${m[2] ? '.' : ''}`],
	[/^(?:发放点|推进方式)=.+$/, (m, tr)=>m[0].replace(/。$/, '').split('。').map((s)=>s.split('；').map((g)=>topSplit(g).map((x)=>{
		const kv = x.match(/^([^=]+?)\s*=\s*(.+)$/);
		if(!kv || kv[1] === '底色行'){ return need(tr, kv ? `${x}。` : x).replace(/\.$/, ''); }
		const age = kv[2].match(/^([\d.]+) ?[岁年]$/);
		return `${DIR_KV[kv[1]] || need(tr, kv[1])}: ${age ? `${age[1]} years` : DIR_KV[kv[2]] || need(tr, kv[2]).replace(/\.$/, '')}`;
	}).join('; ')).join('; ')).join('. ') + (/。$/.test(m[0]) ? '.' : '')],
	// 卜卦相貌提示:上升座（双子）→ 手臂、肩…(后缀:侧 · 前后 · 上中下)
	[/^(上升座|上升定位星所落座|六宫头座|六宫主所落座|月亮所落座)（([㐀-鿿]{2})(座)?）→\s*(.+)$/, (m, tr)=>{
		const [parts, ...tail] = m[4].split(/\s*·\s*/);
		const T = { 上部: 'upper part', 中部: 'middle part', 下部: 'lower part', 右侧: 'right side', 左侧: 'left side' };
		return SIGN[m[2]] ? `${need(tr, m[1])} (${SIGN[m[2]]}) → ${[parts.split('、').map((x)=>BODY_EN[x] || need(tr, x)).join(', '), ...tail.map((x)=>T[x] || need(tr, x))].join(' · ')}` : undefined;
	}],
	[/^红线命中[：:](?:严重 (\d+) 项)?、?(?:较重 (\d+) 项)?(（详见「红线」页）)?$/, (m)=>(m[1] || m[2] ? `Red lines hit: ${[m[1] && `${m[1]} serious`, m[2] && `${m[2]} major`].filter(Boolean).join(', ')}${m[3] ? ' (see the “Red Lines” tab)' : ''}` : undefined)],
	[/^([㐀-鿿]{1,2}星?) 出生时不可见\(自 ([\d: -]+)\)$/, (m, tr)=>`${need(tr, m[1])} invisible at birth (since ${m[2]})`],
	[/^当前位置[:：]([㐀-鿿]{2,3}) (\d+;\d+°)$/, (m, tr)=>`Current position: ${need(tr, m[1])} ${m[2]}`],
	// 三才阴阳行:天界阳 · 人界阴 · 地界阳
	[/^(?:三才阴阳[：:]\s*)?天界([阴阳])\s*·\s*人界([阴阳])\s*·\s*地界([阴阳])$/, (m)=>`${/^三才/.test(m[0]) ? 'Three-Realm Yin-Yang: ' : ''}${[['Heaven', m[1]], ['Human', m[2]], ['Earth', m[3]]].map(([k, v])=>`${k} ${v === '阴' ? 'Yin' : 'Yang'}`).join(' · ')}`],
	// 通书逐月注:节气 + 四离四绝 / 三煞方位
	[/^([㐀-鿿]{2})[：:]([㐀-鿿]{2})前一日为(四离|四绝)。$/, (m, tr)=>`${need(tr, m[1])}: the day before ${need(tr, m[2])} is ${m[3] === '四离' ? 'a Si Li day (Four Separations)' : 'a Si Jue day (Four Severances)'}.`],
	[/^([㐀-鿿]{2})[：:](?:([㐀-鿿]{2})后，?三煞在([东南西北]))?[，。]?(?:([子丑寅卯辰巳午未申酉戌亥])、([子丑寅卯辰巳午未申酉戌亥])、([子丑寅卯辰巳午未申酉戌亥])方，?忌修造、动土)?。?$/, (m, tr)=>{
		if(!m[3] && !m[4]){ return undefined; }
		const dir = m[3] ? `from ${need(tr, m[2])}, the Three Killings are in the ${DIR_EN[m[3]]}` : '';
		const ban = m[4] ? `avoid building and breaking ground toward ${BRANCH_PY[m[4]]}, ${BRANCH_PY[m[5]]} and ${BRANCH_PY[m[6]]}` : '';
		return `${need(tr, m[1])}: ${[dir, ban].filter(Boolean).join('; ')}.`;
	}],
	// 六爻:「卦序：艮宫·五世卦」与两段分节点时的标题
	[/^卦序[：:]\s*(?:([乾坎艮震巽离坤兑])宫·(.+))?$/, (m, tr)=>(m[1] ? `Palace: ${GUA8_PY[m[1]]} · ${need(tr, m[2])}` : 'Palace:')],
	// 爻题:初九 / 六二 / 上六 → 9 at Line 1
	[/^(?:(初|上)([九六])|([九六])([二三四五]))$/, (m)=>`${(m[2] || m[3]) === '九' ? 9 : 6} at Line ${YAO_NO[m[1] || m[4]]}`, ['guazhan', 'cnyibu']],
	[/^([\d.]+ )?px\/年$/, (m)=>`${m[1] || ''}px/yr`],
	// 灵棋经:棋势「三上一中三下」、卦序「第三十五」、枚数、阴阳层数、层际关系
	[/^([〇一二三四])上([〇一二三四])中([〇一二三四])下$/, (m)=>['Upper', 'Center', 'Lower'].map((w, i)=>`${'〇一二三四'.indexOf(m[i + 1])} ${w}`).join(' · '), ['lingqi']],
	[/^第([一二三四五六七八九十百零]{1,6})$/, (m)=>{ const h = m[1].match(/^一?百(?:零?(.+))?$/); const n = h ? 100 + (h[1] ? cnNum(h[1].replace(/^一十/, '十')) : 0) : cnNum(m[1]); return n > 0 ? `No. ${n}` : undefined; }, ['lingqi']],
	[/^(\d+) ?枚$/, (m)=>`${m[1]} ${m[1] === '1' ? 'piece' : 'pieces'}`, ['lingqi']],
	[/^阳数 ?(\d+) ?层 ?· ?阴数 ?(\d+) ?层$/, (m)=>`Yang layers: ${m[1]} · Yin layers: ${m[2]}`, ['lingqi']],
	[/^(上中|中下|上下)成$/, (m)=>`${({ 上中: 'Upper and Center', 中下: 'Center and Lower', 上下: 'Upper and Lower' })[m[1]]} form `, ['lingqi']],
	[/^农历[:：]([〇零一二三四五六七八九]{4})年(闰)?(\d{1,2})月(\d{1,2})日$/, (m)=>`Lunar Calendar: ${cnYear(m[1])}, ${m[2] ? 'Leap ' : ''}${ordinal(+m[3])} Month, Day ${m[4]}`],
	// 六爻纳甲:地支 + 五行 + 六亲(可带天干 / 世应)—— 组合多,按规则译
	[/^([甲乙丙丁戊己庚辛壬癸])?([子丑寅卯辰巳午未申酉戌亥])([木火土金水])(父母|兄弟|子孙|妻财|官鬼)(?:\s*([世应]))?$/, (m)=>`${m[1] ? `${STEM_PY[m[1]]} ` : ''}${BRANCH_PY[m[2]]} ${ELEM5_EN[m[3]]} ${LQ6_EN[m[4]]}${m[5] ? ` · ${SY_EN[m[5]]}` : ''}`],
	// 奇门概览:值符 / 值使 / 庚虎 + 落宫「天内·兑正西」;空亡行「坎1宫空亡」
	[/^(天[㐀-鿿]|[㐀-鿿]门|庚虎)·([乾坎艮震巽离坤兑])(正[东南西北]|[东西][南北])$/, (m, tr)=>`${m[1] === '庚虎' ? 'Geng & Tiger' : need(tr, m[1])} · ${GUA8_PY[m[2]]} (${DIR_EN[m[3].replace('正', '')]})`],
	[/^([乾坎艮震巽离坤兑])(\d|[一二三四五六七八九])宫空亡$/, (m)=>`${GUA8_PY[m[1]]} ${CN_DIGIT[m[2]] || m[2]} Void`],
	// 神煞名 · 卦(方位)
	[/^([㐀-鿿]{2,4}) ?· ?([乾坎艮震巽离坤兑])（([东南西北]{1,2})）$/, (m, tr)=>`${m[1] === '喜神' ? 'Joy God (Xi Shen)' : need(tr, m[1])} · ${GUA8_PY[m[2]]} (${DIR_EN[m[3]]})`],
	// 金口诀断语与应期
	[/^用神(将神|月将|贵神|人元|地分)（([木火土金水])）当令([旺相休囚死])，主(所谋易成|力弱难成|平平)。$/, (m, tr)=>`The useful element, ${need(tr, m[1])} (${ELEM5_EN[m[2]]}), is ${WXQ_EN[m[3]]} this month: ${({ 所谋易成: 'plans succeed easily', 力弱难成: 'its strength is weak and success is hard', 平平: 'an average outcome' })[m[4]]}.`],
	[/^课见三奇\(([甲乙丙丁戊己庚辛壬癸]{3})\)之([甲乙丙丁戊己庚辛壬癸]{1,2})，缺「([甲乙丙丁戊己庚辛壬癸])」，逢之日时为应。$/, (m)=>`The cast shows ${gzList(m[2])} of the Three Wonders (${gzList(m[1])}); ${STEM_PY[m[3]]} is missing, so timing falls on a ${STEM_PY[m[3]]} day or hour.`],
	[/^三合局\(([子丑寅卯辰巳午未申酉戌亥]{3})\)已见([子丑寅卯辰巳午未申酉戌亥]{1,2})，缺「([子丑寅卯辰巳午未申酉戌亥])」，逢之透出为应。$/, (m)=>`The triple combination (${gzList(m[1])}) has ${gzList(m[2])}; ${BRANCH_PY[m[3]]} is missing, so timing falls when ${BRANCH_PY[m[3]]} appears.`],
	// 太乙盘角「节气：大雪后第9天」
	[/^节气[：:]([㐀-鿿]{2})后第 ?(\d+) ?天$/, (m, tr)=>`Solar Term: day ${m[2]} after ${need(tr, m[1])}`],
	// 塔罗牌义出处
	[/^牌义源自 A\.E\. Waite《The Pictorial Key to the Tarot》\(1911,公有领域\)$/, ()=>'Meanings from A.E. Waite, “The Pictorial Key to the Tarot” (1911, public domain)'],
	[/^Rider–Waite–Smith \(RWS\) 韦特-史密斯$/, ()=>'Rider–Waite–Smith (RWS)'],
	// 扑克牌名(茜比拉 / 纸牌占):红桃A / 黑桃10
	[/^(红桃|梅花|方块|黑桃)(A|J|Q|K|\d+)$/, (m)=>`${({ A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' })[m[2]] || PIP_EN[+m[2]]} of ${({ 红桃: 'Hearts', 梅花: 'Clubs', 方块: 'Diamonds', 黑桃: 'Spades' })[m[1]]}`],
	[/^元素·([火水气土])$/, (m)=>({ 火: 'Fire', 水: 'Water', 气: 'Air', 土: 'Earth' })[m[1]]],
	[/^(?:文昌|始[击擊]|[主客][大参參][将將])[^，。；（）]{1,14}$/, (m)=>tySituation(m[0])],
	[/^[主客][将將](?:[发發]|不[发發]（[^（）]+）|[主客][参參]不出中[门門]，杜塞[无無][门門])(?:；[主客][将將](?:[发發]|不[发發]（[^（）]+）|[主客][参參]不出中[门門]，杜塞[无無][门門]))?。$/, (m)=>{ const v = m[0].slice(0, -1).split('；').map(tyDeploy); return v.every(Boolean) ? `${v.join('; ')}.` : undefined; }],
	[/^五[将將][发發]。$/, ()=>'All five generals can deploy.'],
	[/^[子丑寅卯辰巳午未申酉戌亥][㐀-鿿]{2}(?:、[子丑寅卯辰巳午未申酉戌亥][㐀-鿿]{2}){3,}$/, (m)=>{ const v = m[0].split('、').map((x)=>[BRANCH_PY[x[0]], TY_GOD12[ty2s(x.slice(1))]]); return v.every((x)=>x[1]) ? v.map((x)=>x.join(' ')).join(', ') : undefined; }],
	[/^大限太乙[临臨](.)\((.+?)\)[·、]小限文昌[临臨](.)\((.+?)\)[·、]二限大游(.+?)\/小游(.+)$/, (m, tr)=>{ const at = (x)=>BRANCH_PY[x] || GUA8_PY[x] || need(tr, x); const g = (x)=>{ const k = x.match(/^(\d+)[宫宮](?:·(.))?$/); return k ? `Palace ${k[1]}${k[2] ? ` (${at(k[2])})` : ''}` : need(tr, x); }; return `Major limit: Tai Yi at ${at(m[1])} (${need(tr, m[2])}) · Minor limit: Wen Chang at ${at(m[3])} (${need(tr, m[4])}) · Second limit: Da You ${g(m[5])}, Xiao You ${g(m[6])}`; }, ['taiyi']],
	// 奇门八宫:十干加临标题、门方卦
	[/^天([甲乙丙丁戊己庚辛壬癸])加地([甲乙丙丁戊己庚辛壬癸])$/, (m)=>`Heaven ${STEM_PY[m[1]]} over Earth ${STEM_PY[m[2]]}`],
	[/^(.+?卦)（门卦([乾坎艮震巽离坤兑])，方卦([乾坎艮震巽离坤兑])）$/, (m, tr)=>`${need(tr, m[1])} — Gate ${GUA8_PY[m[2]]}, Palace ${GUA8_PY[m[3]]}`],
	// 金口诀四象表 / 长生档:表里的单字
	[/^[祖父外内头胸腹财天人地位合破冲刑害衰病死墓绝胎养]$/, (m)=>JK_KIN[m[0]], ['jinkoupanel']],
	// 地占:卦元素入位元素
	[/^([◎○◇✕]) ?([火风水土])入([火风水土])·(最强|辅助|停滞|无力)$/, (m)=>`${m[1]} ${ELEM4_EN[m[2]]} in ${ELEM4_EN[m[3]]} · ${GEO_GRADE[m[4]]}`],
	[/^· ?(\d+) ?点$/, (m)=>`· ${m[1]} points`],
	[/^问者宫与所问宫同为第 (\d+) 宫:二指示星取自同一图,\s*完美恒「入主」、相位恒「合」,$/, (m)=>`The querent and the quesited are both House ${m[1]}: the two significators come from one figure, so perfection always reads “occupation” and the aspect always “conjunction”;`],
	[/^\(问自身时本属正当\)。\s*欲断他事,请在左栏「所问宫」另选与所问主题相应之宫。$/, ()=>' (this is correct when asking about yourself). For any other matter, choose the house that fits it under “Quesited House” on the left.'],
	// 皇极心易:體離(火) 體克用 用乾(金)
	[/^[体體]([乾坎艮震巽离離坤兑兌])\(([木火土金水])\) ?([体體用][克剋生][体體用]|比和) ?用([乾坎艮震巽离離坤兑兌])\(([木火土金水])\)$/, (m)=>{ const g = (x)=>GUA8_PY[({ 離: '离', 兌: '兑' })[x] || x]; const k = m[3].replace(/體/g, '体').replace('剋', '克'); return `Ti ${g(m[1])} (${ELEM5_EN[m[2]]}), Yong ${g(m[4])} (${ELEM5_EN[m[5]]}): ${({ 体克用: "Ti controls Yong", 用克体: "Yong controls Ti", 体生用: "Ti generates Yong", 用生体: "Yong generates Ti", 比和: 'same element' })[k] || m[3]}`; }],
	[/^本局天盘 ?(.*)$/, (m, tr)=>`Heaven plate in this chart${m[1] ? ` ${need(tr, m[1])}` : ''}`],
	// 六爻断诀:逐爻命中
	[new RegExp(`^第(\\d)爻${LQ_RE}?((?:真空|假空|旬空|空|暗动|日破|进神|退神|化墓|化绝|化空|反吟|伏吟)+)$`), (m)=>{ const v = lyStates(m[3]); return v ? `Line ${m[1]}${m[2] ? ` ${LQ6_EN[m[2]]}` : ''}: ${v}` : undefined; }],
	[new RegExp(`^第(\\d)爻(伏)?${LQ_RE}$`), (m)=>`Line ${m[1]}${m[2] ? ' hides' : ''} ${LQ6_EN[m[3]]}`],
	[/^(第\d爻(?:、第\d爻)*)\((静而旺相被日冲,能生克他爻|阴居阳下|变)\)$/, (m)=>`${lyLines(m[1])} (${({ 阴居阳下: 'yin under yang', 变: 'changed' })[m[2]] || 'still but strong, clashed by the day: it can act on other lines'})`],
	[new RegExp(`^第(\\d)爻${LQ_RE},动爻([\\d/]+)生之$`), (m)=>`Line ${m[1]} ${LQ6_EN[m[2]]}, generated by moving line ${m[3]}`],
	[new RegExp(`^第(\\d)爻${LQ_RE}动泄${LQ_RE}气$`), (m)=>`Line ${m[1]} ${LQ6_EN[m[2]]} moves and drains ${LQ6_EN[m[3]]}`],
	[new RegExp(`^第(\\d)爻${LQ_RE}被日(冲|害):(.+)$`), (m, tr)=>`Line ${m[1]} ${LQ6_EN[m[2]]} is ${m[3] === '冲' ? 'clashed' : 'harmed'} by the day: ${need(tr, m[4])}`],
	[/^用神在第(\d)爻$/, (m)=>`useful god at Line ${m[1]}`],
	[new RegExp(`^用神${LQ_RE}$`), (m)=>`Useful God: ${LQ6_EN[m[1]]}`],
	[new RegExp(`^${LQ_RE}([子丑寅卯辰巳午未申酉戌亥]):禄(.)·马(.)·生(.)·旺(.)·墓(.)$`), (m)=>`${LQ6_EN[m[1]]} ${BRANCH_PY[m[2]]}: ${['Lu', 'Horse', 'Birth', 'Peak', 'Tomb'].map((k, j)=>`${k} ${BRANCH_PY[m[3 + j]] || '—'}`).join(' · ')}`],
	[/^禄(.)·马(.)·生(.)·旺(.)·墓(.)$/, (m)=>['Lu', 'Horse', 'Birth', 'Peak', 'Tomb'].map((k, j)=>`${k} ${BRANCH_PY[m[1 + j]] || '—'}`).join(' · ')],
	[/^([岁月日])破 ([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`${({ 岁: 'Year', 月: 'Month', 日: 'Day' })[m[1]]} Break: ${BRANCH_PY[m[2]]}`],
	[/^临 (\d爻(?:\/\d爻)*)$/, (m)=>`at Line ${m[1].replace(/爻/g, '').split('/').join(', ')}`],
	[/^伏神(?:(不)?可用|(难)出)\((.+)\)$/, (m, tr)=>{ const v = m[3].split('·').map((x)=>{ const k = x.match(/^伏(神|临)(.+)$/); if(k && WXQ_EN[k[2]]){ return `hidden spirit ${WXQ_EN[k[2]]}`; } if(k && STAGE12_EN[k[2]]){ return `hidden spirit at ${STAGE12_EN[k[2]]}`; } return need(tr, x); }); return `The hidden spirit ${m[2] ? 'can hardly emerge' : `is ${m[1] ? 'not usable' : 'usable'}`} (${v.join(' · ')})`; }],
	[/^← ?(\d)爻 ([子丑寅卯辰巳午未申酉戌亥])([木火土金水])? ?动$/, (m)=>`← Line ${m[1]} ${BRANCH_PY[m[2]]}${m[3] ? ` ${ELEM5_EN[m[3]]}` : ''} moving`],
	[/^← ?(\d)爻纳干 ([甲乙丙丁戊己庚辛壬癸])$/, (m)=>`← Line ${m[1]}, stem ${STEM_PY[m[2]]}`],
	[/^← ?(内卦|外卦|内外皆) ([乾坎艮震巽离坤兑])$/, (m)=>`← ${({ 内卦: 'inner trigram', 外卦: 'outer trigram', 内外皆: 'both trigrams' })[m[1]]} ${GUA8_PY[m[2]]}`],
	[/^(\d)爻克(\d)爻 → (.+)$/, (m, tr)=>`Line ${m[1]} controls Line ${m[2]} → ${need(tr, m[3])}`],
	[/^占(雨|晴)·(\d)爻旺 → (.+)$/, (m, tr)=>`Asking for ${m[1] === '雨' ? 'rain' : 'clear weather'}, Line ${m[2]} strong → ${need(tr, m[3])}`],
	[/^([乾坎艮震巽离坤兑]) → (.+)$/, (m, tr)=>`${GUA8_PY[m[1]]} → ${({ 雷: 'thunder', 雨: 'rain', 风: 'wind', 晴: 'clear', 阴: 'overcast' })[m[2]] || need(tr, m[2])}`],
	[/^\(([子丑寅卯辰巳午未申酉戌亥])([木火土金水])\) 不上卦$/, (m)=>`(${BRANCH_PY[m[1]]} ${ELEM5_EN[m[2]]}) not in the hexagram`],
	[/^月令([旺相休囚死—])((?: \/ .+)?)$/, (m, tr)=>`month: ${m[1] === '—' ? '—' : WXQ_EN[m[1]]}${m[2].split(' / ').filter(Boolean).map((x)=>` / ${need(tr, x)}`).join('')}`],
	[/^(月令.+?)　\(新派旺衰量化为代表性框架,各家细则不一\)$/, (m, tr)=>`${need(tr, m[1])} (a representative scheme of modern scoring; details differ between teachers)`],
	[/^(.{2}[木火土金水])\(([木火土金水])\)$/, (m, tr)=>`${need(tr, m[1])} (${ELEM5_EN[m[2]]})`],
	[/^([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])([木火土金水])$/, (m)=>`${STEM_PY[m[1]]}-${BRANCH_PY[m[2]]} ${ELEM5_EN[m[3]]}`, ['guazhan']],
	// 六爻天时占法 / 古法进阶:取象与依据
	[/^([乾坎艮震巽离坤兑])主(.+)$/, (m, tr)=>`${GUA8_PY[m[1]]}: ${LY_SKY[m[2]] || need(tr, m[2])}`, ['guazhan']],
	[/^([甲乙丙丁戊己庚辛壬癸])主(.+)$/, (m, tr)=>`${STEM_PY[m[1]]}: ${LY_SKY[m[2]] || need(tr, m[2])}`, ['guazhan']],
	[/^([子丑寅卯辰巳午未申酉戌亥])主(.+)$/, (m, tr)=>`${BRANCH_PY[m[1]]}: ${LY_SKY[m[2]] || need(tr, m[2])}`, ['guazhan']],
	[/^(父母|兄弟|子孙|妻财|官鬼|[木火土金水]爻)动主(.+)$/, (m, tr)=>`a moving ${LQ6_EN[m[1]] || ELEM5_EN[m[1][0]]} line: ${LY_SKY[m[2]] || need(tr, m[2])}`, ['guazhan']],
	[/^占(雨|晴)·(\d)爻(旺|无气) → (.+)$/, (m, tr)=>`Asking for ${m[1] === '雨' ? 'rain' : 'clear weather'}, Line ${m[2]} ${m[3] === '旺' ? 'strong' : 'weak'} → ${LY_SKY[m[4]] || need(tr, m[4])}`],
	[/^(\d)爻([生克冲合])(\d)爻 → (.+)$/, (m, tr)=>`Line ${m[1]} ${({ 生: 'generates', 克: 'controls', 冲: 'clashes with', 合: 'combines with' })[m[2]]} Line ${m[3]} → ${need(tr, m[4])}`],
	[/^(青龙|朱雀|勾陈|螣蛇|白虎|玄武)(临[水火土木]爻?动|临亥子动|飞入土爻发|遇卯辰动|入火动|值木爻动) → (.+)$/, (m, tr)=>{ const e = m[2].match(/[水火土木]/); const g = TY_GOD12[m[1]]; const w = m[2] === '遇卯辰动' ? 'on a moving Mao or Chen line' : (m[2] === '临亥子动' ? 'on a moving Hai or Zi line' : `on a moving ${ELEM5_EN[e[0]]} line`); return `${g} ${w} → ${LY_SKY[m[3]] || need(tr, m[3])}`; }],
	[/^独发变([乾坎艮震巽离坤兑]) → (.+)$/, (m, tr)=>`a single moving line changes to ${GUA8_PY[m[1]]} → ${LY_SKY[m[2]] || need(tr, m[2])}`],
	[/^← ?本\/变卦含 ([乾坎艮震巽离坤兑])、([乾坎艮震巽离坤兑])$/, (m)=>`← the original or changed hexagram contains ${GUA8_PY[m[1]]} and ${GUA8_PY[m[2]]}`],
	[/^← ?(世|应) ([子丑寅卯辰巳午未申酉戌亥])([木火土金水])(?: 克(世|应|日辰)(?: ([子丑寅卯辰巳午未申酉戌亥])([木火土金水])?)?)?$/, (m)=>`← ${SY_EN[m[1]]} ${BRANCH_PY[m[2]]} ${ELEM5_EN[m[3]]}${m[4] ? ` controls ${SY_EN[m[4]] || 'the day branch'}${m[5] ? ` ${BRANCH_PY[m[5]]}${m[6] ? ` ${ELEM5_EN[m[6]]}` : ''}` : ''}` : ''}`],
	[/^← ?(\d)爻 ([子丑寅卯辰巳午未申酉戌亥])([木火土金水]) 动(生|克)世(?:\(([子丑寅卯辰巳午未申酉戌亥])([木火土金水])\))?$/, (m)=>`← moving Line ${m[1]} ${BRANCH_PY[m[2]]} ${ELEM5_EN[m[3]]} ${m[4] === '生' ? 'generates' : 'controls'} Shi${m[5] ? ` (${BRANCH_PY[m[5]]} ${ELEM5_EN[m[6]]})` : ''}`],
	[/^← ?(\d)爻 (青龙|朱雀|勾陈|螣蛇|白虎|玄武)·(纳干 )?(.+?)( 动)?$/, (m, tr)=>`← Line ${m[1]}, ${TY_GOD12[m[2]]} · ${m[3] ? 'stem ' : ''}${STEM_PY[m[4]] || BRANCH_PY[m[4]] || ELEM5_EN[m[4]] || (/^[子丑寅卯辰巳午未申酉戌亥][木火土金水]$/.test(m[4]) ? `${BRANCH_PY[m[4][0]]} ${ELEM5_EN[m[4][1]]}` : need(tr, m[4]))}${m[5] ? ', moving' : ''}`],
	[/^← ?(\d)爻 (父母|兄弟|子孙|妻财|官鬼) 动$/, (m)=>`← Line ${m[1]} ${LQ6_EN[m[2]]}, moving`],
	[/^← ?(\d)爻动(\(空\/破,作无气\))?$/, (m)=>`← Line ${m[1]} moving${m[2] ? ' (void or broken, so treated as weak)' : ''}`],
	[/^← ?仅 (\d) 爻独发,变卦外卦 ([乾坎艮震巽离坤兑])$/, (m)=>`← only Line ${m[1]} moves; the changed outer trigram is ${GUA8_PY[m[2]]}`],
	[/^← ?内 ([乾坎艮震巽离坤兑]) 外 ([乾坎艮震巽离坤兑])$/, (m)=>`← inner ${GUA8_PY[m[1]]}, outer ${GUA8_PY[m[2]]}`],
	[/^← ?六爻皆阴,(有动爻|静)$/, (m)=>`← all six lines yin, ${m[1] === '静' ? 'still' : 'with moving lines'}`],
	[/^← ?含([乾坎艮震巽离坤兑])(?:\/([乾坎艮震巽离坤兑]))?卦(且有动爻)?$/, (m)=>`← contains ${GUA8_PY[m[1]]}${m[2] ? ` or ${GUA8_PY[m[2]]}` : ''}${m[3] ? ' and has moving lines' : ''}`],
	[/^← ?世纳([壬庚])、应纳([丙乙])$/, (m)=>`← Shi carries ${STEM_PY[m[1]]}, Ying carries ${STEM_PY[m[2]]}`],
	[/^← ?(.+)$/, (m, tr)=>`← ${need(tr, m[1])}`, ['guazhan']],
	[/^([乾坎艮震巽离坤兑])变([乾坎艮震巽离坤兑]) → (.+)$/, (m, tr)=>`${GUA8_PY[m[1]]} changes to ${GUA8_PY[m[2]]} → ${LY_SKY[m[3]] || need(tr, m[3])}`],
	[/^([乾坎艮震巽离坤兑])\(内\)配([乾坎艮震巽离坤兑])\(外\) → (.+)$/, (m, tr)=>`inner ${GUA8_PY[m[1]]} with outer ${GUA8_PY[m[2]]} → ${LY_SKY[m[3]] || need(tr, m[3])}`],
	[/^1一世·.+ → 2二世·/, (m, tr)=>{ const v = m.input.split(' → ').map((x)=>x.match(/^(\d+)([^·]+)·(.+)$/)); return v.every(Boolean) ? v.map((x)=>`${x[1]}. ${need(tr, x[2])}: ${need(tr, x[3])}`).join(' → ') : undefined; }],
	[/^之卦[:：]((?:\d爻[^、]+、?)+)$/, (m)=>{ const v = m[1].split('、').map((x)=>x.match(/^(\d)爻(.)\(之卦(内|外)·主(财|生死)\)$/)); return v.every(Boolean) ? `Changed hexagram: ${v.map((x)=>`Line ${x[1]} ${BRANCH_PY[x[2]]} (${x[3] === '内' ? 'inner, wealth' : 'outer, life and death'})`).join(', ')}` : undefined; }],
	[/^流年\((阳世顺行|阴世逆行)\)[:：](.+?)…?$/, (m)=>{ const v = m[2].split('、').map((x)=>x.match(/^(\d+)年(.)$/)); return v.every(Boolean) ? `Yearly cycle (${m[1] === '阳世顺行' ? 'yang Shi, forward' : 'yin Shi, backward'}): ${v.map((x)=>`Year ${x[1]} ${BRANCH_PY[x[2]]}`).join(', ')}…` : undefined; }],
	[/^\d爻(?:过去|当位|未来)(?:、\d爻(?:过去|当位|未来))+$/, (m)=>m[0].split('、').map((x)=>`Line ${x[0]} ${({ 过去: 'past', 当位: 'present', 未来: 'future' })[x.slice(2)]}`).join(', ')],
	[/^卦身(.)\((.)\)生(.) → (.+)$/, (m)=>{ const v = m[4].split('、').map((x)=>x.match(/^第(\d)爻(父母|兄弟|子孙|妻财|官鬼)(?:\((.+?)\))?$/)); return v.every(Boolean) ? `Hexagram Body ${BRANCH_PY[m[1]]} (${ELEM5_EN[m[2]]}) generates ${ELEM5_EN[m[3]]} → ${v.map((x)=>`Line ${x[1]} ${LQ6_EN[x[2]]}${x[3] ? ` (${TY_GOD12[x[3]]})` : ''}`).join(', ')}` : undefined; }],
	[/^(四卦[灭没]例)(?:[:：](.+?))?(?:\(([春夏秋冬])\))?$/, (m)=>`${m[1][2] === '灭' ? 'Four “extinction” hexagrams' : 'Four “sinking” hexagrams'}${m[2] ? `: ${m[2] === '诸事不吉' ? 'nothing goes well' : 'inauspicious unless a lucky spirit helps'}` : ''}${m[3] ? ` (${({ 春: 'spring', 夏: 'summer', 秋: 'autumn', 冬: 'winter' })[m[3]]})` : ''}`],
	[/^(-?\d+-\d+-\d+)，(\d+)日$/, (m)=>`${m[1]} (${m[2]} days ago)`],
	[/^(-?\d+-\d+-\d+) (\d{1,2})时$/, (m)=>`${m[1]}, ${m[2].padStart(2, '0')}h`],
	[/^(?:依据：)?(?:法[一二]：)?(?:日支临日干|日干临日支|日支克日干|日干克日支)（.+$|^三传.+尽入四课上神，事在目前$|^地盘申 -> 天盘.$/, (m, tr)=>lrGen(m[0], tr), LR_PAGES],
	[/^(依据[:：])?([^：:；]{1,14}[:：].+)$/, (m, tr)=>{ const l = m[2].split('；'); if(!l.some((x)=>HAS_OWN.call(LR_LABEL, x.split(/[:：]/)[0]))){ return undefined; } const v = l.map((x)=>lrGen(x, tr)); return `${m[1] ? 'Grounds: ' : ''}${v.join('; ')}`; }, LR_PAGES],
	// 六壬盘悬停说明:「子——沐浴，失礼。」
	[/^([子丑寅卯辰巳午未申酉戌亥])——(.+?)。?$/, (m, tr)=>`${BRANCH_PY[m[1]]}: ${need(tr, m[2])}${/\.$/.test(m[2]) ? '' : '.'}`],
	// 只有一两个汉字的拼接式:取值限死,免得吃掉同形的整词(「寿主星」「日出日落」「化解方案」)
	[/^([一二三四五六七八九1-9])([白黑碧绿黄赤紫])?星$/, (m, tr)=>`Star ${cnNum(m[1]) || m[1]}${m[2] ? ` (${need(tr, m[2])})` : ''}`, ['fengshui']],
	[/^（([一二三四五六七八九1-9])星）$/, (m)=>` (Star ${cnNum(m[1]) || m[1]})`, ['fengshui']],
	[/^([初二三四五上六1-6](?:[、,][初二三四五上六1-6])*)爻$/, (m)=>`Line${/[、,]/.test(m[1]) ? 's' : ''} ${m[1].split(/[、,]/).map((x)=>({ 初: 1, 上: 6 }[x] || cnNum(x) || x)).join(', ')}`],
	[/^每宫(\d+)年$/, '$1 yr per palace', ['taiyi', 'sanshiunited']],
	[/^([日月火水木金土])曜$/, (m)=>({ 日: 'Sunday', 月: 'Monday', 火: 'Tuesday', 水: 'Wednesday', 木: 'Thursday', 金: 'Friday', 土: 'Saturday' }[m[1]]), ['dongya']],
	[/^([休生伤杜景死惊开驚開傷])门$/, (m, tr)=>need(tr, `${m[1]}门`), ['dunjia']],
	[/^([主客])宫([休生伤杜景死惊开])门$/, (m, tr)=>`${m[1] === '主' ? 'Host' : 'Guest'} palace: ${need(tr, `${m[2]}门`)}`],
	[/^([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥艮坤乾巽]{1,2})向([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥艮坤乾巽]{1,2})$/, (m, tr)=>`${need(tr, m[1])} facing ${need(tr, m[2])}`, ['fengshui']],
	[/^([初中末])传([子丑寅卯辰巳午未申酉戌亥])?$/, (m)=>`${{ 初: 'Initial', 中: 'Middle', 末: 'Final' }[m[1]]} transmission${m[2] ? ` ${BRANCH_PY[m[2]]}` : ''}`],
	[/^甥([一二三四])$/, (m)=>`Niece ${cnNum(m[1])}`],
	[/^(\d+)分(\d+)秒$/, '$1 min $2 s'],
	[/^（重([一二三四五六七八九1-9])）$/, (m)=>` (double ${cnNum(m[1]) || m[1]})`, ['fengshui']],
	[/^(对|倒|约):(.+)$/, (m, tr)=>`${{ 对: 'Opposite', 倒: 'Inverse', 约: 'Yoruba' }[m[1]]}: ${need(tr, m[2])}`, ['cnyibu', 'geomancy']],
	[/^([A-Za-z一-鿿]{1,6}（[^）]*）|官鬼|父母|兄弟|妻财|子孙|[木火土金水])(动)?主(.{1,12})$/, (m, tr)=>`${need(tr, m[1])}${m[2] ? ' moves' : ''}: ${need(tr, m[3])}`, ['guazhan']],
	[/^← ?(.+)$/, (m, tr)=>`← ${need(tr, m[1])}`],
	[/^余 (\d+)$/, 'remainder $1'],
	// 印占瑜伽的成立条件(宫号为数字)
	[/^(.+)在([\d、]+)宫$/, (m, tr)=>`${need(tr, m[1])} in house ${m[2].replace(/、/g, ', ')}`, ['indiachart']],
	[/^([\d、]+)宫(恰有|至少有|各恰有|各至少有)(\d+)星$/, (m, tr)=>`${need(tr, m[2])} ${m[3]} planets in house ${m[1].replace(/、/g, ', ')}`, ['indiachart']],
	[/^(.+)在(.+)座$/, (m, tr)=>`${need(tr, m[1])} in ${need(tr, m[2])}`, ['indiachart']],
	[/^(.+)与(.+)同座$/, (m, tr)=>`${need(tr, m[1])} in the same sign as ${need(tr, m[2])}`, ['indiachart']],
	[/^(.+)入旺$/, (m, tr)=>`${need(tr, m[1])} exalted`, ['indiachart']],
	[/^七曜不入([\d、]+)宫?$/, (m)=>`none of the seven planets in house ${m[1].replace(/、/g, ', ')}`, ['indiachart']],
	[/^七曜共占(\d+)座$/, 'the seven planets occupy $1 signs', ['indiachart']],
	// 六爻天时:纳干化合 → 天气、刑冲克合勾选、三刑六冲爻位、本变卦所含经卦
	[/^([甲乙丙丁戊己庚辛壬癸])([甲乙丙丁戊己庚辛壬癸])化([木火土金水]) → (\S+)$/, (m, tr)=>`${STEM_PY[m[1]]}–${STEM_PY[m[2]]} transform into ${ELEM5_EN[m[3]]} → ${need(tr, m[4])}`, ['guazhan']],
	[/^([旺刑冲克墓空合])([✓—])$/, (m)=>`${LY_CHECK[m[1]]} ${m[2]}`, ['guazhan']],
	[/^\(([子丑寅卯辰巳午未申酉戌亥])([木火土金水])\) 临第(\d)\/(\d)爻$/, (m)=>`(${BRANCH_PY[m[1]]} ${ELEM5_EN[m[2]]}) on lines ${m[3]}/${m[4]}`, ['guazhan']],
	[/^(← )?本卦含 ([乾坎艮震巽离坤兑]),变卦含 ([乾坎艮震巽离坤兑])$/, (m)=>`${m[1] || ''}Original hexagram has ${GUA8_PY[m[2]]}, changed hexagram has ${GUA8_PY[m[3]]}`, ['guazhan']],
	[/^([▾▸]) (占\S+第\S+)\s*$/, (m, tr)=>`${m[1]} ${need(tr, m[2])} `, ['guazhan']],
	[/^(青龙|朱雀|勾陈|螣蛇|白虎|玄武)临([木火土金水])爻动 → (\S+)$/, (m, tr)=>`${need(tr, m[1])} on a moving ${ELEM5_EN[m[2]]} line → ${need(tr, m[3])}`, ['guazhan']],
	// 卦名 + 上下经卦
	[/^(\S{2,4}) ([乾坎艮震巽离坤兑])上([乾坎艮震巽离坤兑])下$/, (m, tr)=>`${need(tr, m[1])} · ${GUA8_PY[m[2]]} above, ${GUA8_PY[m[3]]} below`],
	// 体 / 用经卦(五行)
	[/^([体用])([乾坎艮震巽离坤兑])\(([木火土金水])\)$/, (m)=>`${m[1] === '体' ? 'Body' : 'Function'} ${GUA8_PY[m[2]]} (${ELEM5_EN[m[3]]})`, ['cnyibu', 'guazhan']],
	// 五兆:兆 / 某乡 + 六神
	[/^(兆|[木火土金水]乡)(青龙|朱雀|勾陈|螣蛇|腾蛇|白虎|玄武)$/, (m, tr)=>`${m[1] === '兆' ? 'Omen' : `${ELEM5_EN[m[1][0]]} Xiang`}: ${need(tr, m[2])}`, ['cnyibu']],
	[/^((?:兆|[木火土金水]乡)\S{2})；(.+)$/, (m, tr)=>`${need(tr, m[1])}; ${need(tr, m[2])}`, ['cnyibu']],
	[/^(甲[子戌申午辰寅])旬中无([子丑寅卯辰巳午未申酉戌亥])([子丑寅卯辰巳午未申酉戌亥])，(?:纯([木金])|([木火土金水])([木火土金水])各半)(?:为)?空亡。$/, (m)=>`The ${gz2(m[1])} Xun has no ${BRANCH_PY[m[2]]} or ${BRANCH_PY[m[3]]}: ${m[4] ? `${ELEM5_EN[m[4]]} is wholly void` : `${ELEM5_EN[m[5]]} and ${ELEM5_EN[m[6]]} are each half void`}.`],
	[/^([子丑寅卯辰巳午未申酉戌亥])、([子丑寅卯辰巳午未申酉戌亥])[\s　]+(甲\S旬中无.+)$/, (m, tr)=>`${BRANCH_PY[m[1]]}, ${BRANCH_PY[m[2]]}. ${need(tr, m[3])}`],
	// 荆诀:某分:若干算,余几
	[/^([上中下])分：(\d+)算，余([一二三四])$/, (m)=>`${{ 上: 'Upper', 中: 'Middle', 下: 'Lower' }[m[1]]} share: ${m[2]} counters, remainder ${cnNum(m[3])}`],
	// 神数常用标记:一串「名:是 / 否」
	[/^(?:(?:克妻|过房|填房|贵子|孤|泰|否)：[是否](?:；|$)){2,}$/, (m)=>m[0].split('；').map((x)=>{ const i = x.lastIndexOf('：'); return `${SHAO_MARK[x.slice(0, i)]}: ${x.slice(i + 1) === '是' ? 'yes' : 'no'}`; }).join('; '), ['shusuan', 'cnyibu']],
	// Balbillus 子限铺法:下拉里一行放得下的短写法(细则在同页说明里)
	[/^一轮（各子限 = 该星上一层时长 ÷ 12,不填满父期）$/, ()=>'One Round (Each = Parent Span ÷ 12)', ['direction']],
	// 推运:起始星 + 星
	[/^起始星 (\S+)$/, (m, tr)=>(HAS_OWN.call(GRAHA_EN, m[1]) && m[1] !== '命' ? `Starting planet ${GRAHA_EN[m[1]]}` : undefined), ['direction']],
	// 世俗:元素计数一行
	[/^([火土风水])象（火(\d+)·土(\d+)·风(\d+)·水(\d+)[)）]$/, (m)=>`${ELEM4_EN[m[1]]} (Fire ${m[2]} · Earth ${m[3]} · Air ${m[4]} · Water ${m[5]})`, ['mundane']],
	[/^星座聚集[:：]\s*(.+)$/, (m, tr)=>{ const l = m[1].split('、').map((x)=>{ const g = x.match(/^(.+?)(?:座)?×(\d+)[(（](.+)[)）]$/); const n = g && tr(`${g[1]}座`); return g && ok(n) && TAROT_SIGN_BRIEF[g[3]] ? `${n} ×${g[2]} (${TAROT_SIGN_BRIEF[g[3]]})` : undefined; }); return l.every(ok) ? `Sign clusters: ${l.join(', ')}` : undefined; }, ['tarot']],
	[/^行星主题线[:：]\s*(.+)$/, (m, tr)=>{
		const one = m[1].split('、').map((x)=>{ const p = x.match(/^(\S+)×(\d+)[(（](.+)[)）]$/); return p && TAROT_PLANET_THEME[p[3]] ? `${TAROT_PLANET[p[1]] || need(tr, p[1])} ×${p[2]} (${TAROT_PLANET_THEME[p[3]]})` : null; });
		return one.indexOf(null) >= 0 ? undefined : `Planetary themes: ${one.join('; ')}`;
	}, ['tarot']],
	[/^([乾坎艮震巽离坤兑])上([乾坎艮震巽离坤兑])下$/, (m)=>`${GUA8_PY[m[1]]} above, ${GUA8_PY[m[2]]} below`],
	[/^命在([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`Life Palace in ${BRANCH_PY[m[1]]}`, ['shusuan']],
	// 时间选择器的分钟(「N 分」在评分处是分数,只在这个栏位里按分钟译)
	[/^([0-5]?\d)分$/, (m)=>`${m[1]} min`, ['dtminute']],
	[/^第(\d+)卦，(\S{1,2})卦，(.+)$/, (m, tr)=>`Hexagram ${m[1]}, ${GUA8_PY[m[2]] || need(tr, m[2])}: ${need(tr, m[3])}`, ['guazhan']],
	[/^同 Piṇḍāyu 施减(\(默认\))?$/, (m)=>`Same reductions as Piṇḍāyu${m[1] ? ' (default)' : ''}`],
	// 太乙断法:两三条「某神與某神同宮」连写成一串,逐条译
	[/^(?:(?:君基|臣基|民基|五福|天乙|地乙|值符)與[^。]{1,4}同宮，.+。){2,}$/, (m, tr)=>{ const l = m[0].replace(/。$/, '').split(/。(?=(?:君基|臣基|民基|五福|天乙|地乙|值符)與[^。]{1,4}同宮，)/).map((x)=>tr(`${x}。`)); return l.length > 1 && l.every(ok) ? l.join(' ') : undefined; }, ['taiyi']],
	[/^大限太乙临(.)\(每宫(\d+)年\)·小限文昌临(.)\(每宫(\d+)年\)$/, (m)=>{ const at = (x)=>BRANCH_PY[x] || GUA8_PY[x]; return at(m[1]) && at(m[3]) ? `Major limit: Tai Yi at ${at(m[1])} (${m[2]} years per palace) · Minor limit: Wen Chang at ${at(m[3])} (${m[4]} year${m[4] === '1' ? '' : 's'} per palace)` : undefined; }, ['taiyi', 'sanshiunited']],
	[/^(.)宫（数(\d+)）$/, (m)=>{ const g = GUA8_PY[m[1]] || BRANCH_PY[m[1]] || (m[1] === '中' ? 'Center' : ''); return g ? `${g} Palace (number ${m[2]})` : undefined; }, ['taiyi', 'sanshiunited']],
	// 太乙引擎行(原文繁体):局式、纪元、三算断语、命盘十二宫与行限
	[/^([阴陰阳陽])遁([一二三]?百?[一二三四五六七八九十零]{0,4})局$/, (m)=>{ const h = m[2].match(/^([一二三])百(?:零([一二三四五六七八九])|([一二三四五六七八九十]+))?$/); const n = h ? cnNum(h[1]) * 100 + (h[2] ? cnNum(h[2]) : h[3] ? cnNum(h[3].replace(/^一十/, '十')) : 0) : cnNum(m[2]); return n > 0 ? `${/[阴陰]/.test(m[1]) ? 'Yin' : 'Yang'} Dun Ju ${n}` : undefined; }],
	[/^局[数數](\d+)$/, (m)=>`Ju ${m[1]}`, ['taiyi']],
	[/^[积積]([年月日时時分])[数數](\d+)$/, (m)=>`accumulated ${({ 年: 'years', 月: 'months', 日: 'days', 分: 'minutes' })[m[1]] || 'hours'} ${m[2]}`, ['taiyi']],
	[/^第([一二三四五六])[纪紀](?:第([一二三四五六]))?([甲丙戊庚壬])子元$/, (m)=>`Ji ${cnNum(m[1])}${m[2] ? ` · Yuan ${cnNum(m[2])}` : ''} · ${STEM_PY[m[3]]} Zi Yuan`, ['taiyi']],
	[/^(\d{1,4})年(\d{1,2})月(\d{1,2})日(\d{1,2})[时時](\d{1,2})分$/, (m)=>`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')} ${m[4].padStart(2, '0')}:${m[5].padStart(2, '0')}`, ['taiyi']],
	[/^([^；]+)；([^；]+(?:；[^；]+)*)$/, (m, tr)=>{ const l = m[0].split('；').map((x)=>(/^\d+$/.test(x) ? x : tr(x))); return l.every(ok) ? l.join('; ') : undefined; }, ['taiyi']],
	[/^([一-鿿]{1,2})([䷀-䷿])$/, (m, tr)=>{ const g = HEX_PY[m[1]] || HEX_PY[Array.from(m[1]).map((c)=>({ 兌: '兑', 蠱: '蛊', 渙: '涣', 節: '节', 離: '离', 漸: '渐', 豐: '丰', 損: '损', 頤: '颐', 賁: '贲', 剝: '剥', 復: '复', 臨: '临', 觀: '观', 師: '师', 訟: '讼', 謙: '谦', 隨: '随', 晉: '晋', 恆: '恒', 遯: '遁', 無: '无', 過: '过', 濟: '济' })[c] || c).join('')] || tr(m[1]); return ok(g) ? `${g} ${m[2]}` : undefined; }],
	[/^[子丑寅卯辰巳午未申酉戌亥](?:命[宮宫]|兄弟|妻妾|子[孫孙]|[財财]帛|田宅|官[祿禄]|奴[僕仆]|疾厄|福德|相貌|父母)(?:、[子丑寅卯辰巳午未申酉戌亥][一-鿿]{2}){11}$/, (m, tr)=>{ const l = m[0].split('、').map((x)=>{ const r = tr(x.slice(1)); return ok(r) ? `${BRANCH_PY[x[0]]} ${r}` : undefined; }); return l.every(ok) ? l.join(', ') : undefined; }, ['taiyi']],
	[/^\d+-\d+：[子丑寅卯辰巳午未申酉戌亥](?:、\d+-\d+：[子丑寅卯辰巳午未申酉戌亥])+$/, (m)=>m[0].split('、').map((x)=>{ const [a, b] = x.split('：'); return `${a}: ${BRANCH_PY[b]}`; }).join(', ')],
	[/^([主客][大參]將|始擊|文昌)挾太乙$/, (m, tr)=>`${need(tr, m[1])} flanks Tai Yi`, ['taiyi']],
	[/^([一-鿿]{1,3})·([时日])干宫（([乾坎艮震巽离坤兑中])(\d)）：$/, (m, tr)=>{ const r = tr(m[1]); return ok(r) ? `${r} · ${m[2] === '时' ? 'Hour' : 'Day'} Stem palace (${GUA8_PY[m[3]] || 'Center'} ${m[4]}): ` : undefined; }, ['dunjia']],
	// 五兆「木乡见火·被扶；火乡见土·被扶」
	[/^([木火土金水])乡见([木火土金水])(?:·([被一-鿿]{1,3}))?$/, (m, tr)=>{ const r = m[3] ? tr(m[3]) : ''; return m[3] && !ok(r) ? undefined : `${ELEM5_EN[m[1]]} Xiang meets ${ELEM5_EN[m[2]]}${r ? ` · ${r}` : ''}`; }],
	[/^[木火土金水]乡见[^；]+(?:；[木火土金水]乡见[^；]+)+$/, (m, tr)=>{ const l = m[0].split('；').map((x)=>tr(x)); return l.every(ok) ? l.join('; ') : undefined; }],
	// 六壬课式提要 / 五兆神煞行 / 小成图
	[/^([甲乙丙丁戊己庚辛壬癸空][子丑寅卯辰巳午未申酉戌亥])(?: \/ ([甲乙丙丁戊己庚辛壬癸空][子丑寅卯辰巳午未申酉戌亥]))+$/, (m)=>m[0].split(' / ').map((x)=>(x[0] === '空' ? `${BRANCH_PY[x[1]]} (void)` : `${STEM_PY[x[0]]} ${BRANCH_PY[x[1]]}`)).join(' / ')],
	[/^当前课式：(.+)$/, (m, tr)=>{ const l = m[1].split('；').map((x)=>tr(x)); return l.every(ok) ? `This cast: ${l.join('; ')}` : undefined; }],
	[/^三传：((?:[甲乙丙丁戊己庚辛壬癸空][子丑寅卯辰巳午未申酉戌亥])(?: \/ .+)?)$/, (m, tr)=>{ const r = tr(m[1]); return ok(r) ? `Three Transmissions: ${r}` : undefined; }],
	[/^年([子丑寅卯辰巳午未申酉戌亥])；月([子丑寅卯辰巳午未申酉戌亥])；日([子丑寅卯辰巳午未申酉戌亥])；时([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`Year ${BRANCH_PY[m[1]]}; Month ${BRANCH_PY[m[2]]}; Day ${BRANCH_PY[m[3]]}; Hour ${BRANCH_PY[m[4]]}`],
	// 奇门格局清单「• 格名：释文」
	[/^• ([一-鿿]{2,10})：(.+)$/, (m, tr)=>{ const n = tr(m[1]); const d = tr(m[2]); return ok(n) && ok(d) ? `• ${n}: ${d}` : undefined; }, ['dunjia']],
	[/^(\d)宫([乾坎艮震巽离坤兑])\((东北|西北|东南|西南|[东南西北])·(.+?)\) · 宫主(.+)$/, (m, tr)=>{ const l = [tr(m[4]), tr(m[5])]; return l.every(ok) ? `Palace ${m[1]} ${GUA8_PY[m[2]]} (${DIR_EN8[m[3]]} · ${l[0]}) · governs ${l[1]}` : undefined; }, ['cnyibu']],
	[/^([一-鿿]{4,5})\(([+-]\d+)\)$/, (m, tr)=>{ const r = tr(m[1]); return ok(r) ? `${r} (${m[2]})` : undefined; }, ['cnyibu']],
	// 六爻断诀:「第6爻妻财动泄子孙气」「第3爻官鬼,动爻父母/兄弟生之」
	[/^第(\d)爻(父母|兄弟|妻财|官鬼|子孙)动泄(父母|兄弟|妻财|官鬼|子孙)气$/, (m, tr)=>`Line ${m[1]}: moving ${need(tr, m[2])} drains ${need(tr, m[3])}`],
	[/^第(\d)爻(父母|兄弟|妻财|官鬼|子孙),动爻(.+)生之$/, (m, tr)=>{ const l = m[3].split('/').map((x)=>tr(x)); return l.every(ok) ? `Line ${m[1]} ${need(tr, m[2])}, generated by moving ${l.join(' / ')}` : undefined; }],
	[/^第(\d)爻(父母|兄弟|妻财|官鬼|子孙)被日([冲害]):(.+)$/, (m, tr)=>{ const d = tr(m[4]); return ok(d) ? `Line ${m[1]} ${need(tr, m[2])} ${m[3] === '冲' ? 'clashed' : 'harmed'} by the day: ${d}` : undefined; }],
	// 塔罗(马赛数字度)
	[/^第(\d+)度·(.+)\(危险:(.+)\)$/, (m, tr)=>{ const a = tr(m[2]); const b = tr(m[3]); return ok(a) && ok(b) ? `Degree ${m[1]} · ${a} (danger: ${b})` : undefined; }],
	// 世俗盘 / 巴比伦
	[/^（火(\d+)·土(\d+)·风(\d+)·水(\d+)）$/, (m)=>` (Fire ${m[1]} · Earth ${m[2]} · Air ${m[3]} · Water ${m[4]})`],
	[/^世运恒星命中（(-?\d+) 年岁差校正 · orb ([\d.]+)°）$/, (m)=>`Mundane fixed-star hits (precessed to ${m[1]} · orb ${m[2]}°)`],
	// 姓名是用户数据,只译标题
	[/^姓名[：:]\s*(.+)$/, (m)=>`Name: ${m[1]}`],
	// 中文数字的公历日期:二零二六年十一月四日
	[/^([〇零一二三四五六七八九]{4})年(十[一二]?|[一二三四五六七八九])月(三十一?|二十[一二三四五六七八九]?|十[一二三四五六七八九]?|[一二三四五六七八九])日$/,
		(m)=>isoDate(cnYear(m[1]), cnNum(m[2]), cnNum(m[3]))],
	// 页签条「还有 N 项」;小限上升落本命第 N 宫
	[/^还有\s*(\d+)\s*项$/, '$1 more'],
	// 星盘信息卡的数值短语:误差 0.597(映点 / 围攻)、通过 -60 相位、平行星体 3(赤纬平行组)、落 3 宫
	[/^误差\s*(-?\d+(?:\.\d+)?)$/, 'orb $1'],
	[/^通过\s*(-?\d+(?:\.\d+)?)\s*相位$/, 'via $1° aspect'],
	[/^平行星体\s*(\d+)$/, 'Parallel group $1'],
	[/^落\s*(\d{1,2})\s*宫$/, 'in House $1'],
	[/^(\d+)\s*项$/, (m)=>`${m[1]} ${+m[1] === 1 ? 'item' : 'items'}`],   // 分组标题后的计数「12 项」
	[/^小限上升落本命第\s*(\d+)\s*宫$/, 'Profected Ascendant in natal House $1'],
	// 阿拉伯数字的农历日期:2026年冬月4日 / 农历11月4日
	[/^(-?\d{1,4})年(闰)?(正|冬|腊)月(\d{1,2})日$/, (m)=>(+m[4] >= 1 && +m[4] <= 30 ? `${m[1]}, ${m[2] ? 'Leap ' : ''}${ordinal(LUNAR_MON[m[3]])} Month, Day ${+m[4]}` : undefined)],
	[/^农历\s*(?:(-?\d{1,4})年)?(闰)?(\d{1,2})月(\d{1,2})日$/, (m)=>(+m[3] >= 1 && +m[3] <= 12 && +m[4] >= 1 && +m[4] <= 30
		? `Lunar ${m[1] ? `${m[1]}, ` : ''}${m[2] ? 'Leap ' : ''}${ordinal(+m[3])} Month, Day ${+m[4]}` : undefined)],
	// 公历日期带时:2026年12月12日12时
	[/^(-?\d{1,4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2})时$/, (m)=>{
		const d = isoDate(m[1], m[2], m[3]);
		return d && +m[4] <= 24 ? `${d} ${pad2(m[4])}:00` : undefined;
	}],
	// 出生后 8年1个月20天起运
	[/^出生后\s*(?:(\d+)\s*年)?(?:(\d+)\s*个月)?(?:(\d+)\s*天)?(?:(\d+)\s*小?时)?\s*起运$/, (m)=>{
		const parts = [[m[1], 'yr'], [m[2], 'mo'], [m[3], 'd'], [m[4], 'h']].filter(([n])=>n !== undefined).map(([n, u])=>`${n} ${u}`);
		return parts.length ? `Luck starts ${parts.map((x)=>x.replace(/ /g, '\u00a0')).join(' ')} after birth` : undefined;   // 数字与单位不拆行
	}],
	// 节气等名目 + 后第 N 天(名目能对上才换)
	[/^(.+?)后第\s*(\d+)\s*天$/, (m, tr)=>{
		const nm = tr(m[1]);
		return nm === undefined || nm === null ? undefined : `Day ${m[2]} after ${nm}`;
	}],
	[/^(\d{1,2})\s*年$/, '$1 yr'],   // 三四位数多是纪年(历史年份),保持原样
	[/^(\d{1,3})\s*个月$/, '$1 mo'],
	[/^第?\s*(\d+)\s*宫头$/, 'House $1 cusp'],
	[/^(\d{3,4})\s*年出生$/, 'Born $1'],
	[/^(\d{3,4})\s*年逝世$/, 'Died $1'],
	[/^第\s*(\d+)\s*旬$/, 'Decan $1'],
	[/^(-?\d{1,4})年(\d{1,2})月(\d{1,2})日$/, (m)=>isoDate(m[1], m[2], m[3])],
	[/^(-?\d{1,4})年(\d{1,2})月(\d{1,2})日\s*[—–~-]\s*(-?\d{1,4})年(\d{1,2})月(\d{1,2})日$/, (m)=>{
		const a = isoDate(m[1], m[2], m[3]); const b = isoDate(m[4], m[5], m[6]);
		return a && b ? `${a} – ${b}` : undefined;
	}],
	[/^(\d{1,2})月(\d{1,2})日$/, (m)=>(+m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= MONTH_DAYS[+m[1] - 1] ? `${MON[+m[1] - 1]} ${+m[2]}` : undefined)],
	[/^(-?\d+)度(\d+)分(?:(\d+(?:\.\d+)?)秒)?$/, (m)=>`${m[1]}°${m[2]}′${m[3] ? `${m[3]}″` : ''}`],
	[/^(白羊|金牛|双子|巨蟹|狮子|处女|天秤|天蝎|射手|摩羯|水瓶|双鱼)\s*(\d+)$/, (m)=>`${SIGN[m[1]]} ${m[2]}`],
	[/^(权杖|圣杯|宝剑|星币|钱币)\s*(\d+)$/, (m)=>`${PIP_EN[+m[2]] || m[2]} of ${SUIT[m[1]]}`],
	// 塔罗小牌中文数字(权杖一 = Ace of Wands)与宫廷牌
	[/^(权杖|圣杯|宝剑|星币|钱币)(十|[一二三四五六七八九])$/, (m)=>`${PIP_EN[cnNum(m[2])]} of ${SUIT[m[1]]}`],
	[/^(权杖|圣杯|宝剑|星币|钱币)(公主|王子|侍从|骑士|王后|皇后|国王)$/, (m)=>`${COURT[m[2]]} of ${SUIT[m[1]]}`],
	// 时辰(可带天干):未时 / 癸未时(繁体「時」同)
	[/^([甲乙丙丁戊己庚辛壬癸])?([子丑寅卯辰巳午未申酉戌亥])[时時]$/, (m)=>`${m[1] ? `${STEM_PY[m[1]]} ` : ''}${BRANCH_PY[m[2]]} Hour`],
	[/^(上午|下午)\s*(\d{1,2})(:\d{2})?$/, (m)=>(+m[2] >= 1 && +m[2] <= 12 ? `${m[2]}${m[3] || ''} ${m[1] === '上午' ? 'AM' : 'PM'}` : undefined)],
	[/^([1-6])\s*爻$/, 'Line $1'],
	// 时间步进按钮(带正负号的才算:「+1时」「-1日」「+10年」)
	// 典籍段落菜单:被引 N 次
	[/^被引\s*(\d+)\s*次$/, (m)=>`Cited ${m[1]}×`],
	// 八字五行力量三维小签:得令(旺) / 失令(囚) · 得地(2根) / 不得地 · 得势(1透) / 不得势
	[/^(得|失)令[(（](旺|相|休|囚|死)[)）]$/, (m)=>`${m[1] === '得' ? 'In Season' : 'Out of Season'} (${({ 旺: 'Prosperous', 相: 'Strong', 休: 'Resting', 囚: 'Confined', 死: 'Dead' })[m[2]]})`],
	[/^得地[(（](\d+)根[)）]$/, (m)=>`Rooted (${m[1]} root${m[1] === '1' ? '' : 's'})`],
	[/^得势[(（](\d+)透[)）]$/, (m)=>`Supported (${m[1]} exposed)`],
	[/^不得地$/, 'Not Rooted'],
	[/^不得势$/, 'Not Supported'],
	// 公历纪年:公元前 500 / 公元 1200(可带「年」)
	[/^公元前\s*(\d+)\s*年?$/, '$1 BCE'],
	[/^公元\s*(\d+)\s*年?$/, '$1 CE'],
	// 名单只列一部分:(列前 20 个)
	[/^[(（]列前\s*(\d+)\s*个[)）]$/, '(first $1 shown)'],
	// 日期选择里的公历月份(1月…12月;农历月另有冬月 / 腊月 / 正月等写法,不走这条)
	[/^(1[0-2]|[1-9])月$/, (m)=>`${MON[Number(m[1]) - 1]} (${m[1]})`],
	[/^([+\-−])\s*(\d+)\s*(小时|时|分钟|分|日|天|月|年)$/, (m)=>`${m[1] === '+' ? '+' : '−'}${m[2]}${({ 小时: 'h', 时: 'h', 分钟: 'min', 分: 'min', 日: 'd', 天: 'd', 月: 'mo', 年: 'y' })[m[3]]}`],
	// 中文名 + 空格 + 自带的英文名(「休整 Truce」「火中火 Fire of Fire」):中文一侧译出来就是这个英文、或没有译文时,只留英文,免得显示成「truce Truce」。
	// 中文一侧没有译文时要像个名字才只留英文:英文至少三个字母(「选星盘 A」「慢 L」不是)、中文不以动词 / 否定开头或以虚词结尾
	// (「不含 Pluto」「入 Kakshya」「保存与 AI」「拿原文问 AI」不是名字对照,丢了中文意思就反了或没了)
	[/^([\u3400-\u9fff]{1,6})\s+([A-Z][A-Za-z'’.\-]*(?:\s+(?:of|the|and|[A-Z][A-Za-z'’.\-]*))*)$/, (m, tr)=>{
		const zh = tr(m[1]);
		if(zh !== undefined && zh !== null){ return zh.toLowerCase() === m[2].toLowerCase() ? m[2] : undefined; }
		const nameLike = m[2].replace(/[^A-Za-z]/g, '').length >= 3 && !PAIR_HEAD_VERB.test(m[1]) && !PAIR_TAIL_PARTICLE.test(m[1]);
		return nameLike ? m[2] : undefined;
	}],
	// 名目 + 带号分数(行迟-2、自由光+5):名目能对上才换
	[/^([^\d+\-−]+?)\s*([+\-−]\d+(?:\.\d+)?)$/, (m, tr)=>{
		const nm = tr(m[1]);
		return nm === undefined || nm === null ? undefined : `${nm} ${m[2]}`;
	}],
	// 印占组合(Yoga)判据句:宫主关联 / 落宫 / 同宫 / 换座 / 照射 / 落陷(星名与宫位都对得上才换)
	// 判据条件句可带「或」开头(多条件之一):或 5 宫主在 9 宫 → or lord of H5 in H9
	[/^(或)?(\d+)宫主在角宫$/, (m)=>orLead(m[1], `Lord of H${m[2]} in a kendra`)],
	[/^(或)?(\d+)宫主在(\d+)宫$/, (m)=>orLead(m[1], `Lord of H${m[2]} in H${m[3]}`)],
	[/^(或)?(\d+)宫主照(\d+)宫主$/, (m)=>orLead(m[1], `Lord of H${m[2]} aspects lord of H${m[3]}`)],
	[/^(或)?(\d+)宫主与(\d+)宫主同座$/, (m)=>orLead(m[1], `Lords of H${m[2]} and H${m[3]} in the same sign`)],
	[/^(或)?(.+?)在角宫$/, (m, tr)=>both(tr(m[2]), '', (a)=>orLead(m[1], `${a} in a kendra`))],
	[/^第(\d+)宫主(.+?)与第(\d+)宫主(.+?)(?:发生)?关联$/, (m, tr)=>both(tr(m[2]), tr(m[4]), (a, b)=>`Lord of H${m[1]} (${a}) linked with lord of H${m[3]} (${b})`)],
	[/^第(\d+)宫主(.+?)位于第(\d+)宫$/, (m, tr)=>both(tr(m[2]), '', (a)=>`Lord of H${m[1]} (${a}) in H${m[3]}`)],
	[/^(.+?)位于(太阳|月亮|上升)第(\d+(?:\/\d+)*)宫$/, (m, tr)=>both(tr(m[1]), tr(m[2]), (a, b)=>`${a} in H${m[3]} from ${b}`)],
	[/^(.+?)位于第(\d+)宫$/, (m, tr)=>both(tr(m[1]), '', (a)=>`${a} in H${m[2]}`)],
	[/^(.+?)与(.+?)同宫$/, (m, tr)=>both(tr(m[1]), tr(m[2]), (a, b)=>`${a} conjunct ${b}`)],
	[/^(.+?)与(.+?)星座交换$/, (m, tr)=>both(tr(m[1]), tr(m[2]), (a, b)=>`${a}–${b} sign exchange`)],
	[/^(.+?)与(.+?)关联$/, (m, tr)=>both(tr(m[1]), tr(m[2]), (a, b)=>`${a} linked with ${b}`)],
	[/^(.+?)受(.+?)照射$/, (m, tr)=>both(tr(m[1]), tr(m[2]), (a, b)=>`${a} aspected by ${b}`)],
	[/^(.+?)在(.+?)落陷$/, (m, tr)=>both(tr(m[1]), tr(m[2]), (a, b)=>`${a} debilitated in ${b}`)],
	[/^(太阳|月亮)第(\d+(?:\/\d+)*)宫有(.+)$/, (m, tr)=>both(tr(m[1]), tr(m[3]), (a, b)=>`${b} in H${m[2]} from ${a}`)],
	[/^状态为(.+)$/, (m, tr)=>both(tr(m[1]), '', (a)=>`dignity: ${a}`)],
	// 天象馆宿区间标签:觜宿区间 → Zi Sector
	[/^(.)宿区间$/, (m)=>(HAS_OWN.call(XIU_PY, m[1]) ? `${XIU_PY[m[1]]} Sector` : undefined)],
	// 六壬:干支相克 / 相临、三传连写
	[/^([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥])(克|临)([甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`${GZ_PY(m[1])} ${m[2] === '克' ? 'controls' : 'over'} ${GZ_PY(m[3])}`, ['liureng', 'sanshiunited']],
	[/^[子丑寅卯辰巳午未申酉戌亥](?:→[子丑寅卯辰巳午未申酉戌亥])+$/, (m)=>m[0].split('→').map((c)=>BRANCH_PY[c]).join('→'), ['liureng', 'sanshiunited']],
	// 毕法「空空如也事休追」「合中犯杀蜜中砒」的依据
	[/^三传([子丑寅卯辰巳午未申酉戌亥](?:、[子丑寅卯辰巳午未申酉戌亥])*)全值旬空$/, (m)=>`All Three Transmissions (${m[1].split('、').map((c)=>BRANCH_PY[c]).join(', ')}) fall in Xun Kong (Void)`, ['liureng', 'sanshiunited']],
	[/^三合局而干支上([子丑寅卯辰巳午未申酉戌亥](?:、[子丑寅卯辰巳午未申酉戌亥])*)犯刑\/冲\/害（合中犯杀，蜜中砒）$/, (m)=>`A Three Harmony Frame, yet ${m[1].split('、').map((c)=>BRANCH_PY[c]).join(', ')} over the stem and branch strike it by punishment / clash / harm (a killer within harmony: arsenic in honey)`, ['liureng', 'sanshiunited']],
	// 毕法「制鬼之位乃良医」的依据(其余各条的依据都有整句对照,这一条漏了)
	[/^课中([子丑寅卯辰巳午未申酉戌亥](?:、[子丑寅卯辰巳午未申酉戌亥])*)能制日鬼（制鬼之位为良医）$/, (m)=>`In the lessons, ${m[1].split('、').map((c)=>BRANCH_PY[c]).join(', ')} can control the Day Ghost (what controls the ghost is the good doctor)`, ['liureng', 'sanshiunited']],
	[/^三传([子丑寅卯辰巳午未申酉戌亥](?:→[子丑寅卯辰巳午未申酉戌亥])+)尽入四课上神$/, (m)=>`Three Transmissions ${m[1].split('→').map((c)=>BRANCH_PY[c]).join('→')} all among the Four Prognostications' upper spirits`, ['liureng', 'sanshiunited']],
	// 太乙:主客将与始击的内外宫击、提挟、对;阴阳遁局数;繁体写法的标签按简体再查
	[/^(始击|客大将|客参将|主大将|主参将)(内|外)宫击$/, (m, tr)=>both(tr(m[1]), '', (a)=>`${m[1] === '始击' ? a : `${a} Ji`} (${m[2] === '内' ? 'Inner' : 'Outer'} Palace)`), ['taiyi']],
	[/^(始击|太乙|客大将|客参将|主大将|主参将)与(始击|太乙|客大将|客参将|主大将|主参将)提(始击|太乙|客大将|客参将|主大将|主参将)$/, (m, tr)=>{ const a = tr(m[1]); const b = tr(m[2]); const c = tr(m[3]); return ok(a) && ok(b) && ok(c) ? `${a} and ${b} flank ${c}` : undefined; }, ['taiyi']],
	[/^(始击|客大将|客参将|主大将|主参将)对$/, (m, tr)=>both(tr(m[1]), '', (a)=>`${a} opposite`), ['taiyi']],
	[/^(阴|阳)遁(.+)局$/, (m)=>{ const n = cnNum(m[2]); return n === undefined ? undefined : `${m[1] === '阴' ? 'Yin' : 'Yang'} Dun Ju ${n}`; }, ['taiyi']],
	[/^六合([子丑寅卯辰巳午未申酉戌亥])$/, (m)=>`Liu He ${BRANCH_PY[m[1]]}`, ['taiyi']],
	[/^[\s\S]*[擊內將參驚傷開沒廢陰陽筭與東際會國師帥單宮對於飛關貴龍][\s\S]*$/, (m, tr)=>{ const t = Array.from(m[0]).map((c)=>TAIYI_T2S[c] || c).join(''); return t === m[0] ? undefined : tr(t); }, ['taiyi']],
	// 塔罗:正 / 逆位计数、数字牌 × 张数
	[/^(正位|逆位)(\d+)$/, (m)=>`${m[1] === '正位' ? 'Upright' : 'Reversed'} ${m[2]}`, ['tarot']],
	[/^([一二三四五六七八九十])×(\d+)$/, (m)=>`${TAROT_RANK[m[1]]} ×${m[2]}`, ['tarot']],
	// 易卜:五行旺相休囚死、数 → 卦、干支 = 数
	[/^([木火土金水])(旺|相|休|囚|死)$/, (m)=>`${ELEM5_EN[m[1]]} ${WXQ_EN[m[2]]}`, ['cnyibu']],
	[/^(\d+)→([乾坎艮震巽离坤兑])$/, (m)=>`${m[1]} → ${GUA8_PY[m[2]]}`, ['cnyibu']],
	[/^([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])=(\d+)$/, (m)=>`${STEM_PY[m[1]]} ${BRANCH_PY[m[2]]} = ${m[3]}`, ['cnyibu']],
	// 塔罗:阴阳极性一行(数值与判语分在相邻节点,整行对照);单座制约某座
	[/^极性：阳\(火风\) (\d+) · 阴\(水土\) (\d+) →\s*(.*)$/, (m, tr)=>{ const v = m[3].trim(); const t = v ? tr(v) : ''; return ok(t) ? `Polarity: yang (Fire/Air) ${m[1]} · yin (Water/Earth) ${m[2]} →${t ? ` ${t}` : ''}` : undefined; }, ['tarot']],
	[/^单座制约(.+?)座?$/, (m)=>(HAS_OWN.call(SIGN, m[1]) ? `single-sign constraint: ${SIGN[m[1]]}` : undefined), ['tarot']],
	// 辅盘:木星照耀星数(拆开的一段)
	[/^照耀(\d+)星$/, (m)=>`shines on ${m[1]} planet${m[1] === '1' ? '' : 's'}`, ['auxchart']],
	// 印占:三对法寿数投票、Indu / Varṇada 补充上升的算式、同掌角宫与三分宫
	[/^(?:(\d+(?:\.\d+)?) 年)?（长(\d+)\/中(\d+)\/短(\d+)）$/, (m)=>`${m[1] ? `${m[1]} yrs ` : ''}(long ${m[2]} / medium ${m[3]} / short ${m[4]})`, ['indiachart']],
	[/^Kala和 (\d+) · 第(\d+)座$/, (m)=>`Kala sum ${m[1]} · sign ${m[2]}`, ['indiachart']],
	[/^A(\d+)\/B(\d+) · N(\d+)(?: · V法:(.+))?$/, (m, tr)=>{ const v = m[4] ? (/[\u4e00-\u9fff]/.test(m[4]) ? tr(m[4]) : m[4]) : ''; return ok(v) ? `A${m[1]}/B${m[2]} · N${m[3]}${v ? ` · V method: ${v}` : ''}` : undefined; }, ['indiachart']],
	[/^(.+?)同时掌管角宫\/三分宫：(.+)$/, (m, tr)=>{ const a = tr(m[1]); const b = m[2].replace(/第(\d+)宫/g, 'H$1').replace(/、/g, ', '); return ok(a) && !/[\u4e00-\u9fff]/.test(b) ? `${a} rules both an angle and a trine: ${b}` : undefined; }, ['indiachart']],
	// 日子评分:「N分」是得分,挂 rizscore 分区,与时分秒的「分」区分开
	[/^(\d+(?:\.\d+)?)分$/, (m)=>`${m[1]} pts`, ['rizscore']],
	// 八字杂格:条目尾缀「｜破」
	[/^(.+)｜破$/, (m, tr)=>both(tr(m[1]), '', (a)=>`${a} | Broken`), ['bazi']],
];
