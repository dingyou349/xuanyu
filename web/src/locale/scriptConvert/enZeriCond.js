// 择日条件卡的「条件描述」与「实际值」→ 英文。
// 两者都由各家条件表按「柱 / 宫 / 星 / 支 + 关系 + 取值」拼出(divination/zeri/*ConditionTypes.js 的 summary / evaluate),
// 组合上万种,逐条对照写不完:这里照它的拼法拆开,各部分查词,按英文语序拼回。有一部分认不出就整串不译(返回 undefined)。
// word:两字以上的词先查全站对照(由 enConverter 传入)。
const STEM = { 甲: 'Jia', 乙: 'Yi', 丙: 'Bing', 丁: 'Ding', 戊: 'Wu', 己: 'Ji', 庚: 'Geng', 辛: 'Xin', 壬: 'Ren', 癸: 'Gui' };
const BRANCH = { 子: 'Zi', 丑: 'Chou', 寅: 'Yin', 卯: 'Mao', 辰: 'Chen', 巳: 'Si', 午: 'Wu', 未: 'Wei', 申: 'Shen', 酉: 'You', 戌: 'Xu', 亥: 'Hai' };
const TRIGRAM = { 和: 'He', 乾: 'Qian', 坎: 'Kan', 艮: 'Gen', 震: 'Zhen', 巽: 'Xun', 离: 'Li', 坤: 'Kun', 兑: 'Dui', 中: 'Center' };
const ELEMENT = { 金: 'Metal', 木: 'Wood', 水: 'Water', 火: 'Fire', 土: 'Earth' };
const BODY = { 日: 'Sun', 月: 'Moon', 水: 'Mercury', 金: 'Venus', 火: 'Mars', 木: 'Jupiter', 土: 'Saturn', 罗: 'Rahu', 计: 'Ketu', 罗睺: 'Luo Hou (Rahu)', 计都: 'Ji Du (Ketu)', 紫炁: 'Zi Qi', 紫气: 'Zi Qi', 月孛: 'Yue Bei', 炁: 'Zi Qi', 孛: 'Yue Bei', 太阳: 'Sun', 月亮: 'Moon', 太阴: 'Moon' };
const PILLAR = { 年: 'Year', 月: 'Month', 日: 'Day', 时: 'Hour' };
const NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const ANIMAL = { 蛟: 'Flood Dragon', 貉: 'Raccoon Dog', 狐: 'Fox', 豹: 'Leopard', 獬: 'Xiezhi', 蝠: 'Bat', 燕: 'Swallow', 獝: 'Yayu', 狼: 'Wolf', 雉: 'Pheasant', 乌: 'Crow', 猿: 'Ape', 犴: 'Wild Dog', 獐: 'Water Deer', 鹿: 'Deer', 彘: 'Pheasant', 蚓: 'Earthworm', 鼠: 'Rat', 牛: 'Ox', 虎: 'Tiger', 兔: 'Rabbit', 龙: 'Dragon', 蛇: 'Snake', 马: 'Horse', 羊: 'Goat', 猴: 'Monkey', 鸡: 'Rooster', 狗: 'Dog', 猪: 'Pig' };
const PHASE = { 衰: 'Decline', 病: 'Sickness', 死: 'Death', 墓: 'Tomb', 绝: 'Extinction', 胎: 'Conception', 养: 'Nurture' };
const STATE = { 旺: 'Prosperous', 相: 'Supported', 休: 'Resting', 囚: 'Confined', 死: 'Dead' };
const MANSION = { 角: 'Jiao', 亢: 'Kang', 氐: 'Di', 房: 'Fang', 心: 'Xin', 尾: 'Wei', 箕: 'Ji', 斗: 'Dou', 牛: 'Niu', 女: 'Nü', 虚: 'Xu', 危: 'Wei', 室: 'Shi', 壁: 'Bi', 奎: 'Kui', 娄: 'Lou', 胃: 'Wei', 昴: 'Mao', 毕: 'Bi', 觜: 'Zi', 参: 'Shen', 井: 'Jing', 鬼: 'Gui', 柳: 'Liu', 星: 'Xing', 张: 'Zhang', 翼: 'Yi', 轸: 'Zhen' };
const SIGN = { 室女: 'Virgo', 人马: 'Sagittarius', 宝瓶: 'Aquarius', 白羊: 'Aries', 金牛: 'Taurus', 双子: 'Gemini', 巨蟹: 'Cancer', 狮子: 'Leo', 处女: 'Virgo', 天秤: 'Libra', 天蝎: 'Scorpio', 射手: 'Sagittarius', 摩羯: 'Capricorn', 水瓶: 'Aquarius', 双鱼: 'Pisces' };
const WEEK = { 一: 'Monday', 二: 'Tuesday', 三: 'Wednesday', 四: 'Thursday', 五: 'Friday', 六: 'Saturday', 日: 'Sunday', 周一: 'Monday', 周二: 'Tuesday', 周三: 'Wednesday', 周四: 'Thursday', 周五: 'Friday', 周六: 'Saturday', 周日: 'Sunday' };
const LUCK = { 吉: 'favorable', 凶: 'unfavorable', 中: 'mixed', 平: 'neutral', 宜: 'good for', 忌: 'avoid', 冲突: 'conflict', 宜忌冲突: 'good-for and avoid conflict', 无断: 'no verdict' };
const DOOR = { 休: 'Rest', 生: 'Life', 伤: 'Harm', 杜: 'Block', 景: 'Scenery', 死: 'Death', 惊: 'Fear', 开: 'Open' };
const QM_STAR = { 蓬: 'Tian Peng', 芮: 'Tian Rui', 冲: 'Tian Chong', 辅: 'Tian Fu', 禽: 'Tian Qin', 心: 'Tian Xin', 柱: 'Tian Zhu', 任: 'Tian Ren', 英: 'Tian Ying' };
const QM_GOD = { 符: 'Zhi Fu', 蛇: 'Teng She', 阴: 'Tai Yin', 合: 'Liu He', 虎: 'Bai Hu', 玄: 'Xuan Wu', 地: 'Jiu Di', 天: 'Jiu Tian', 勾: 'Gou Chen', 雀: 'Zhu Que', 陈: 'Gou Chen', 常: 'Tai Chang' };
const ZW_STAR = { 太阳: 'Tai Yang', 太阴: 'Tai Yin', 火星: 'Huo Xing', 天马: 'Tian Ma' };
const OFFICER = { 建: 'Establish', 除: 'Remove', 满: 'Full', 平: 'Balance', 定: 'Stable', 执: 'Initiate', 破: 'Destruction', 危: 'Danger', 成: 'Success', 收: 'Receive', 开: 'Open', 闭: 'Close' };
const HUA = { 禄: 'Lu', 权: 'Quan', 科: 'Ke', 忌: 'Ji' };
const DIGNITY = { 地: 'Rooted', 落: 'Low', 散: 'Scattered', 垣: 'Domicile', 庙: 'Temple', 旺: 'Prosperous', 陷: 'Fallen', 乐: 'Delight', 喜: 'Joy', 弱: 'Weak', 怒: 'Anger', 平: 'Neutral', 利: 'Beneficial', 得: 'Gaining', 不: 'Weak', 闲: 'Idle', 失: 'Lost', 殿: 'Hall', 升: 'Exalted' };
const TY_KIND = { 掩: 'Cover', 迫: 'Press', 格: 'Block', 对: 'Oppose', 提: 'Lift', 击: 'Strike', 关: 'Gate', 囚: 'Confine', 挟: 'Flank' };
const ZW_PALACE = { 命: 'Life', 兄弟: 'Siblings', 夫妻: 'Spouse', 子女: 'Children', 财帛: 'Wealth', 疾厄: 'Health', 迁移: 'Travel', 交友: 'Friends', 仆役: 'Servants', 奴仆: 'Servants', 官禄: 'Career', 田宅: 'Property', 福德: 'Fortune', 父母: 'Parents', 身: 'Body' };
// 这几个词在别页另有通译,在择日条件里照条件表的意思写
const TERM = {
	七杀: 'Qi Sha', 天空: 'Tian Kong', 年解: 'Nian Jie', 死神: 'Si Shen', 富贵: 'Fu Gui (Wealth and Rank)', 干墓: 'Stem Tomb', 水土同: 'Water and Earth alike', 天魁: 'Tian Kui', 日月并明: 'Sun & Moon Both Bright', 坐贵向贵: 'Nobleman Seated and Facing', 禄合鸳鸯: 'Paired Lu (Mandarin Ducks)', 杀拱廉贞: 'Sha Stars Flank Lian Zhen',
	任意: 'any', 任意星: 'any star', 任意门: 'any gate', 任意宫: 'any palace', 黄道: 'Yellow Path', 黑道: 'Black Path', 明堂: 'Ming Tang', 金匮: 'Jin Gui', 青龙: 'Qing Long', 天后: 'Tian Hou', 妻财: 'Wealth', 子孙: 'Children', 兄弟: 'Siblings', 父母: 'Parents', 官鬼: 'Officer',
	大安: 'Da An', 留连: 'Liu Lian', 速喜: 'Su Xi', 赤口: 'Chi Kou', 小吉: 'Xiao Ji', 空亡: 'Kong Wang (Void)', 先胜: 'Xian Sheng', 友引: 'You Yin', 先负: 'Xian Fu', 佛灭: 'Fo Mie',
	五福: 'Wu Fu', 三风: 'San Feng', 五风: 'Wu Feng', 八风: 'Ba Feng', 比和: 'Same Element', 宫克门: 'Palace Controls Gate', 门克宫: 'Gate Controls Palace', '庚/虎': 'Geng / Tiger',
	命宫: 'Life Palace', 身宫: 'Body Palace', 胎元: 'Conception', 阴: 'Yin', 阳: 'Yang', 空: 'empty', 未安: 'not placed', 元首: 'Yuan Shou (Head)', 临日: 'Lin Ri',
	日禄: 'Day Lu', 日马: 'Day Horse', 年马: 'Year Horse', 月马: 'Month Horse', 时马: 'Hour Horse', 天马: 'Heavenly Horse', 日德: 'Day Virtue', 日空: 'Day void', 时空: 'Hour void', 年柱空: 'Year Pillar void', 月柱空: 'Month Pillar void', 日柱空: 'Day Pillar void', 时柱空: 'Hour Pillar void',
	东青龙: 'East, Azure Dragon', 南朱雀: 'South, Vermilion Bird', 西白虎: 'West, White Tiger', 北玄武: 'North, Dark Warrior', 旬首: 'Cycle Head', 符头: 'Fu Tou',
	东: 'East', 南: 'South', 西: 'West', 北: 'North', 东北: 'Northeast', 东南: 'Southeast', 西北: 'Northwest', 西南: 'Southwest', 顺: 'forward', 逆: 'backward',
	朔: 'New Moon', 望: 'Full Moon', 上弦: 'First Quarter', 下弦: 'Last Quarter', 晦: 'Dark Moon', 夕: 'Evening Moon', 宵: 'Night Moon', 残: 'Waning Moon', 既望: 'Just Past Full', 既朔: 'Just Past New', 蛾眉新: 'New Crescent', 蛾眉残: 'Old Crescent', 有明: 'Dawn Moon', 暁: 'Daybreak Moon', 晓: 'Daybreak Moon', 渐盈凸: 'Waxing Gibbous', 渐亏凸: 'Waning Gibbous', 盈凸: 'Waxing Gibbous', 亏凸: 'Waning Gibbous', 小望: 'Nearly Full', 立待: 'Standing Wait Moon', 居待: 'Sitting Wait Moon', 寝待: 'Lying Wait Moon', 更待: 'Late Wait Moon', 渐盈: 'Waxing', 渐亏: 'Waning', 十日夜: 'Tenth Night Moon', 九夜: 'Ninth Night Moon', 蛾眉: 'Crescent',
};
const has = (o, k)=>Object.prototype.hasOwnProperty.call(o, k);
const CJK = /[㐀-鿿]/;
const FAIL = new Error('zeri-cond');
const pick = (x, ...tables)=>{ for(const t of tables){ if(has(t, x)){ return t[x]; } } return undefined; };
const orFail = (v)=>{ if(v === undefined || v === null || CJK.test(`${v}`)){ throw FAIL; } return v; };

