// 卜术各页由程序逐课拼出的短句(六壬 / 奇门 / 易卜合集)→ 英文。一句里各部分只来自固定几张小表,按表拼,不逐条列。
// 格式同 patterns.js:[正则, 换法, 只在这些分区用]。
import { need, STEM_PY, BRANCH_PY, GUA8_PY, XIU_PY, TY_GOD12, ELEM5_EN, DIR_EN8, STAGE12_EN, WXQ_EN, XCT_FORM, XCT_LUCK, cnNum, QM_PAGES } from './common';

const oneOf = (chars)=>`[${chars}]`;   // 正则字符组(分开拼:整串写成 '[…]' 会被段头守卫当成导出段)
const GAN = oneOf('甲乙丙丁戊己庚辛壬癸');
const ZHI = oneOf('子丑寅卯辰巳午未申酉戌亥');
const GUA = oneOf('乾坎艮震巽离坤兑');
const YI = ['cnyibu'];
const BOARD_DIR = `${GUA}(?:正?[东南西北]|[东西][南北])`;
const ERA = { 上: 'Upper', 中: 'Middle', 下: 'Lower' };
const PLACE = { 千: 'thousands', 百: 'hundreds', 十: 'tens', 零: 'units' };
const PLACE_CAP = { 千: 'Thousands', 百: 'Hundreds', 十: 'Tens', 零: 'Units' };
const LAYER = { 上: 'Upper', 中: 'Middle', 下: 'Lower' };
const COIN_YY = { 阳: 'Yang', 阴: 'Yin' };
const STAR_EN = { 日: 'Sun', 月: 'Moon', 水: 'Mercury', 金: 'Venus', 火: 'Mars', 木: 'Jupiter', 土: 'Saturn', 天: 'Uranus', 海: 'Neptune', 冥: 'Pluto' };
const SHAO = { 老阳: 'Old Yang', 少阳: 'Young Yang', 老阴: 'Old Yin', 少阴: 'Young Yin' };
const SHENG = { 老胜: 'Old prevails', 少胜: 'Young prevails', 相等: 'equal' };
const NOTER = { 颜: 'Yan', 何: 'He', 陈: 'Chen', 刘: 'Liu', 晋: 'Jin', 宋: 'Song', 元: 'Yuan', 明: 'Ming', '颜幼明': 'Yan Youming', '何承天': 'He Chengtian', '陈师凯': 'Chen Shikai', '刘基': 'Liu Ji' };
const gz = (t)=>[...t].map((c)=>STEM_PY[c] || BRANCH_PY[c]).join(/^[甲乙丙丁戊己庚辛壬癸]/.test(t) ? ' ' : '-');
const guaDir = (t)=>`${GUA8_PY[t[0]]} (${DIR_EN8[t.slice(1).replace('正', '')]})`;
const words = (map, only)=>[new RegExp(`^(${Object.keys(map).sort((a, b)=>b.length - a.length).join('|')})$`), (m)=>map[m[1]], only];