// 一个词:指定的单字表 → 本文件术语 → 全站对照
function makeTerm(word){
	const gz = (x)=>{   // 干支连写(甲子 / 申子辰)
		const c = [...x];
		return c.length && c.every((k)=>has(STEM, k) || has(BRANCH, k)) ? c.map((k)=>pick(k, STEM, BRANCH)).join(c.length === 2 && has(STEM, c[0]) ? ' ' : '-') : undefined;
	};
	const term = (raw, ...tables)=>{
		const x = `${raw}`.trim();
		if(!CJK.test(x)){ return x; }
		const own = pick(x, ...tables);
		if(own !== undefined){ return own; }
		if(has(TERM, x)){ return TERM[x]; }
		const g = gz(x);
		if(g !== undefined){ return g; }
		const m = x.match(/^(.+?)[(（](.+)[)）]$/);
		if(m && !has(TERM, x)){ const w0 = word(x); if(w0 && !CJK.test(w0)){ return w0; } return `${term(m[1], ...tables)} (${term(m[2], ...tables)})`; }
		return orFail(x.length > 1 ? word(x) : undefined);
	};
	return term;
}
const listOf = (t)=>(s, ...tables)=>{ const sep = /[、,]/.test(s) ? ', ' : ' / '; return (s === '庚/虎' ? [s] : s.split(/[/、,]/)).map((x)=>t(x, ...tables)).join(sep); };

// 「坎1宫/坤2宫」「命宫/财帛宫」「3/5宫」「子/丑宫」
function palaces(s, t){
	return s.split(/[/、]/).map((x)=>{
		const m = x.match(/^([乾坎艮震巽离坤兑中])(\d)?宫?$/);
		if(m){ return `${TRIGRAM[m[1]]}${m[2] ? ` ${m[2]}` : ''}`; }
		const n = x.match(/^(\d+)宫?$/);
		if(n){ return n[1]; }
		const p = x.replace(/宫$/, '');
		return pick(p, ZW_PALACE, BRANCH) || t(x);
	}).join(' / ');
}
const zwPalace = (x, t)=>{ const p = x.replace(/宫$/, ''); const v = pick(p, ZW_PALACE); return v ? `${v} Palace` : t(x); };
const CHUAN = { 三传: 'Three Transmissions', 初传: 'Initial Transmission', 中传: 'Middle Transmission', 末传: 'Final Transmission' };
const LESSON = { 一: '1st', 二: '2nd', 三: '3rd', 四: '4th', 1: '1st', 2: '2nd', 3: '3rd', 4: '4th' };
const REL = { 六合: 'in Six Harmony', 相冲: 'in clash', 三合: 'in Three Harmony', 伏吟: 'the same (Fu Yin)', 相刑: 'in punishment', 相穿: 'in harm', 相破: 'in break', 三会: 'in a directional combine' };
const KE = { 上克下: 'upper controls lower', 下贼上: 'lower controls upper', 相生: 'in generation', 比和: 'same element' };
const SUAN = { 主: 'Host', 客: 'Guest', 定: 'Set' };

// [写法, (匹配, 词, 清单, 宫名)=>英文];写得具体的在前。标签：取值的通式在最后
const EXACT_RULES = [
	// 八字四柱
	[/^([年月日时])柱([年月日时])柱支(.+)$/, (m)=>`${PILLAR[m[1]]} and ${PILLAR[m[2]]} branches ${orFail(REL[m[3]])}`],
	[/^([年月日时])柱([年月日时])柱干五合$/, (m)=>`${PILLAR[m[1]]} and ${PILLAR[m[2]]} stems in Five Combination`],
	[/^([年月日时])柱?支(.)·([年月日时])柱?支(.)$/, (m, t)=>`${PILLAR[m[1]]} branch ${t(m[2])} · ${PILLAR[m[3]]} branch ${t(m[4])}`],
	[/^([年月日时])柱?干(.)·([年月日时])柱?干(.)$/, (m, t)=>`${PILLAR[m[1]]} stem ${t(m[2])} · ${PILLAR[m[3]]} stem ${t(m[4])}`],
	[/^三合(.+)局$/, (m, t, l)=>`Three Harmony ${l(m[1], ELEMENT)} frame`],
	[/^四支:(.+)$/, (m, t)=>`Four branches: ${t(m[1])}`],
	[/^([年月日时])柱纳音:(.+)$/, (m, t, l)=>`${PILLAR[m[1]]} Pillar Na Yin: ${l(m[2], ELEMENT)}`],
	[/^日干于([月日时])支:(.+)$/, (m, t, l)=>`Day Stem at the ${PILLAR[m[1]]} branch: ${l(m[2], PHASE)}`],
	[/^日干(.)于(.)=(.+)$/, (m, t)=>`Day Stem ${t(m[1])} at ${t(m[2])} = ${t(m[3], PHASE)}`],
	[/^([日时])支(落空|不空)$/, (m)=>`${PILLAR[m[1]]} branch ${m[2] === '落空' ? 'in void' : 'not in void'}`],
	[/^日柱(.+?)旬空(.+?);([日时])支(.)(落空|不空)$/, (m, t)=>`Day Pillar ${t(m[1])}, void ${t(m[2])}; ${PILLAR[m[3]]} branch ${t(m[4])} ${m[5] === '落空' ? 'in void' : 'not in void'}`],
	[/^日主(.)\((.)\)$/, (m, t)=>`Day Master ${t(m[1])} (${t(m[2], ELEMENT)})`],
	[/^日主:(.+)$/, (m, t, l)=>`Day Master: ${l(m[1])}`],
	[/^(缺|含)([金木水火土/]*)$/, (m, t, l)=>`${m[1] === '缺' ? 'Missing' : 'Has'}: ${m[2] ? l(m[2], ELEMENT) : 'any element'}`],
	[/^显五行:([金木水火土?]+)$/, (m)=>`Visible elements: ${[...m[1]].map((x)=>ELEMENT[x] || x).join(', ')}`],
	[/^日干(.)\(([阴阳])\)$/, (m, t)=>`Day Stem ${t(m[1])} (${m[2] === '阳' ? 'Yang' : 'Yin'})`],
	[/^月令:(.+)月$/, (m, t, l)=>`Month Command: ${l(m[1])}`],
	[/^不冲本命(.+)$/, (m)=>`Does not clash the natal ${m[1].split('/').map((x)=>orFail({ 年支: 'Year branch', 日支: 'Day branch' }[x])).join(' / ')}`],
	[/^日时支(.+)不冲本命$/, (m, t)=>`Day and Hour branches ${t(m[1])} do not clash the natal chart`],
	[/^([年日])支(.)被冲$/, (m, t)=>`${PILLAR[m[1]]} branch ${t(m[2])} is clashed`],
	[/^喜用相扶\((日时|日)\)$/, (m)=>`Supports the favorable element (${m[1] === '日时' ? 'day and hour' : 'day'})`],
	[/^喜用(.+);候选(.+)$/, (m, t)=>`Favorable: ${[...m[1]].map((x)=>t(x, ELEMENT)).join(', ')}; candidate ${m[2].split('/').map((x)=>{ const q = x.match(/^(.)\((.)\)$/); return q ? `${t(q[1])} (${t(q[2], ELEMENT)})` : t(x); }).join(' / ')}`],
	[/^([干支藏])十神:(.+)$/, (m, t, l)=>`${{ 干: 'Stem', 支: 'Branch', 藏: 'Hidden-stem' }[m[1]]} Ten Gods: ${l(m[2], { 七杀: 'Seven Killings' })}`],
	[/^(胎元|命宫|身宫)·(纳音|干支):(.+)$/, (m, t, l)=>`${TERM[m[1]]} ${m[2] === '纳音' ? 'Na Yin' : 'Stem-Branch'}: ${l(m[3], ELEMENT)}`],
	[/^(胎元|命宫|身宫)([^:·]{2})·(.+)$/, (m, t)=>`${TERM[m[1]]} ${t(m[2])} · ${t(m[3])}`],
	[/^星运:(.+)$/, (m, t, l)=>`Growth phase: ${l(m[1], PHASE)}`],
	[/^柱旬空:([年月日时/]+)(?:含(.+))?$/, (m, t, l)=>`Pillar void: ${l(m[1], PILLAR)}${m[2] ? ` including ${l(m[2])}` : ''}`],
	[/^(不)?藏([甲乙丙丁戊己庚辛壬癸/]+)$/, (m, t, l)=>`${m[1] ? 'No hidden' : 'Hidden'} ${l(m[2])}`],
	[/^藏干:(.+)$/, (m, t)=>`Hidden stems: ${t(m[1])}`],
	[/^([年月日时]+)柱神煞:(.+)$/, (m, t, l)=>`${[...m[1]].map((x)=>PILLAR[x]).join(' / ')} Pillar Shen Sha: ${m[2] === '无' ? 'none' : l(m[2])}`],
	[/^[年月日时]空?[^年月日时 ]+(?: [年月日时]空?[^ ]+)+$/, (m, t, l)=>m[0].split(' ').map((x)=>{ const q = x.match(/^([年月日时])(空)?(.+)$/); if(!q){ throw FAIL; } return `${PILLAR[q[1]]}${q[2] ? ' void' : ''}: ${l(q[3], PHASE)}`; }).join('; ')],
	// 黄历
	[/^:((?:青龙|明堂|天刑|朱雀|金匮|天德|白虎|玉堂|天牢|玄武|司命|勾陈)(?:\/(?:青龙|明堂|天刑|朱雀|金匮|天德|白虎|玉堂|天牢|玄武|司命|勾陈))*)$/, (m, t, l)=>`Spirit: ${l(m[1])}`],
	[/^(宜|忌|吉神|凶煞):(.+?)(?:\(中:(.+)\))?$/, (m, t, l)=>`${{ 宜: 'Good for', 忌: 'Avoid', 吉神: 'Auspicious stars', 凶煞: 'Inauspicious stars' }[m[1]]}: ${m[2] === '无' ? 'none' : l(m[2])}${m[3] ? ` (matched: ${l(m[3])})` : ''}`],
	[/^(忌含|忌不含|凶煞含|避凶煞|煞现|避煞):(.+)$/, (m, t, l)=>`${{ 忌含: 'Avoid list has', 忌不含: 'Avoid list does not have', 凶煞含: 'Inauspicious stars include', 避凶煞: 'No inauspicious stars', 煞现: 'Sha present', 避煞: 'No Sha' }[m[1]]}: ${l(m[2])}`],
	[/^建除:(.+)\(([吉凶平])\)$/, (m, t)=>`Day Officer: ${t(m[1], OFFICER)} (${LUCK[m[2]]})`],
	[/^(黄道|黑道)(?:·(.+?)\((.+)\))?$/, (m, t)=>`${TERM[m[1]]}${m[2] ? ` · ${t(m[2])} (${t(m[3], LUCK)})` : ''}`],
	[/^宿:(.+?)(?:·(.+))?$/, (m, t, l)=>`Mansion: ${l(m[1], MANSION)}${m[2] ? ` · ${t(m[2], LUCK)}` : ''}`],
	[/^(.)宿\(三档(.+) \/ 两分法(.+)\)$/, (m, t)=>`${t(m[1], MANSION)} Mansion (three levels: ${t(m[2], LUCK)} / two levels: ${t(m[3], LUCK)})`],
	[/^(.)宿·(.+)·(.+)值·禽(.+)$/, (m, t)=>`${t(m[1], MANSION)} Mansion · ${t(m[2])} · ruled by ${t(m[3], BODY)} · animal ${t(m[4], ANIMAL)}`],
	[/^宿(四象|七政|值禽):(.+)$/, (m, t, l)=>`Mansion ${{ 四象: 'direction', 七政: 'planet', 值禽: 'animal' }[m[1]]}: ${l(m[2], BODY, ANIMAL)}`],
	[/^九星:(.+)$/, (m, t, l)=>`Nine Stars: ${l(m[1], NUM)}`],
	[/^(不)?冲:(.+)$/, (m, t, l)=>`${m[1] ? 'Does not clash' : 'Clashes'}: ${l(m[2], ANIMAL)}`],
	[/^冲(.)\((.*)\) 煞(.)$/, (m, t)=>{ const d = m[2].match(/^\((.+)\)(.)$/); return `Clashes ${t(m[1], ANIMAL)}${d ? ` (${t(d[1])})` : (m[2] ? ` (${t(m[2], ANIMAL)})` : '')}, Sha ${t(m[3])}`; }],
	[/^纳音:([金木水火土/]+)行$/, (m, t, l)=>`Na Yin element: ${l(m[1], ELEMENT)}`],
	[/^月相:(.+)$/, (m, t, l)=>`Moon phase: ${l(m[1])}`],
	[/^交节:(.+)\((.*)\)$/, (m, t)=>`Solar term: ${t(m[1])}${m[2] ? ` (${m[2]})` : ''}`],
	[/^星期:?([一二三四五六日/]+)(?:·(.+))?$/, (m, t, l)=>`Weekday: ${l(m[1], WEEK)}${m[2] ? ` · ${l(m[2])}` : ''}`],
	[/^吉时≥(\d+)$/, (m)=>`Auspicious hours ≥ ${m[1]}`],
	[/^吉时含:(.+)$/, (m, t, l)=>`Auspicious hours include: ${l(m[1])}`],
	[/^吉时:(.+)\((\d+)个\)$/, (m, t, l)=>`Auspicious hours: ${m[1] === '无' ? 'none' : l(m[1])} (${m[2]})`],
	[/^时([忌宜])含:(.+)$/, (m, t, l)=>`Hour ${m[1] === '忌' ? 'avoid' : 'good-for'} list has: ${l(m[2])}`],
	[/^时([忌宜])命中:(.+)$/, (m, t)=>`Hour ${m[1] === '忌' ? 'avoid' : 'good-for'} matched: ${m[2] === '无' ? 'none' : m[2].split('/').map((x)=>t(x.replace(/时$/, ''))).join(' / ')}`],
	[/^时(值神|冲|煞):(.+)$/, (m, t, l)=>`Hour ${{ 值神: 'spirit', 冲: 'clash', 煞: 'Sha' }[m[1]]}: ${l(m[2], ANIMAL)}`],
	[/^[子丑寅卯辰巳午未申酉戌亥]时\S+(?: [子丑寅卯辰巳午未申酉戌亥]时\S+)*$/, (m, t)=>m[0].split(' ').map((x)=>`${BRANCH[x[0]]} hour: ${t(x.slice(2), ANIMAL)}`).join('; ')],
	[/^(乌兔|董公):([吉凶平/]+)$/, (m, t, l)=>`${m[1] === '乌兔' ? 'Wu Tu' : 'Dong Gong'}: ${l(m[2], LUCK)}`],
	[/^乌兔:(.+)\(([吉凶])\)$/, (m, t)=>`Wu Tu: ${t(m[1])} (${LUCK[m[2]]})`],
	[/^(三垣列宿|董公吉星|列宿加临|董公值星):(.+)$/, (m, t, l)=>`${{ 三垣列宿: 'Three Enclosures star', 董公吉星: 'Dong Gong auspicious star', 列宿加临: 'Mansions on duty', 董公值星: 'Dong Gong star of the day' }[m[1]]}: ${m[2] === '无' ? 'none' : l(m[2])}`],
	[/^(玄空|叠数)有吉时$/, (m)=>`${m[1] === '玄空' ? 'Xuan Kong' : 'Die Shu'} has auspicious hours`],
	[/^(玄空|叠数)吉时:(.+)$/, (m, t, l)=>`${m[1] === '玄空' ? 'Xuan Kong' : 'Die Shu'} auspicious hours: ${m[2] === '无' ? 'none' : l(m[2])}`],
	[/^年生肖:(.+)$/, (m, t)=>`Year animal: ${t(m[1], ANIMAL)}`],
	[/^(月柱|年柱|生肖):([鼠牛虎兔龙蛇马羊猴鸡狗猪/]+)$/, (m, t, l)=>`${{ 月柱: 'Month Pillar', 年柱: 'Year Pillar', 生肖: 'Animal' }[m[1]]}: ${l(m[2], ANIMAL)}`],
	[/^([^:]+):(宜忌冲突|冲突|无断|[宜忌](?:\/[宜忌])*)(?:\((.+)\))?$/, (m, t, l)=>`${t(m[1])}: ${l(m[2], LUCK)}${m[3] ? ` (${l(m[3])})` : ''}`],
	[/^非(节气日|交节日)$/, ()=>'Not a solar-term day'],
	[/^节气日(?::(.+))?$/, (m, t, l)=>`Solar-term day${m[1] ? `: ${l(m[1])}` : ''}`],
	[/^(.+)后第(\?|\d+)天$/, (m, t)=>`Day ${m[2]} after ${m[1] === '?' ? '?' : t(m[1])}`],
	// 印占
	[/^Vara:(.+)$/, (m, t, l)=>`Vara: ${l(m[1], WEEK)}`],
	[/^Hora:(.+)时$/, (m, t, l)=>`Hora: ${l(m[1], BODY)}`],
	[/^(Lagna):(.+)$/, (m, t, l)=>`Lagna: ${l(m[2], SIGN)}`],
	[/^(Rahu Kalam|Yama Ganda|Gulika)(内|避开)$/, (m)=>`${m[2] === '内' ? 'Inside' : 'Outside'} ${m[1]}`],
	[/^须臾:(.+)$/, (m, t, l)=>`Muhurta: ${l(m[1], LUCK)}`],
	[/^Choghadia:(.+)$/, (m, t, l)=>`Choghadia: ${l(m[1], LUCK)}`],
	[/^(处于|避)五忌(?:\((\d+)种\))?$/, (m)=>`${m[1] === '避' ? 'Avoids' : 'In'} Panchaka${m[2] ? ` (${m[2]} kind${m[2] === '1' ? '' : 's'})` : ''}`],
	[/^([日月])宿足:(.+)$/, (m)=>`${BODY[m[1]]} pada: ${m[2]}`],
	[/^(.+)落(Kendra|Trikona|Dusthana)$/, (m, t)=>`${t(m[1], BODY)} in a ${m[2]} house`],
	[/^([A-Z][a-z]+)落第([\d/]+)宫$/, (m)=>`${m[1]} in house ${m[2]}`],
	// 七政四余 / 印占共用的「星 + 宫 / 宿 / 度 / 状态」
	[/^(\S{1,2})在([子丑寅卯辰巳午未申酉戌亥/]+)宫$/, (m, t, l)=>{ if(!has(BODY, m[1])){ throw FAIL; } return `${BODY[m[1]]} in ${l(m[2])} palace`; }],
	[/^(\S{1,2})在([一-鿿/]+)$/, (m, t, l)=>{ if(!has(BODY, m[1]) || !m[2].split('/').every((x)=>has(SIGN, x))){ throw FAIL; } return `${BODY[m[1]]} in ${l(m[2], SIGN)}`; }],
	[/^([日月水金火木土罗计]|罗睺|计都)宿:(.+)$/, (m, t, l)=>`${{ 罗睺: 'Rahu', 计都: 'Ketu' }[m[1]] || BODY[m[1]]} nakshatra: ${l(m[2])}`],
	[/^(\S{1,2})宿([角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸/]+)$/, (m, t, l)=>`${orFail(BODY[m[1]])} in ${l(m[2], MANSION)} Mansion`],
	[/^(\S{1,2})七态:(.+)$/, (m, t, l)=>`${orFail(BODY[m[1]])} seven states: ${l(m[2], DIGNITY)}`],
	[/^(\S{1,2})居(.+)度$/, (m, t, l)=>`${orFail(BODY[m[1]])} in a degree ruled by ${l(m[2], BODY)}`],
	[/^(\S{1,2})(逆|顺|留|迟|速|离日|焦|伏)$/, (m)=>`${orFail(BODY[m[1]])} ${{ 逆: 'retrograde', 顺: 'direct', 留: 'stationary', 迟: 'slow', 速: 'fast', 离日: 'clear of the Sun', 焦: 'combust', 伏: 'hidden' }[m[2]]}`],
	[/^(\S{1,2})(同宫|对照|三合)(\S{1,2})$/, (m)=>{ if(!has(BODY, m[1]) || !has(BODY, m[3])){ throw FAIL; } return `${BODY[m[1]]} ${{ 同宫: 'in the same palace as', 对照: 'opposite', 三合: 'in Three Harmony with' }[m[2]]} ${BODY[m[3]]}`; }],
	[/^(日|月|金|木|水|火|土|罗睺|计都|紫炁|紫气|月孛)([垣庙旺陷落乐喜弱怒平利得不闲殿升/]+)$/, (m, t, l)=>`${BODY[m[1]]}: ${l(m[2], DIGNITY)}`],
	[/^禄主([宫宿]):(.+?)(…)?$/, (m, t, l)=>`Lu lord ${m[1] === '宫' ? 'palace' : 'mansion'}: ${l(m[2], BRANCH, MANSION)}${m[3] || ''}`],
	[/^(昼|夜)(占|段)$/, (m)=>`${m[1] === '昼' ? 'Day' : 'Night'} ${m[2] === '占' ? 'divination' : 'half'}`],
	// 六壬
	[/^(三传|初传|中传|末传)(含|乘|为|遁)(.+)$/, (m, t, l)=>`${CHUAN[m[1]]} ${{ 含: 'include', 乘: 'ride', 为: 'are', 遁: 'have Dun stem' }[m[2]].replace(/^(include|ride)$/, (x)=>(m[1] === '三传' ? x : `${x}s`)).replace(/^are$/, m[1] === '三传' ? 'are' : 'is').replace(/^have/, m[1] === '三传' ? 'have' : 'has')} ${l(m[3])}`],
	[/^三传(天将|六亲):(.+)$/, (m, t, l)=>`Three Transmissions ${m[1] === '天将' ? 'generals' : 'relations'}: ${l(m[2])}`],
	[/^三传:(.+)\(空标(\d+)处\)$/, (m, t)=>`Three Transmissions: ${m[1].split('→').map((x)=>t(x)).join(' → ')} (${m[2]} void)`],
	[/^三传:(.+→.+)$/, (m, t)=>`Three Transmissions: ${m[1].split('→').map((x)=>t(x)).join(' → ')}`],
	[/^(三传净空|传中犯空|初传落空)$/, (m)=>({ 三传净空: 'No void in the Three Transmissions', 传中犯空: 'Void in the Three Transmissions', 初传落空: 'Initial Transmission in void' }[m[1]])],
	[/^三传成(.+)局(?:\((.+)\))?$/, (m, t, l)=>`Three Transmissions form a ${l(m[1], ELEMENT)} frame${m[2] ? ` (${t(m[2])})` : ''}`],
	[/^三传(.+)不成局$/, (m, t)=>`Three Transmissions ${t(m[1])}, no frame`],
	[/^三传遁干:(.+)$/, (m, t)=>`Dun stems of the Three Transmissions: ${m[1].split(' ').map((x)=>`${{ 初: 'initial', 中: 'middle', 末: 'final' }[x[0]]} ${t(x.slice(1))}`).join(', ')}`],
	[/^初传(.);(.+)值(.+)$/, (m, t, l)=>`Initial Transmission ${t(m[1])}; ${t(m[2])} at ${l(m[3])}`],
	[/^(行年|本命)(入传|不入传|发用)$/, (m)=>`${m[1] === '行年' ? 'Xing Nian' : 'Natal branch'} ${{ 入传: 'enters the transmissions', 不入传: 'stays out of the transmissions', 发用: 'is the Initial Transmission' }[m[2]]}`],
	[/^(行年|本命)(.);三传(.+)$/, (m, t)=>`${m[1] === '行年' ? 'Xing Nian' : 'Natal branch'} ${t(m[2])}; Three Transmissions ${t(m[3])}`],
	[/^(行年|本命)乘(.+)$/, (m, t, l)=>`${m[1] === '行年' ? 'Xing Nian' : 'Natal branch'} rides ${l(m[2])}`],
	[/^未设(行年|本命)支$/, (m)=>`${m[1] === '行年' ? 'Xing Nian' : 'Natal'} branch not set`],
	[/^(.+)发用$/, (m, t)=>`${t(m[1])} as Initial Transmission`],
	[/^地盘(.)上乘(.)$/, (m, t)=>`${t(m[1])} (earth plate) carries ${t(m[2])}`],
	[/^([一二三四])课上见(.+)$/, (m, t, l)=>`${m[1] === '四' ? 'Four Prognostications' : `${LESSON[m[1]]} Prognostication`} upper: ${l(m[2])}`],
	[/^四课上神:(.+)$/, (m, t, l)=>`Four Prognostications upper: ${l(m[1])}`],
	[/^([子丑寅卯辰巳午未申酉戌亥甲乙丙丁戊己庚辛壬癸])上见(.+)$/, (m, t, l)=>`Above ${t(m[1])}: ${l(m[2])}`],
	[/^([子丑寅卯辰巳午未申酉戌亥甲乙丙丁戊己庚辛壬癸])上乘(.+)$/, (m, t)=>`${t(m[1])} carries ${t(m[2])}`],
	[/^贵人(?:临([^·]+))?(?:·?(顺|逆)行?)?$/, (m, t, l)=>`Gui Ren${m[1] ? ` at ${l(m[1])}` : ''}${m[2] ? `${m[1] ? ',' : ''} ${m[2] === '顺' ? 'forward' : 'reverse'}` : ''}`],
	[/^(.{2,3})临([子丑寅卯辰巳午未申酉戌亥?/]+)$/, (m, t, l)=>`${t(m[1])} at ${l(m[2])}`],
	[/^(月将|占时|日柱)([^:]{1,2})$/, (m, t)=>`${{ 月将: 'Month General', 占时: 'Hour', 日柱: 'Day Pillar' }[m[1]]} ${t(m[2])}`],
	[/^占时:(.+)$/, (m, t, l)=>`Hour: ${l(m[1])}`],
	[/^昼\(用昼贵\)$/, ()=>'Day (day Gui Ren)'], [/^夜\(用夜贵\)$/, ()=>'Night (night Gui Ren)'],
	[/^(上克下|下贼上) ?(\d+)(?:~(\d+))?课$/, (m)=>`${KE[m[1]].replace(/^./, (c)=>c.toUpperCase())}: ${m[2]}${m[3] !== undefined ? `–${m[3]}` : ''} prognostication${m[2] === '1' && (m[3] === undefined || m[3] === '1') ? '' : 's'}`],
	[/^([1-4])课(上克下|下贼上|相生|比和)?$/, (m)=>`${LESSON[m[1]]} Prognostication${m[2] ? `: ${KE[m[2]]}` : ''}`],
	[/^([1-4])课:(.+)\/(.+)$/, (m, t)=>`${LESSON[m[1]]} Prognostication: ${t(m[2])} / ${t(m[3])}`],
	[/^([1-4])课上(.)\((.)\)下(.)(?:寄(.))?\((.)\)$/, (m, t)=>`${LESSON[m[1]]} Prognostication: upper ${t(m[2])} (${t(m[3], ELEMENT)}), lower ${t(m[4])}${m[5] ? ` lodged at ${t(m[5])}` : ''} (${t(m[6], ELEMENT)})`],
	[/^旬空:(.+)$/, (m, t, l)=>`Xun void: ${l(m[1])}`],
	[/^遁丁:(.+)$/, (m, t, l)=>`Dun Ding: ${l(m[1])}`],
	[/^旬(.+)·遁丁(.+)·空(.+)$/, (m, t, l)=>`Cycle ${t(m[1])} · Dun Ding ${t(m[2])} · void ${l(m[3])}`],
	[/^(发用不冲日|发用冲日|发用即日支|发用合日)$/, (m)=>({ 发用不冲日: 'Initial Transmission does not clash the day', 发用冲日: 'Initial Transmission clashes the day', 发用即日支: 'Initial Transmission is the Day branch', 发用合日: 'Initial Transmission combines with the day' }[m[1]])],
	[/^初传(.)·日支(.)\(([冲同合平])\)$/, (m, t)=>`Initial Transmission ${t(m[1])} · Day branch ${t(m[2])} (${{ 冲: 'clash', 同: 'same', 合: 'combine', 平: 'neutral' }[m[3]]})`],
	[/^(避)?(小局|大格):(.+)$/, (m, t, l)=>`${m[1] ? 'Avoid ' : ''}${m[1] ? (m[2] === '小局' ? 'minor patterns' : 'major patterns') : (m[2] === '小局' ? 'Minor patterns' : 'Major patterns')}: ${m[3] === '无' ? 'none' : l(m[3])}`],
	[/^(发用|中传|末传|日干):([旺相休囚死长生沐浴冠带临官帝衰病墓绝胎养/]+)$/, (m, t, l)=>`${{ 发用: 'Initial Transmission', 中传: 'Middle Transmission', 末传: 'Final Transmission', 日干: 'Day Stem' }[m[1]]}: ${l(m[2], PHASE, STATE)}`],
	[/^([甲乙丙丁戊己庚辛壬癸])于([子丑寅卯辰巳午未申酉戌亥])=(.+)$/, (m, t)=>`${STEM[m[1]]} at ${BRANCH[m[2]]} = ${t(m[3], PHASE)}`],
	// 奇门
	[/^(值符|值使)(.+)落(.+)\((.+)\)$/, (m, t)=>`${m[1] === '值符' ? 'Zhi Fu' : 'Zhi Shi'} ${t(m[2], DOOR, QM_STAR)} at ${palaces(m[3], t)} (${t(m[4])})`],
	[/^(任意星|任意门|天[一-鿿](?:\/天[一-鿿])*|[休生伤杜景死惊开]门(?:\/[休生伤杜景死惊开]门)*)落(.+)$/, (m, t, l)=>`${m[1].split('/').map((x)=>(/门$/.test(x) && x.length === 2 ? `${DOOR[x[0]]} Gate` : (/^天/.test(x) && has(QM_STAR, x[1]) ? QM_STAR[x[1]] : t(x)))).join(' / ')} at ${m[2] === '任意宫' ? 'any palace' : palaces(m[2], t)}`],
	[/^([休生伤杜景死惊开]门(?:\/[休生伤杜景死惊开]门)*)$/, (m)=>m[1].split('/').map((x)=>`${DOOR[x[0]]} Gate`).join(' / ')],
	[/^([年月日时])柱·(?:干([^·]+))?(?:·?支([^·]+))?$/, (m, t, l)=>`${PILLAR[m[1]]} Pillar · ${[m[2] && `stem ${l(m[2])}`, m[3] && `branch ${l(m[3])}`].filter(Boolean).join(' · ')}`],
	[/^([年月日时])柱=(.+)$/, (m, t)=>`${PILLAR[m[1]]} Pillar = ${t(m[2])}`],
	[/^([年月日时])柱缺失$/, (m)=>`${PILLAR[m[1]]} Pillar missing`],
	[/^(星|门|天干|地干|宫)旺衰:(.+)$/, (m, t, l)=>`${{ 星: 'Star', 门: 'Gate', 天干: 'Heaven stem', 地干: 'Earth stem', 宫: 'Palace' }[m[1]]} strength: ${l(m[2], STATE)}`],
	[/^月令([金木水火土])·(.+)$/, (m, t)=>`Month ${ELEMENT[m[1]]} · ${m[2].split(' ').map((x)=>`${orFail(TRIGRAM[x[0]])} ${t(x.slice(1).replace(/^宫/, ''), STATE)}`).join(', ')}`],
	[/^(.{2,10})值([子丑寅卯辰巳午未申酉戌亥甲乙丙丁戊己庚辛壬癸/]+)$/, (m, t, l)=>`${t(m[1])} at ${l(m[2])}`],
	[/^(正局\(非伏反\)|伏吟局|反吟局)$/, (m)=>({ '正局(非伏反)': 'Regular board (neither Fu Yin nor Fan Yin)', 伏吟局: 'Fu Yin board', 反吟局: 'Fan Yin board' }[m[1]])],
	[/^盘局:(.+)$/, (m, t)=>`Board: ${m[1] === '正局' ? 'regular' : t(m[1])}`],
	[/^旬首(.+?)(?:\(遁(.)\))?·符头(.+)$/, (m, t)=>`Cycle Head ${t(m[1])}${m[2] ? ` (Dun ${t(m[2])})` : ''} · Fu Tou ${t(m[3])}`],
	[/^(暗干|暗支):(.+)$/, (m, t, l)=>`Hidden ${m[1] === '暗干' ? 'stem' : 'branch'}: ${l(m[2])}`],
	[/^([阴阳])遁$/, (m)=>`${m[1] === '阳' ? 'Yang' : 'Yin'} Dun`],
	[/^(?:[阴阳]遁|[一二三四五六七八九/]+局|[上中下]元(?:\/[上中下]元)*)(?:·(?:[一二三四五六七八九/]+局|[上中下]元(?:\/[上中下]元)*))*$/, (m)=>m[0].split('·').map((x)=>(/遁$/.test(x) ? `${x[0] === '阳' ? 'Yang' : 'Yin'} Dun` : (/局$/.test(x) ? `Ju ${x.slice(0, -1).split('/').map((n)=>NUM[n]).join(' / ')}` : `${x.split('/').map((y)=>({ 上元: 'Upper', 中元: 'Middle', 下元: 'Lower' }[y])).join(' / ')} Epoch`))).join(' · ')],
	[/^([坎坤震巽中乾兑艮离]\d宫=[^、]+)(?:、[坎坤震巽中乾兑艮离]\d宫=[^、]+)*$/, (m, t)=>m[0].split('、').map((x)=>{ const q = x.match(/^(.\d)宫=(.+)$/); return `${palaces(q[1], t)} = ${q[2] === '—' ? '—' : (gzOrWords(q[2], t))}`; }).join(', ')],
	// 太乙
	[/^(太乙|文昌|始击|主将|客将|定将|主参|客参|定参|五福|大游|小游|三风|五风|八风):(.+)宫$/, (m, t)=>`${t(m[1])}: palace ${palaces(m[2], t)}`],
	[/^太乙落(.+)宫\(数(.+)\)$/, (m, t)=>`Tai Yi at ${palaces(m[1], t)} (number ${m[2]})`],
	[/^(文昌|始击)落(.+)宫$/, (m, t)=>`${t(m[1])} at ${palaces(m[2], t)}`],
	[/^太乙(.+)宫$/, (m, t)=>`Tai Yi at ${palaces(m[1], t)}`],
	[/^([一-鿿]{2})(\d+|\?)(?:·([一-鿿]{2,3})(\d+|\?))+$/, (m, t)=>m[0].split('·').map((x)=>{ const q = x.match(/^(.+?)(\d+|\?)$/); return `${q[1] === '太乙数' ? 'Tai Yi number' : t(q[1])} ${q[2]}`; }).join(' · ')],
	[/^计神(.)·合神(.)$/, (m, t)=>`Ji Shen ${t(m[1], TRIGRAM)} · He Shen ${t(m[2], TRIGRAM)}`],
	[/^(避)?格局:([掩迫格对提击关囚挟/、]+)$/, (m, t, l)=>`${m[1] ? 'Avoid patterns' : 'Patterns'}: ${l(m[2], TY_KIND)}`],
	[/^(利主|利客)$/, (m)=>(m[1] === '利主' ? 'Favors the host' : 'Favors the guest')],
	[/^([主客定]?)算 (\d+)~(\d+)$/, (m)=>`${m[1] ? `${SUAN[m[1]]} count` : 'Count'} ${m[2]}–${m[3]}`],
	[/^([主客定]?)算([奇偶])$/, (m)=>`${m[1] ? `${SUAN[m[1]]} count` : 'Count'} ${m[2] === '奇' ? 'odd' : 'even'}`],
	[/^([主客定]?)算=(.+)$/, (m)=>`${m[1] ? `${SUAN[m[1]]} count` : 'Count'} = ${m[2]}`],
	[/^主(\d+)·客(\d+)·定(.+)$/, (m)=>`Host ${m[1]} · Guest ${m[2]} · Set ${m[3]}`],
	[/^(主客将同宫|主将同太乙|客将同太乙)$/, (m)=>({ 主客将同宫: 'Host and Guest Generals in the same palace', 主将同太乙: 'Host General with Tai Yi', 客将同太乙: 'Guest General with Tai Yi' }[m[1]])],
	[/^([一-鿿])宫有神$/, (m, t)=>`Any spirit in ${t(m[1], TRIGRAM)} palace`],
	[/^([一-鿿])宫有(.+)$/, (m, t, l)=>`${l(m[2])} in ${t(m[1], TRIGRAM)} palace`],
	[/^([一-鿿])宫:(.+)$/, (m, t, l)=>`${t(m[1], TRIGRAM)} palace: ${l(m[2])}`],
	[/^太乙临(门户|正宫|间神)(?:\((.+)\))?$/, (m, t, l)=>`Tai Yi at ${{ 门户: 'a Gate palace', 正宫: 'a Cardinal palace', 间神: 'an Intervening Spirit' }[m[1]]}${m[2] ? ` (${l(m[2], TRIGRAM)})` : ''}`],
	[/^太乙临(.)(?:\((门户|正宫|间神)\))?$/, (m, t)=>`Tai Yi at ${t(m[1], TRIGRAM)}${m[2] ? ` (${t(m[2])})` : ''}`],
	[/^(文昌|始击)([同对邻])太乙$/, (m, t)=>`${t(m[1])} ${{ 同: 'with', 对: 'opposite', 邻: 'next to' }[m[2]]} Tai Yi`],
	[/^(文昌|始击)(.)·太乙(.)$/, (m, t)=>`${t(m[1])} ${t(m[2], TRIGRAM)} · Tai Yi ${t(m[3], TRIGRAM)}`],
	[/^(主算|客算|定算)(数理)?:(.+)$/, (m, t, l)=>`${SUAN[m[1][0]]} count: ${l(m[3])}`],
	[/^(始击|太乙)分野·([卦门州气]):(.+)$/, (m, t, l)=>`${t(m[1])} field · ${{ 卦: 'trigram', 门: 'gate', 州: 'province', 气: 'qi' }[m[2]]}: ${l(m[3], TRIGRAM)}`],
	[/^(始击|太乙)(\d+)宫:(.)卦·(.+)·(.+)·(.+)气$/, (m, t)=>`${t(m[1])} palace ${m[2]}: ${t(m[3], TRIGRAM)} trigram · ${t(m[4])} · ${t(m[5])} · ${t(m[6])} qi`],
	[/^(始击|太乙):非正宫,无分野$/, (m, t)=>`${t(m[1])}: not a Cardinal palace, so no field`],
	[/^(五子元|三元):(.+?)(?:\((.+)\))?$/, (m, t, l)=>`${m[1] === '三元' ? 'Three Epochs' : 'Five Zi Epochs'}: ${l(m[2])}${m[3] ? ` (${/^积/.test(m[3]) ? `count ${m[3].slice(1)}` : t(m[3])})` : ''}`],
	[/^([年月日时])柱(.{2})·(.+)\((.)\)$/, (m, t)=>`${PILLAR[m[1]]} Pillar ${t(m[2])} · ${t(m[3])} (${t(m[4], ELEMENT)})`],
	// 紫微
	[/^五行局:(.+)$/, (m, t, l)=>`Five Element Bureau: ${l(m[1], ELEMENT)}`],
	[/^(命宫|身宫):([子丑寅卯辰巳午未申酉戌亥/]+)$/, (m, t, l)=>`${TERM[m[1]]}: ${l(m[2])}`],
	[/^命宫在(.)\((.+)\)$/, (m, t)=>`Life Palace at ${t(m[1])} (${zwPalace(m[2], t)})`],
	[/^(.+?)空宫$/, (m, t)=>`${zwPalace(m[1], t)} empty`],
	[/^(.+?)有正曜$/, (m, t)=>`${zwPalace(m[1], t)} has main stars`],
	[/^(.+?)正曜(\d+)枚$/, (m, t)=>`${zwPalace(m[1], t)}: ${m[2]} main star${m[2] === '1' ? '' : 's'}`],
	[/^命宫正曜:(.+)$/, (m, t, l)=>`Life Palace main stars: ${l(m[1], ZW_STAR)}`],
	[/^身宫\((.)\)正曜:(.+)$/, (m, t, l)=>`Body Palace (${t(m[1])}) main stars: ${l(m[2], ZW_STAR)}`],
	[/^(命宫|身宫)有:(.+)$/, (m, t, l)=>`${TERM[m[1]]} has: ${l(m[2], ZW_STAR)}`],
	[/^命宫(?:十二)?长生:(.+)$/, (m, t, l)=>`Life Palace growth phase: ${l(m[1], PHASE)}`],
	[/^(.{2,4})同宫(.{2,4})$/, (m, t)=>`${t(m[1], ZW_STAR)} in the same palace as ${t(m[2], ZW_STAR)}`],
	[/^(.+)·(.+)同在(.+)$/, (m, t, l)=>`${t(m[1], ZW_STAR)} and ${t(m[2], ZW_STAR)} both in ${l(m[3])}`],
	[/^(.+)\((.+)\)·(.+)\((.+)\)不同宫$/, (m, t, l)=>`${t(m[1], ZW_STAR)} (${l(m[2])}) and ${t(m[3], ZW_STAR)} (${l(m[4])}) in different palaces`],
	[/^化([禄权科忌])=(.+)$/, (m, t, l)=>`Hua ${HUA[m[1]]} = ${l(m[2], ZW_STAR)}`],
	[/^生年化([禄权科忌]):(.+)$/, (m, t)=>`Birth-year Hua ${HUA[m[1]]}: ${t(m[2], ZW_STAR)}`],
	[/^化([禄权科忌])入(.+)$/, (m, t)=>`Hua ${HUA[m[1]]} enters ${palaces(m[2], t)}`],
	[/^化([禄权科忌])(坐命|照命|不犯命)$/, (m)=>`Hua ${HUA[m[1]]} ${{ 坐命: 'in the Life Palace', 照命: 'facing the Life Palace', 不犯命: 'stays off the Life Palace' }[m[2]]}`],
	[/^化([禄权科忌])\((.+)\)落([^;]+)(?:;命宫(.))?$/, (m, t)=>`Hua ${HUA[m[1]]} (${t(m[2], ZW_STAR)}) at ${palaces(m[3], t)}${m[4] ? `; Life Palace at ${t(m[4])}` : ''}`],
	[/^(.+?)亮度:(.+)$/, (m, t, l)=>`${t(m[1], ZW_STAR)} brightness: ${m[2] === '(无值)' ? 'none' : l(m[2], DIGNITY)}`],
	[/^(命主|身主|斗君):(.+)$/, (m, t, l)=>`${{ 命主: 'Life Ruler', 身主: 'Body Ruler', 斗君: 'Dou Jun' }[m[1]]}: ${l(m[2], ZW_STAR)}`],
	[/^斗君在(.)$/, (m, t)=>`Dou Jun at ${t(m[1])}`],
	[/^(.+?)三方(会齐|会|不会)(.+)$/, (m, t, l)=>`${zwPalace(m[1], t)} triad ${{ 会齐: 'has all of', 会: 'has', 不会: 'does not have' }[m[2]]} ${l(m[3], ZW_STAR)}`],
	[/^(.+?)三方四正会:(.+)$/, (m, t, l)=>`${zwPalace(m[1], t)} triad and opposite: ${m[2] === '无' ? 'none' : l(m[2], ZW_STAR)}`],
	[/^(.+?)三方六([吉煞])([≥≤])(\d+)$/, (m, t)=>`${zwPalace(m[1], t)} triad: six ${m[2] === '吉' ? 'auspicious' : 'malefic'} stars ${m[3]} ${m[4]}`],
	[/^(.+?)三方六([吉煞]):(.+)\((\d+)颗\)$/, (m, t, l)=>`${zwPalace(m[1], t)} triad, six ${m[2] === '吉' ? 'auspicious' : 'malefic'} stars: ${m[3] === '无' ? 'none' : l(m[3], ZW_STAR)} (${m[4]})`],
	[/^(空劫不犯命|空劫坐命|空劫会命)$/, (m)=>({ 空劫不犯命: 'Di Kong and Di Jie stay off the Life Palace', 空劫坐命: 'Di Kong or Di Jie in the Life Palace', 空劫会命: 'Di Kong or Di Jie in the Life triad' }[m[1]])],
	[/^空劫落:(.+);命宫(.)$/, (m, t, l)=>`Di Kong and Di Jie at: ${m[1] === '无' ? 'none' : l(m[1])}; Life Palace at ${t(m[2])}`],
	[/^候选年忌\((.+)\)落(.+);本命命宫(.)\(冲(.)\)$/, (m, t, l)=>`Candidate year Ji (${t(m[1])}) at ${l(m[2])}; natal Life Palace ${t(m[3])} (clash ${t(m[4])})`],
	[/^候选命宫(合|六合|三合|同)?本命命宫$/, (m)=>`Candidate Life Palace ${{ 合: 'in harmony with', 六合: 'in Six Harmony with', 三合: 'in Three Harmony with', 同: 'same as' }[m[1]] || 'and'} the natal Life Palace`],
	[/^候选命宫(.)·本命命宫(.)\((.+)\)$/, (m, t)=>`Candidate Life Palace ${t(m[1])} · natal Life Palace ${t(m[2])} (${{ 六合: 'Six Harmony', 三合: 'Three Harmony', 同支: 'same branch', 无合: 'no harmony' }[m[3]] || t(m[3])})`],
	[/^(避)?格局:(.+?)(…)?(\(不破\)|\(已破\))?$/, (m, t, l)=>`${m[1] ? 'Avoid patterns' : 'Patterns'}: ${m[2] === '无' ? 'none' : m[2].split(/[/、]/).map((x)=>(/\(破\)$/.test(x) ? `${t(x.slice(0, -3))} (broken)` : t(x))).join(/、/.test(m[2]) ? ', ' : ' / ')}${m[3] || ''}${m[4] ? (m[4] === '(不破)' ? ' (intact)' : ' (broken)') : ''}`],
	[/^(.+?)干化([禄权科忌])(入命|自化)$/, (m, t)=>`${zwPalace(m[1], t)} stem Hua ${HUA[m[2]]} ${m[3] === '入命' ? 'enters the Life Palace' : 'transforms in place'}`],
	[/^(.+?)干(.)化([禄权科忌])=(.+)\(落(.+)\)$/, (m, t)=>`${zwPalace(m[1], t)} stem ${t(m[2])}, Hua ${HUA[m[3]]} = ${t(m[4], ZW_STAR)} (at ${palaces(m[5], t)})`],
	[/^(.+?):未找到$/, (m, t)=>`${zwPalace(m[1], t)}: not found`],
	[/^(.+?)未定位$/, (m, t)=>`${zwPalace(m[1], t)} not placed`],
	[/^身宫=(.+)\((.+)\)$/, (m, t)=>`Body Palace = ${zwPalace(m[1], t)} (${t(m[2])})`],
	[/^身宫:(.+)$/, (m, t)=>`Body Palace: ${palaces(m[1], t)}`],
	[/^来因:(.+)$/, (m, t)=>`Origin: ${palaces(m[1], t)}`],
	[/^来因宫:(.+)\(年干(.)\)$/, (m, t)=>`Origin Palace: ${palaces(m[1], t)} (Year Stem ${t(m[2])})`],
	[/^(命宫|兄弟|夫妻|子女|财帛|疾厄|迁移|交友|仆役|奴仆|官禄|田宅|福德|父母)宫?:([长生沐浴冠带临官帝旺衰病死墓绝胎养/]+)$/, (m, t, l)=>`${zwPalace(m[1], t)}: ${l(m[2], PHASE)}`],
	[/^(命宫|兄弟|夫妻|子女|财帛|疾厄|迁移|交友|仆役|奴仆|官禄|田宅|福德|父母)宫?=(.+)$/, (m, t)=>`${zwPalace(m[1], t)} = ${t(m[2], PHASE)}`],
	[/^(命宫|兄弟|夫妻|子女|财帛|疾厄|迁移|交友|仆役|奴仆|官禄|田宅|福德|父母)宫?在([子丑寅卯辰巳午未申酉戌亥?/]+)(?:\((.*)\))?$/, (m, t, l)=>`${zwPalace(m[1], t)} at ${l(m[2])}${m[3] ? ` (${t(m[3])})` : ''}`],
];
// 写法宽的几条:只在别的对照都落空后才试(页面上的普通句子也可能长这样)
const LOOSE_RULES = [
	[/^(.{2,4})在([子丑寅卯辰巳午未申酉戌亥?/]+)$/, (m, t, l)=>`${t(m[1], ZW_STAR)} at ${l(m[2])}`],
	[/^(.{2,4})在(.+)$/, (m, t)=>`${t(m[1], ZW_STAR)} in ${palaces(m[2], t)}`],
	[/^(.{2,4})落(.+)$/, (m, t)=>`${t(m[1], ZW_STAR)} at ${m[2] === '(未安)' || m[2] === '未安' ? 'no palace' : palaces(m[2], t)}`],
	[/^(.{2,4}?)((?:庙|旺|得地|地|闲|失|得|利益|利|平和|平|不得地|不|落陷|陷)(?:\/(?:庙|旺|得地|地|闲|失|得|利益|利|平和|平|不得地|不|落陷|陷))*)$/, (m, t, l)=>`${t(m[1], ZW_STAR)}: ${l(m[2], DIGNITY)}`],
	[/^(.)年四化$/, (m, t)=>`${t(m[1])} year Four Transformations`],
	[/^禄(.+) 权(.+) 科(.+) 忌(.+)$/, (m, t)=>`Lu ${t(m[1])} · Quan ${t(m[2])} · Ke ${t(m[3])} · Ji ${t(m[4])}`],
	[/^命宫([子丑寅卯辰巳午未申酉戌亥?])·(.+)$/, (m, t)=>`Life Palace ${t(m[1])} · ${m[2] === '空宫' ? 'empty' : (m[2].length === 4 && !has(TERM, m[2]) ? `${t(m[2].slice(0, 2))}, ${t(m[2].slice(2))}` : t(m[2]))}`],
	// 通式
	[/^([^:]{1,8}):(.+)$/, (m, t, l)=>`${t(m[1])}: ${m[2] === '无' ? 'none' : l(m[2], QM_GOD)}`],
	[/^.{1,60}$/, (m, t, l)=>l(m[0], QM_GOD)],
];
function gzOrWords(s, t){ try{ return t(s, QM_GOD); }catch(e){ return [...s].map((c)=>t(c, QM_GOD, QM_STAR, DOOR)).join(' '); } }