export const YI_PATTERNS = [
	// ── 六壬 ──
	[new RegExp(`^(${GAN})干十二长生$`), (m)=>`Twelve Life Stages of ${STEM_PY[m[1]]}`],
	[/^([木火土金水])行?十二长生$/, (m)=>`Twelve Life Stages of ${ELEM5_EN[m[1]]}`],
	[new RegExp(`^${ZHI}（临地盘${ZHI}）(?:、${ZHI}（临地盘${ZHI}）)*$`), (m)=>m[0].split('、').map((x)=>`${BRANCH_PY[x[0]]} (over Earth-plate ${BRANCH_PY[x[5]]})`).join(', '), ['liureng', 'sanshiunited']],
	[words({ 衰: 'Shuai (Decline)', 病: 'Bing (Sickness)', 墓: 'Mu (Tomb)', 绝: 'Jue (Extinction)', 养: 'Yang (Nurture)' })[0], (m)=>({ 衰: 'Shuai (Decline)', 病: 'Bing (Sickness)', 墓: 'Mu (Tomb)', 绝: 'Jue (Extinction)', 养: 'Yang (Nurture)' }[m[1]]), ['liureng']],

	[/^宿盘日月临仲：太阳(.)宿?→(.)；太阴(.)宿?→(.)$/, (m)=>`Mansion plate, Sun and Moon on the middle branches: Sun ${XIU_PY[m[1]] || m[1]} → ${BRANCH_PY[m[2]] || m[2]}; Moon ${XIU_PY[m[3]] || m[3]} → ${BRANCH_PY[m[4]] || m[4]}`],

	// ── 奇门 ──
	[new RegExp(`^[庚虎]·${BOARD_DIR}(?:、[庚虎]·${BOARD_DIR})*$`), (m)=>m[0].split('、').map((x)=>`${x[0] === '庚' ? 'Geng' : 'Tiger'}: ${guaDir(x.slice(2))}`).join(', '), QM_PAGES],
	[new RegExp(`^(.+)·(${BOARD_DIR})$`), (m, tr)=>`${need(tr, m[1])} · ${guaDir(m[2])}`, QM_PAGES],
	[new RegExp(`^(${GUA})([一二三四六七八九])$`), (m)=>`${GUA8_PY[m[1]]} ${cnNum(m[2])}`, QM_PAGES],
	[/^(阴|阳)遁([一二三四五六七八九])局([上中下])$/, (m)=>`${m[1] === '阴' ? 'Yin' : 'Yang'} Dun Ju ${cnNum(m[2])}, ${ERA[m[3]]}`, QM_PAGES],
	[/^([一-鿿]{2})([上中下])元$/, (m, tr)=>`${need(tr, m[1])}, ${ERA[m[2]]} Epoch`, QM_PAGES],
	[new RegExp(`^年(${ZHI}{2}) 月(${ZHI}{2}) 日(${ZHI}{2}) 时(${ZHI}{2})$`), (m)=>`Year ${gz(m[1])} · Month ${gz(m[2])} · Day ${gz(m[3])} · Hour ${gz(m[4])}`, QM_PAGES],
	[new RegExp(`^(${GAN}${ZHI})（(阴|阳)盘·冬至后为阳/夏至后为阴）$`), (m)=>`${gz(m[1])} (${m[2] === '阴' ? 'Yin' : 'Yang'} Pan: Yang after the winter solstice, Yin after the summer solstice)`, QM_PAGES],
	[/^（顺转(\d)宫）$/, (m)=>`(turned forward ${m[1]} palace${m[1] === '1' ? '' : 's'})`, QM_PAGES],
	[/^刻家·([^（]+)（(.+)）$/, (m, tr)=>`Ke Qi Men · ${need(tr, m[1])} (${need(tr, m[2])})`, QM_PAGES],
	[/^刻家·(.+)$/, (m, tr)=>`Ke Qi Men · ${need(tr, m[1])}`, QM_PAGES],
	[/^喜神$/, ()=>'Joy Spirit', QM_PAGES],

	// ── 金口诀:旺衰分 ──
	[new RegExp(`^以日干 (${GAN})（([木火土金水])）为我$`), (m)=>`Day Stem ${STEM_PY[m[1]]} (${ELEM5_EN[m[2]]}) is the self`],
	[/^(?:月令[旺相休囚死]|坐[一-鿿]{1,2}|课内生克) [+-]?\d+(?:　(?:坐[一-鿿]{1,2}|课内生克) [+-]?\d+)*$/, (m)=>m[0].split('　').map((x)=>{
		const q = x.match(/^(月令|坐|课内生克)(.*?) ([+-]?\d+)$/);
		return `${q[1] === '月令' ? `Month: ${WXQ_EN[q[2]]}` : (q[1] === '坐' ? `Stage: ${need((t)=>STAGE12_EN[t], q[2])}` : 'Within the prognostication')} ${q[3]}`;
	}).join(' · '), YI],
	[/^如 青\/红\/白$/, ()=>'e.g. green / red / white', YI],
	[/^如 兔$/, ()=>'e.g. Rabbit', YI],

	// ── 皇极轨策 ──
	[new RegExp(`^体 (${GUA})／用 (${GUA})$`), (m)=>`Ti ${GUA8_PY[m[1]]} / Yong ${GUA8_PY[m[2]]}`, YI],
	[new RegExp(`^(${GUA}) (\\d+) \\+ (${GUA}) (\\d+)（单卦之策 = 120 \\+ 先天数×6）$`), (m)=>`${GUA8_PY[m[1]]} ${m[2]} + ${GUA8_PY[m[3]]} ${m[4]} (count of one trigram = 120 + Earlier Heaven number × 6)`, YI],
	[new RegExp(`^(${ZHI}[老少][阴阳](?:·${ZHI}[老少][阴阳]){3}) → 老(\\d) 少(\\d) → (老胜|少胜|相等)(（老少相等，从阳）)?$`), (m)=>`${m[1].split('·').map((x)=>`${BRANCH_PY[x[0]]} ${SHAO[x.slice(1)]}`).join(', ')} → Old ${m[2]}, Young ${m[3]} → ${SHENG[m[4]]}${m[5] ? ' (Old and Young are equal, so Yang is followed)' : ''}`, YI],
	[new RegExp(`^年干 (${GAN}) → 除 (${GUA}{1,2}) (\\d+)$`), (m)=>`Year Stem ${STEM_PY[m[1]]} → subtract ${[...m[2]].map((c)=>GUA8_PY[c]).join('-')} ${m[3]}`, YI],
	[new RegExp(`^(${GUA})(${GUA})(${GUA})(${GUA})$`), (m)=>m.slice(1, 5).map((c)=>GUA8_PY[c]).join('-'), YI],
	[new RegExp(`^(\\d+)(寄|借)(${GUA})$`), (m)=>`${m[1]} ${m[2] === '寄' ? 'lodges in' : 'borrows'} ${GUA8_PY[m[3]]}`, YI],
	[/^无([千百十零])借([千百十零])$/, (m)=>`No ${PLACE[m[1]]}: borrows ${PLACE[m[2]]}`, YI],
	[/^([千百十零])([生克])([千百十零])$/, (m)=>`${PLACE_CAP[m[1]]} ${m[2] === '生' ? 'generates' : 'controls'} ${PLACE[m[3]]}`, YI],
	[/^千(\d+) 百(\d+) 十(\d+) 零(\d+)(（七借巽、十借艮；空位隔位相借）)?$/, (m)=>`Thousands ${m[1]} · Hundreds ${m[2]} · Tens ${m[3]} · Units ${m[4]}${m[5] ? ' (7 borrows Xun, 10 borrows Gen; an empty place borrows from the next but one)' : ''}`, YI],
	[/^坐则应迟、行则应速、立则半迟半速$/, ()=>'seated: slow response; walking: quick response; standing: half slow, half quick', YI],

	// ── 小成图 ──
	[new RegExp(`^(用宫伏位不动 → 旁推:)?旁宫(${GUA})\\((\\d)\\)得天盘(${GUA})卦$`), (m)=>`${m[1] ? 'The use palace is in its own seat and does not move → side derivation: ' : ''}side palace ${GUA8_PY[m[2]]} (${m[3]}) holds Heaven-plate ${GUA8_PY[m[4]]}`, YI],
	[new RegExp(`^(${GUA})宫(${GUA})卦,天地盘相同,伏位不动$`), (m)=>`${GUA8_PY[m[1]]} Palace: ${GUA8_PY[m[2]]}; Heaven and Earth plates are the same, so it stays in its own seat`, YI],
	// 神易数主客结论「兵强勇捍 - 阴数主凶」(原文两段以「 - 」相连):英文两段之间用破折号,前后两段句式一致
	[/^(主[将將]威明|兵[强強]勇捍|和) - ([阳陽阴陰])[数數](吉利|主凶)$/, (m)=>{
		const head = { 主将威明: 'The Commander is mighty and wise', 主將威明: 'The Commander is mighty and wise', 兵强勇捍: 'Strong and valiant troops', 兵強勇捍: 'Strong and valiant troops', 和: 'Evenly matched' }[m[1]];
		const tail = /[阳陽]/.test(m[2]) ? 'a yang number means good fortune' : 'a yin number means misfortune';
		return `${head} — ${tail}`;
	}, YI],
	// 小成图宫格底行「地震 · 3宫」(地盘卦 · 宫数):整串先认,不让「地震」被当成一个词译成 Earthquake
	[/^地([乾坎艮震巽离離坤兑兌]) · (\d)宫$/, (m)=>`Earth ${GUA8_PY[m[1]] || GUA8_PY[{ 離: '离', 兌: '兑' }[m[1]]]} · ${m[2]} Palace`, YI],
	[/^([往來来闢辟闔阖])$/, (m)=>XCT_FORM[m[1]].match(/\((.+)\)/)[1].replace(/^./, (c)=>c.toUpperCase()), ['xct64']],   // 六十四式总表的小格:式名写拼音,全称见上面两行
	[/^([利亨悔貞贞吝吉凶害])$/, (m)=>XCT_LUCK[m[1]], ['xct64']],

	// ── 灵棋 ──
	[/^([上中下])位第(\d)枚 · (字面朝上|覆)(\(点击翻面\))?$/, (m)=>`${LAYER[m[1]]} piece ${m[2]} · ${m[3] === '覆' ? 'face down' : 'characters face up'}${m[4] ? ' (click to turn over)' : ''}`, YI],
	[/^层(?: · (阴|阳)数)?$/, (m)=>`layer${m[1] ? ` · ${m[1] === '阴' ? 'Yin' : 'Yang'} count` : ''}`, YI],
	[/^([晋宋元明]) · (颜幼明|何承天|陈师凯|刘基)(注|解)$/, (m)=>`${NOTER[m[1]]} · ${m[3] === '注' ? 'annotated' : 'explained'} by ${NOTER[m[2]]}`, YI],
	[/^([颜何陈刘晋宋元明])$/, (m)=>NOTER[m[1]], ['lingqi']],
	[/^课$/, ()=>'lesson', ['lingqi']],
	[/^之象$/, ()=>'(image)', ['lingqi']],
	[/^成$/, ()=>'forms', ['lingqi']],

	// ── 五兆 ──
	[/^剩(\d+)策 → ([木火土金水])（(\d)）$/, (m)=>`${m[1]} stalks left → ${ELEM5_EN[m[2]]} (${m[3]})`, YI],
	[/^([阴阳]{4})　撒币([木火土金水]) → ([木火土金水])（(\d)）$/, (m)=>`${[...m[1]].map((c)=>COIN_YY[c]).join('-')} · coins show ${ELEM5_EN[m[2]]} → ${ELEM5_EN[m[3]]} (${m[4]})`, YI],
	[/^([木火土金水])乡·([父母兄弟妻财官鬼子孙身兆]{1,2}?)(被扶|被抑)$/, (m, tr)=>`${ELEM5_EN[m[1]]} Xiang: ${m[2] === '子' ? 'child' : (m[2] === '身' ? 'self' : need(tr, m[2]))} ${m[3] === '被扶' ? 'supported' : 'suppressed'}`, YI],
	[/^年立$/, ()=>'Nian Li (Year Position)', YI],
	[/^断$/, ()=>'Verdict', ['wuzhao']],


	// ── 小六壬(九宫) ──
	[/^(中宫|[乾坎艮震巽离坤兑]) · ([木火土金水]) · ([内外])$/, (m)=>`${m[1] === '中宫' ? 'Center Palace' : GUA8_PY[m[1]]} · ${ELEM5_EN[m[2]]} · ${m[3] === '内' ? 'inner' : 'outer'}`, YI],
	[/^高远$/, ()=>'what is high and distant', YI],
	[/^拜$/, ()=>'honor', YI],

	// ── 七政宫格提示:寅 · 析木 · 命宫 · 遇卯安命(古法) ──
	[new RegExp(`^(${ZHI}) · (.+)$`), (m, tr)=>`${BRANCH_PY[m[1]]} · ${m[2].split(' · ').map((x)=>need(tr, x)).join(' · ')}`, ['guolao']],

	// ── 六壬:毕法依据「初传支克其将」;间传方向小标 ──
	[new RegExp(`^发用所乘(${ZHI})\\(([木火土金水])\\)克天将(\\S{2})\\(([木火土金水])\\)（神克将，将逢内战，所谋危）$`), (m)=>`Fa Yong ${BRANCH_PY[m[1]]} (${ELEM5_EN[m[2]]}) controls its general ${TY_GOD12[m[3]] || m[3]} (${ELEM5_EN[m[4]]}) (inner conflict: plans in danger)`, ['liureng', 'sanshiunited']],
	[/^(·?)([顺逆])间$/, (m)=>`${m[1] ? '· ' : ''}${m[2] === '顺' ? 'Forward' : 'Reverse'} Interval`, ['liureng', 'sanshiunited']],

	// ── 印占八分法:段序主管(「7月」是第七段、月亮主管,不是七月) ──
	[/^段序主管[:：]((?:\d (?:Lagna)|\d[土木火日金水月命])(?: ?· ?(?:\d Lagna|\d[土木火日金水月命]))*)$/, (m)=>`Segment lords: ${m[1].split(/ ?· ?/).map((x)=>{ const w = { 土: 'Saturn', 木: 'Jupiter', 火: 'Mars', 日: 'Sun', 金: 'Venus', 水: 'Mercury', 月: 'Moon', 命: 'Lagna' }[x[1]]; return w ? `${x[0]} ${w}` : x; }).join(' · ')}`],
	// ── 风水:金锁玉关应期 / 零正神小标 ──
	[/^砂水未现，应期待定；(\d{4}) 年([一二三四五六七八九][白黑碧绿黄赤紫])到$/, (m, tr)=>`No sand or water yet; timing undetermined; ${need(tr, `${m[1]} 年${m[2]}到`)}`, ['fengshui']],
	[/^(\d) · ([零正])神（([阴阳])星）$/, (m)=>`${m[1]} · ${m[2] === '零' ? 'Ling Shen' : 'Zheng Shen'} (${m[3] === '阴' ? 'yin' : 'yang'} star)`, ['fengshui']],

	[/^【([^【】]+)】([^【】]+)$/, (m, tr)=>`${need(tr, m[1])}: ${need(tr, m[2])}`, ['fengshui']],
	[/^([^（）]{1,6})（([气水观])）$/, (m, tr)=>`${need(tr, m[1])} (${{ 气: 'qi', 水: 'water', 观: 'view' }[m[2]]})`, ['fengshui']],
	[/^(\S)宿（(.{2,6})）$/, (m, tr)=>`${need((c)=>XIU_PY[c], m[1])} Mansion (${need(tr, m[2])})`, ['fengshui']],
	[/^(\S)山 · (格龙立向定坐向|消砂（较正针退半山 7\.5°）|纳水（较正针进半山 7\.5°）)$/, (m)=>`${BRANCH_PY[m[1]] || STEM_PY[m[1]] || GUA8_PY[m[1]]} Mountain · ${{ 格: 'set sitting and facing', 消: 'sand assessment (7.5° behind the Correct Needle)', 纳: 'water intake (7.5° ahead of the Correct Needle)' }[m[2][0]]}`, ['fengshui']],

	// ── 皇极轨策:卦名 + 全角空 + 断语 ──
	[/^([乾坤震巽坎离艮兑])　(.*[\u4e00-\u9fff].*)$/, (m, tr)=>`${GUA8_PY[m[1]]}: ${need(tr, m[2])}`, ['cnyibu', 'shusuan']],
	// ── 太乙:限运三条 ──
	[/^(大限：太乙|小限：文昌)临([子丑寅卯辰巳午未申酉戌亥乾坎艮震巽离坤兑])（每宫(\d)年）$/, (m)=>`${m[1][0] === '大' ? 'Major limit: Tai Yi' : 'Minor limit: Wen Chang'} at ${BRANCH_PY[m[2]] || GUA8_PY[m[2]]} (${m[3]} year${m[3] === '1' ? '' : 's'} per palace)`],
	[new RegExp(`^二限：大游(\\d)宫·(${GUA}) / 小游(\\d)宫·(${GUA})$`), (m)=>`Two limits: Da You at Palace ${m[1]} (${GUA8_PY[m[2]]}) / Xiao You at Palace ${m[3]} (${GUA8_PY[m[4]]})`],

	// ── 小成图:起宫(宫写作「2坤」) ──
	[new RegExp(`^用宫 (\\d)(${GUA})宫天地盘同卦\\(伏位\\),依旁推自 (\\d)(${GUA})宫起,天盘得(${GUA})$`), (m)=>`Use palace: ${GUA8_PY[m[2]]} ${m[1]}. Its heaven and earth plates hold the same trigram, so it stays in its own seat; the side step starts from ${GUA8_PY[m[4]]} ${m[3]}, whose heaven plate holds ${GUA8_PY[m[5]]}`],
	[new RegExp(`^用宫 (\\d)(${GUA})宫,天盘得(${GUA})$`), (m)=>`Use palace: ${GUA8_PY[m[2]]} ${m[1]}; its heaven plate holds ${GUA8_PY[m[3]]}`],

	// ── 参评:流年「23岁甲子」 ──
	[new RegExp(`^(\\d+)岁(${GAN}${ZHI})$`), (m)=>`Age ${m[1]}: ${gz(m[2])}`],

	// ── 风水:「艮砂(土)」「午砂」 ──
	[new RegExp(`^((?:${GAN}|${ZHI}|${GUA}))砂(?:\\(([木火土金水])\\))?$`), (m)=>`${STEM_PY[m[1]] || BRANCH_PY[m[1]] || GUA8_PY[m[1]]} sand${m[2] ? ` (${ELEM5_EN[m[2]]})` : ''}`, ['fengshui']],

	[new RegExp(`^山向([一-鿿])([一-鿿])为一四/一六——压制文昌，尤忌$`), (m, tr)=>{
		const py = (c)=>STEM_PY[c] || BRANCH_PY[c] || GUA8_PY[c] || need(()=>undefined, c);
		return `Mountain ${py(m[1])} and facing ${py(m[2])} are 1-4 / 1-6: pressing the literary star, above all to be avoided`;
	}, ['fengshui']],

	// ── 日课馆「宜纳采、订盟」 ──
	[/^宜([^，。；：]+)$/, (m, tr)=>`Good for: ${m[1].split('、').map((x)=>need(tr, x)).join(', ')}`, ['calendar']],

	// ── 通用:星名 + 该日 / 现在(土星现在) ──
	[/^([日月水金火木土])星?(该日|现在)$/, (m)=>`${STAR_EN[m[1]]} ${m[2] === '现在' ? 'now' : 'on that day'}`],

	// ── 通用:带脚注号的名目(行星留¹)、中点等式(海/冥=天) ──
	[/^([^¹²³、]+)([¹²³])$/, (m, tr)=>`${need(tr, m[1])}${m[2]}`],
	[/^([日月水金火木土天海冥])\/([日月水金火木土天海冥])=([日月水金火木土天海冥])$/, (m)=>`${STAR_EN[m[1]]}/${STAR_EN[m[2]]} = ${STAR_EN[m[3]]}`],
];

// 同页单字标签:千百十零(四位盘)、飞宫的起支 / 报数、太玄首的四重、通摄法五类关系
export const YI_WORDS = { ...PLACE_CAP, 支: 'Branch', 数: 'Number', 方: 'Fang', 州: 'Zhou', 部: 'Bu', 家: 'Jia', 陰: 'Yin', 夜中: 'Night middle', 鬼: 'Ghost', 爱: 'Love', 制: 'Control', 同: 'Peer', 义: 'Support', 穿: 'Chuan (Harm)', 财: 'Wealth', 官: 'Officer', 体: 'Ti', 动: 'Moving', 梅花: 'Plum Blossom', 長生: 'Chang Sheng (Birth)', 元素法: 'Element method' };
YI_PATTERNS.push(words(YI_WORDS, YI));