// qimen:在奇门 / 三式的择日页。单字「虎 / 蛇 / 地」只有在那里才是八神;黄历里是生肖、紫微里是亮度,不猜
export function zeriCondEn(core, word, loose, qimen){
	const RULES = loose ? LOOSE_RULES : EXACT_RULES;
	if(!core || core.length > 160 || !CJK.test(core)){ return undefined; }
	const s = core.replace(/：/g, ':').replace(/；/g, ';').replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ',');
	const t = makeTerm(word);
	const l = listOf(t);
	// 尾注:@宫 / @柱 / @时支、(全部)
	const m = s.match(/^([^@]+?)(?:@([^()@]+))?(\(全部\)|\(全\))?$/);
	if(!m || (!qimen && [...m[1]].length === 1 && has(QM_GOD, m[1]))){ return undefined; }
	let tail = '';
	try{
		if(m[2]){
			if(/^[年月日时]+$/.test(m[2])){ tail += ` (${[...m[2]].map((x)=>PILLAR[x]).join(', ')} Pillar${m[2].length > 1 ? 's' : ''})`; }
			else if(/^[子丑寅卯辰巳午未申酉戌亥]+$/.test(m[2])){ tail += ` (${[...m[2]].map((x)=>BRANCH[x]).join(', ')} hour${m[2].length > 1 ? 's' : ''})`; }
			else { tail += ` at ${palaces(m[2], t)}`; }
		}
		if(m[3]){ tail += ' (all)'; }
	}catch(e){ if(e !== FAIL){ throw e; } return undefined; }
	for(let i = 0; i < RULES.length; i += 1){
		const hit = RULES[i][0].exec(m[1]);
		if(!hit){ continue; }
		try{
			const out = RULES[i][1](hit, t, l);
			if(out && !CJK.test(out)){ return `${out}${tail}`; }
		}catch(e){ if(e !== FAIL){ throw e; } }
	}
	return undefined;
}
