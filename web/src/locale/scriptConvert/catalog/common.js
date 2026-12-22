// 句式共用的词表与小函数(干支 / 卦名 / 星座 / 数字 / 六壬太乙塔罗等各家用语)
// 从 enCatalog.js 按职责拆出(门面保留原导入路径与对外导出;读源码的检查读「子模块 + 门面」全集,见 scripts/source-sets.json)。

// 模板:[正则, 替换串或函数(m, tr)];tr(片段) = 再查一次对照(整段 / 模板),对不上回 undefined
export const CN_DIGIT = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
// 一 ~ 九十九的中文数字 → 阿拉伯数字
// 一 ~ 九十九;写法不合(一二 / 十十 / 九九)→ undefined,调用方据此不出译文
const CN_NUM_RE = /^(?:[一二三四五六七八九]|十[一二三四五六七八九]?|[二三四五六七八九]十[一二三四五六七八九]?)$/;
export function cnNum(t){
	if(!CN_NUM_RE.test(t)){ return undefined; }
	if(t === '十'){ return 10; }
	const i = t.indexOf('十');
	if(i < 0){ return CN_DIGIT[t]; }
	return (i === 0 ? 1 : CN_DIGIT[t[0]]) * 10 + (t[i + 1] ? CN_DIGIT[t[i + 1]] : 0);
}
export const SPEED = { 平均: 'average', 慢速: 'slow', 快速: 'fast', 停滞: 'stationary' };
export const DIR = { 东: 'E', 西: 'W', 南: 'S', 北: 'N' };
// 盘面单字简称(盘上单字不换,带度数的标签里才换)
export const POINT = { 日: 'Sun', 月: 'Moon', 水: 'Mercury', 金: 'Venus', 火: 'Mars', 木: 'Jupiter', 土: 'Saturn',
	天: 'Uranus', 海: 'Neptune', 冥: 'Pluto', 北交: 'North Node', 南交: 'South Node', 福点: 'Fortune' };
export const SIGN = { 白羊: 'Aries', 金牛: 'Taurus', 双子: 'Gemini', 巨蟹: 'Cancer', 狮子: 'Leo', 处女: 'Virgo',
	天秤: 'Libra', 天蝎: 'Scorpio', 射手: 'Sagittarius', 摩羯: 'Capricorn', 水瓶: 'Aquarius', 双鱼: 'Pisces' };
export const SUIT = { 权杖: 'Wands', 圣杯: 'Cups', 宝剑: 'Swords', 星币: 'Pentacles', 钱币: 'Pentacles' };
export const PAIR_HEAD_VERB = /^[不未非无没入选拿把对向从用含连按跟]/;
export const PAIR_TAIL_PARTICLE = /[与和及或问入含于以在对向的给跟]$/;
export const COURT = { 公主: 'Princess', 王子: 'Prince', 侍从: 'Page', 骑士: 'Knight', 王后: 'Queen', 皇后: 'Queen', 国王: 'King' };
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const pad2 = (n)=>`${n}`.padStart(2, '0');
// 公历年月日 → ISO(月日不合法的不认;二月一律放宽到 29,不按年份判闰,历史年份另有儒略历口径)
export const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function isoDate(y, mo, d){
	const M = +mo; const D = +d;
	return M >= 1 && M <= 12 && D >= 1 && D <= MONTH_DAYS[M - 1] ? `${y}-${pad2(M)}-${pad2(D)}` : undefined;
}
export const HAS_OWN = Object.prototype.hasOwnProperty;
// 农历:月名(正 / 冬 / 腊 与数字月)、日名(初一 ~ 三十)、〇 写的年份
export const LUNAR_MON = { 正: 1, 冬: 11, 腊: 12 };
export const ordinal = (n)=>`${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
export const lunarMonth = (t)=>(HAS_OWN.call(LUNAR_MON, t) ? LUNAR_MON[t] : cnNum(t));
export function lunarDay(t){
	if(t[0] === '初'){ return cnNum(t.slice(1)); }
	if(t[0] === '廿'){ return 20 + cnNum(t.slice(1)); }
	return t === '二十' ? 20 : t === '三十' ? 30 : cnNum(t);
}
export const STEM_PY = { 甲: 'Jia', 乙: 'Yi', 丙: 'Bing', 丁: 'Ding', 戊: 'Wu', 己: 'Ji', 庚: 'Geng', 辛: 'Xin', 壬: 'Ren', 癸: 'Gui' };
export const BRANCH_PY = { 子: 'Zi', 丑: 'Chou', 寅: 'Yin', 卯: 'Mao', 辰: 'Chen', 巳: 'Si', 午: 'Wu', 未: 'Wei', 申: 'Shen', 酉: 'You', 戌: 'Xu', 亥: 'Hai' };
export const LUNAR_M_RE = '(闰)?(正|冬|腊|十[一二]|[二三四五六七八九十])月';
export const LUNAR_D_RE = '(初[一二三四五六七八九十]|十[一二三四五六七八九]|二十|廿[一二三四五六七八九]|三十)';
const CN_YEAR_DIGIT = { 〇: 0, 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
export const cnYear = (t)=>Array.from(t).map((c)=>CN_YEAR_DIGIT[c]).join('');
export const pointName = (t, tr)=>(HAS_OWN.call(POINT, t) ? POINT[t] : tr(t));
// 两段都译得出来才拼句(任一段对不上 → undefined,整段保持原文);第二段传 '' = 只要第一段
export const ZODIAC_EN = { 鼠: 'Rat', 牛: 'Ox', 虎: 'Tiger', 兔: 'Rabbit', 龙: 'Dragon', 蛇: 'Snake', 马: 'Horse', 羊: 'Goat', 猴: 'Monkey', 鸡: 'Rooster', 狗: 'Dog', 猪: 'Pig' };
// 后天八卦方位(九宫):坎(北) / 乾(西北)…;五黄入中时记作「中宫」
export const TRI_DIR = '(?:[乾坎艮震巽离坤兑]\\((?:东|南|西|北|东北|东南|西北|西南)\\)|中宫)';
export const ok = (v)=>v !== undefined && v !== null;
// 句式里取一小段的译文:没有中文的原样用;有中文却译不出 → 整句不换(byPattern 接住,继续试下一条)
export const PATTERN_MISS = { patternMiss: true };
export const need = (tr, t)=>{
	if(!/[\u3400-\u9fff]/.test(t)){ return t; }
	const v = tr(t);
	if(!ok(v)){ throw PATTERN_MISS; }
	return v;
};
export const both = (a, b, fn)=>(ok(a) && (b === '' || ok(b)) ? fn(a, b) : undefined);
export const orLead = (o, t)=>(o ? `or ${t.replace(/^Lord/, 'lord')}` : t);   // 星名首字母照旧大写
export const ELEM4_EN = { 火: 'Fire', 水: 'Water', 风: 'Air', 土: 'Earth' };   // 塔罗四元素
export const DIR_EN8 = { 东: 'E', 南: 'S', 西: 'W', 北: 'N', 东北: 'NE', 西北: 'NW', 东南: 'SE', 西南: 'SW' };
export const GUA8_PY = { 乾: 'Qian', 坎: 'Kan', 艮: 'Gen', 震: 'Zhen', 巽: 'Xun', 离: 'Li', 坤: 'Kun', 兑: 'Dui' };
export const MODE3_EN = { 本位: 'Cardinal', 固定: 'Fixed', 变动: 'Mutable' };
export const GRAHA_EN = { 日: 'Sun', 月: 'Moon', 火: 'Mars', 水: 'Mercury', 木: 'Jupiter', 金: 'Venus', 土: 'Saturn', 命: 'Lagna' };
export const ORD = (n)=>{ const k = Number(n); const t = k % 100; return `${k}${t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[k % 10] || 'th'}`; };
export const TRAD_XIU = { 婁: '娄', 參: '参', 張: '张', 虛: '虚', 畢: '毕', 軫: '轸' };
export const GZ_PY = (c)=>STEM_PY[c] || BRANCH_PY[c];
export const TAIYI_T2S = { 擊: '击', 內: '内', 將: '将', 參: '参', 驚: '惊', 傷: '伤', 開: '开', 沒: '没', 廢: '废', 陰: '阴', 陽: '阳', 筭: '算', 與: '与', 東: '东', 際: '际', 會: '会', 國: '国', 師: '师', 帥: '帅', 單: '单', 宮: '宫', 對: '对', 於: '于', 貴: '贵', 陳: '陈', 龍: '龙', 飛: '飞', 鳥: '鸟', 確: '确', 關: '关', 離: '离', 門: '门', 風: '风', 雲: '云', 亂: '乱', 飢: '饥', 財: '财', 祿: '禄', 縣: '县', 閉: '闭' };
export const TAROT_RANK = { 一: 'Ace', 二: 'Two', 三: 'Three', 四: 'Four', 五: 'Five', 六: 'Six', 七: 'Seven', 八: 'Eight', 九: 'Nine', 十: 'Ten' };
export const ELEM5_EN = { 木: 'Wood', 火: 'Fire', 土: 'Earth', 金: 'Metal', 水: 'Water' };
export const WXQ_EN = { 旺: 'Prosperous', 相: 'Strong', 休: 'Resting', 囚: 'Imprisoned', 死: 'Dead' };
export const XIU_PY = { 角: 'Jiao', 亢: 'Kang', 氐: 'Di', 房: 'Fang', 心: 'Xin', 尾: 'Wei', 箕: 'Ji', 斗: 'Dou', 牛: 'Niu', 女: 'Nü', 虚: 'Xu', 危: 'Wei', 室: 'Shi', 壁: 'Bi',
	奎: 'Kui', 娄: 'Lou', 胃: 'Wei', 昴: 'Mao', 毕: 'Bi', 觜: 'Zi', 参: 'Shen', 井: 'Jing', 鬼: 'Gui', 柳: 'Liu', 星: 'Xing', 张: 'Zhang', 翼: 'Yi', 轸: 'Zhen' };

// 奇门天干物象:「色·质」→ [色 + 质, 举例]
export const QM_GAN_XIANG = {
	'亮绿·硬木': ['bright green, hard wood', 'a large tree, armor or anything closely guarded'],
	'暗绿·软植': ['dark green, soft plants', 'greenery, flowers, gourds or rope'],
	'大红·光源': ['bright red, light source', 'a lamp or a round glowing object'],
	'暗红·尖锐': ['dark red, sharp', 'candles, knife tips or tickets and receipts'],
	'棕色·容器': ['brown, container', 'cabinets, money, soil and stone, or large cuts of meat'],
	'暗棕·弯曲': ['dark brown, curved', 'trash, pipes or dirt in low places'],
	'黄白·金属': ['yellow-white, metal', 'knives and swords, metalware or hard sharp objects'],
	'金黄·小金': ['golden, small metal', 'jewelry, copper coins, pills or granules'],
	'亮蓝·净水': ['bright blue, clean water', 'purified water, a fish tank or flowing liquid'],
	'蓝黑·浑水': ['blue-black, murky water', 'alcohol, sewage, murky rotten matter or shoes'],
};
export const QM_SUBST = { '水盆代龙（辰）': 'a water basin for the Dragon (Chen)', '红烛代蛇（巳）': 'a red candle for the Snake (Si)', '猫科代虎（寅）': 'a cat figure for the Tiger (Yin)' };
export const QM_KIN = { 父母长辈: 'Parents & Elders', 兄弟同辈: 'Siblings & Peers', 自己: 'Self', 子女晚辈: 'Children & Juniors' };
export const DIR_EN = { 东: 'East', 南: 'South', 西: 'West', 北: 'North', 东南: 'Southeast', 东北: 'Northeast', 西南: 'Southwest', 西北: 'Northwest', 内: 'Inner', 中: 'Center' };
export const lcFirst = (t)=>t.charAt(0).toLowerCase() + t.slice(1);
// 部位 / 分野清单(「手臂、肩、肺」「瑞典、普鲁士、(波兰)」):单字多义,只在整串全是同类词时才译
export const BODY_EN = { 头: 'head', 脸: 'face', 眼: 'eyes', 鼻: 'nose', 耳: 'ears', 喉: 'throat', 颈: 'neck', 甲状腺: 'thyroid', 手臂: 'arms', 肩: 'shoulders', 肺: 'lungs', 神经: 'nerves', 气管: 'trachea', 胃: 'stomach', 胸: 'chest', 子宫: 'womb', 卵巢: 'ovaries', 牙: 'teeth', 心脏: 'heart', 脊椎: 'spine', 背: 'back', 脊髓: 'spinal cord', 小肠: 'small intestine', 胰: 'pancreas', 脾: 'spleen', 腹: 'abdomen', 十二指肠: 'duodenum', 下背: 'lower back', 肾: 'kidneys', 静脉: 'veins', 生殖: 'reproductive organs', 排泄: 'excretory organs', 结肠: 'colon', 膀胱: 'bladder', 摄护腺: 'prostate', 大腿: 'thighs', 臀: 'hips', 坐骨神经: 'sciatic nerve', 肝: 'liver', 动脉: 'arteries', 膝: 'knees', 关节: 'joints', 胆囊: 'gallbladder', 头发: 'hair', 皮肤: 'skin', 骨: 'bones', 骨骼: 'bones', 小腿: 'calves', 踝: 'ankles', 血液循环: 'circulation', 神经系统: 'nervous system', 肌肉: 'muscles', 生殖排泄: 'reproductive and excretory organs', 循环: 'circulation', 脚: 'feet', 脚掌: 'soles of the feet', 淋巴: 'lymphatic system' };
// 六十四卦名(单字卦名多义,只在卦画后 / 卦名表里用;繁简同收)
const HEX_NAMES = '乾Qian 坤Kun 屯Zhun 蒙Meng 需Xu 讼Song 师Shi 比Bi 小畜Xiao Chu 履Lü 泰Tai 否Pi 同人Tong Ren 大有Da You 谦Qian 豫Yu 随Sui 蛊Gu 临Lin 观Guan 噬嗑Shi He 贲Bi 剥Bo 复Fu 无妄Wu Wang 大畜Da Chu 颐Yi 大过Da Guo 坎Kan 离Li 咸Xian 恒Heng 遁Dun 大壮Da Zhuang 晋Jin 明夷Ming Yi 家人Jia Ren 睽Kui 蹇Jian 解Xie 损Sun 益Yi 夬Guai 姤Gou 萃Cui 升Sheng 困Kun 井Jing 革Ge 鼎Ding 震Zhen 艮Gen 渐Jian 归妹Gui Mei 丰Feng 旅Lü 巽Xun 兑Dui 涣Huan 节Jie 中孚Zhong Fu 小过Xiao Guo 既济Ji Ji 未济Wei Ji 訟Song 師Shi 謙Qian 隨Sui 蠱Gu 臨Lin 觀Guan 賁Bi 剝Bo 復Fu 無妄Wu Wang 頤Yi 大過Da Guo 離Li 恆Heng 大壯Da Zhuang 晉Jin 損Sun 漸Jian 歸妹Gui Mei 豐Feng 兌Dui 渙Huan 節Jie 小過Xiao Guo 既濟Ji Ji 未濟Wei Ji';
export const HEX_SIMP = { 兌: '兑', 離: '离' };
export const STAGE12_EN = { 长生: 'Chang Sheng', 沐浴: 'Mu Yu', 冠带: 'Guan Dai', 临官: 'Lin Guan', 帝旺: 'Di Wang', 衰: 'Shuai', 病: 'Bing', 死: 'Si', 墓: 'Mu', 绝: 'Jue', 絕: 'Jue', 胎: 'Tai', 养: 'Yang' };
export const LR_PAGES = ['liureng', 'sanshiunited', 'zeri'];
export const TAROT_UNIT = { 日: 'day', 周: 'week', '时辰/小时': 'hour', 月: 'month', 年: 'year' };
export const TAROT_PLANET = { 日: 'Sun', 月: 'Moon', 火: 'Mars', 水: 'Mercury', 木: 'Jupiter', 金: 'Venus', 土: 'Saturn', 太阳: 'Sun', 月亮: 'Moon', 火星: 'Mars', 水星: 'Mercury', 木星: 'Jupiter', 金星: 'Venus', 土星: 'Saturn' };
export const WEEK_EN = { 一: 'Monday', 二: 'Tuesday', 三: 'Wednesday', 四: 'Thursday', 五: 'Friday', 六: 'Saturday', 日: 'Sunday' };
const TAROT_THEME = { '行动/意志': 'action / will', '情感/关系': 'feeling / relationships', '思维/沟通': 'thought / communication', '物质/现实': 'material / practical', 发起: 'initiating', 坚持: 'sustaining', 变通: 'adapting' };
// 对读视线的单句
export const tarotGaze = (x, tr)=>{
	let m;
	if((m = x.match(/^(.+)直视观者——邀请自省,讯息指向问者本人$/))){ return `${need(tr, m[1])} looks straight at the viewer: an invitation to reflect, with the message aimed at the querent`; }
	if((m = x.match(/^(.+)面向右侧的(.+)——向其注入能量$/))){ return `${need(tr, m[1])} faces ${need(tr, m[2])} on the right and gives it energy`; }
	if((m = x.match(/^(.+)背向(.+)——正离开其所代表的处境$/))){ return `${need(tr, m[1])} turns away from ${need(tr, m[2])}, leaving the situation it stands for`; }
	if((m = x.match(/^(.+)面向左侧的(.+)——回望并承接其能量$/))){ return `${need(tr, m[1])} faces ${need(tr, m[2])} on the left, looking back and receiving its energy`; }
	if((m = x.match(/^(.+)望向更右——越过此对望向下一步$/))){ return `${need(tr, m[1])} looks further right, past this pair to the next step`; }
	return undefined;
};
// 综合摘要的单项
export const tarotSum = (x, tr)=>{
	const el = (t, sep)=>t.split(sep).map((c)=>ELEM4_EN[c]);
	let m;
	if((m = x.match(/^花色[:：]权杖(\d+) 圣杯(\d+) 宝剑(\d+) 钱币(\d+) \| 大牌(\d+) 宫廷(\d+)$/))){ return `Suits: Wands ${m[1]}, Cups ${m[2]}, Swords ${m[3]}, Pentacles ${m[4]} | Major ${m[5]}, Court ${m[6]}`; }
	if((m = x.match(/^元素[:：]火(\d+) 水(\d+) 风(\d+) 土(\d+)$/))){ return `Elements: Fire ${m[1]}, Water ${m[2]}, Air ${m[3]}, Earth ${m[4]}`; }
	if((m = x.match(/^主导元素[:：]([火水风土])\((.+)\)$/))){ return `Dominant element: ${ELEM4_EN[m[1]]} (${TAROT_THEME[m[2]]})`; }
	if((m = x.match(/^正逆[:：]正位(\d+) 逆位(\d+)$/))){ return `Upright ${m[1]}, reversed ${m[2]}`; }
	if((m = x.match(/^极性[:：]阳\(火风\)(\d+) 阴\(水土\)(\d+)→(.+)$/))){ return `Polarity: yang (Fire/Air) ${m[1]}, yin (Water/Earth) ${m[2]} → ${need(tr, m[3])}`; }
	if((m = x.match(/^大牌占比[:：](\d+)%(\(大牌多→命运\/重大主题\))?$/))){ return `Major Arcana: ${m[1]}%${m[2] ? ' (many → fate / major themes)' : ''}`; }
	if((m = x.match(/^三态[:：]本位(\d+) 固定(\d+) 变动(\d+)→偏(本位|固定|变动)\((.+)\)$/))){ return `Modes: Cardinal ${m[1]}, Fixed ${m[2]}, Mutable ${m[3]} → mostly ${MODE3_EN[m[4]]} (${TAROT_THEME[m[5]]})`; }
	if((m = x.match(/^(同类同现|异类同现) (.+)=(气机相生|相制费力)$/))){ const l = m[2].split('/').map((p)=>el(p, '+').join(' + ')); return `${m[1] === '同类同现' ? 'Friendly elements together' : 'Opposed elements together'}: ${l.join(' / ')} → ${m[3] === '气机相生' ? 'they support each other' : 'they restrain each other and cost effort'}`; }
	if((m = x.match(/^缺([火水风土](?:、[火水风土])*)=缺该性质$/))){ return `Missing ${el(m[1], '、').join(', ')} → those qualities are lacking`; }
	if((m = x.match(/^重复数字[:：](.+)$/))){ const l = m[1].split('、').map((p)=>{ const g = p.match(/^(.+)×(\d+)$/); const n = g && (TAROT_RANK[g[1]] || need(tr, g[1])); return n ? `${n} ×${g[2]}` : undefined; }); return l.every(Boolean) ? `Repeated numbers: ${l.join(', ')}` : undefined; }
	if(/^逆位诊断[:：]/.test(x)){ const r = tr(x.replace(/^逆位诊断[:：]/, '')); return r === undefined || r === null ? undefined : `Reversals: ${r.replace(/\.$/, '')}`; }
	return need(tr, x);
};
// 六壬判据行的单项
const LR_KEY = { 日干: 'Day stem', 日支: 'Day branch', 德干: 'Virtue stem', 德寄支: 'Virtue lodges at', 刑支系: 'Punishment branches', 初传: 'First transmission', 中传: 'Middle transmission', 末传: 'Last transmission', 发用: 'Initial transmission' };
const lrGz = (c)=>STEM_PY[c] || BRANCH_PY[c] || (c === '—' ? '—' : undefined);
export const lrFact = (x, tr)=>{
	let m;
	if((m = x.match(/^(日干|日支|德干|德寄支|刑支系|初传|中传|末传|发用)[:：]([^（]+)(?:（([木火土金水—])）)?$/))){ const l = m[2].split('、').map(lrGz); return l.every(Boolean) ? `${LR_KEY[m[1]]}: ${l.join(', ')}${m[3] ? ` (${ELEM5_EN[m[3]] || m[3]})` : ''}` : undefined; }
	if((m = x.match(/^德刑五行[:：]德([木火土金水—]) \/ 刑([木火土金水—])$/))){ return `Virtue ${ELEM5_EN[m[1]] || m[1]} / Punishment ${ELEM5_EN[m[2]] || m[2]}`; }
	if((m = x.match(/^天盘(.+)（(.)）加临地盘[:：](.)（四([孟仲季])）$/))){ return `Heaven Plate ${need(tr, m[1])} (${BRANCH_PY[m[2]]}) over Earth Plate ${BRANCH_PY[m[3]]} (${LR_MZJ[m[4]]})`; }
	if((m = x.match(/^判定[:：](.+)（(.)）加四([孟仲季])（(.+)）$/))){ return `Test: ${need(tr, m[1])} (${BRANCH_PY[m[2]]}) over the ${LR_MZJ[m[3]]} (${[...m[4]].map((b)=>BRANCH_PY[b]).join(', ')})`; }
	if((m = x.match(/^斗罡加临[:：](.)临(.)（([孟仲季])）$/))){ return `Dou Gang: ${BRANCH_PY[m[1]]} at ${BRANCH_PY[m[2]]} (${LR_MZJ[m[3]]})`; }
	return need(tr, x);
};
// 六壬课格判据「行名：取值；行名：取值」的通用读法:行名查表,取值认干支 / 神将 / 克乘临 / 连接号
export const LR_LABEL = {
	...LR_KEY, 当前课式: 'Current cast', 三传: 'Three Transmissions', 日干支: 'Day pillar', 神将序列: 'Generals in order', 三传地支: 'Transmission branches', 三传神将: 'Transmission generals', '日干/日支上神（四仲）': 'Gods above day stem / day branch (middle branches)',
	日干上神: 'God above the day stem', 日支上神: 'God above the day branch', 驿马入课传: 'Travel Horse in the cast', 丁马入课传: 'Ding Horse in the cast', 旬首: 'Decade head', 旬尾: 'Decade tail', 日干克日支上神: 'Day stem controls the god above the day branch', 日支克日干上神: 'Day branch controls the god above the day stem',
	上神相冲: 'Upper gods clash', '孤辰/寡宿': 'Gu Chen / Gua Su', 旬空: 'Void branches', 行年: 'Moving Year', 贵人临门: 'Gui Ren at the door', 贵神: 'General', 迍数: 'Adverse count', 福数: 'Favorable count', 宿盘日月临仲: 'Sun and Moon on middle branches', 斗罡加丑未: 'Dou Gang over Chou / Wei', 节气: 'Solar term',
	昨日日辰: 'Previous day', 课传临值: 'Hit in the cast', 太阴临昨支: 'Moon on the previous day’s branch', 时支: 'Hour branch', 月建: 'Month branch', 游魂: 'Wandering Soul', 命中位: 'Positions hit', 丧门: 'Sang Men', 天鬼: 'Heavenly Ghost', 日干寄支: 'Day stem lodges at', 天罗: 'Tian Luo', 地网: 'Di Wang',
	命中地位: 'Earth positions hit', 命中上神: 'Upper gods hit', 日干长生: 'Day stem’s birth branch', 罡加长生: 'Dou Gang on the birth branch', 日月入主位: 'Sun and Moon in ruling places', 斗罡入局: 'Dou Gang enters the cast', 死神: 'Death Spirit', 白虎同位: 'Bai Hu on the same place', 白虎临: 'Bai Hu at', 三传贵神: 'Transmission generals',
	旺相: 'Strong', 吉神判定: 'Lucky generals', 贵人顺治: 'Gui Ren moves forward', 贵人逆治: 'Gui Ren moves backward', 贵人位: 'Gui Ren at', '日干/日支在贵人之前': 'Day stem / branch ahead of Gui Ren', '元武/白虎在日前': 'Xuan Wu / Bai Hu ahead of the day', 初末休囚: 'First and last transmissions weak', 时支克行年: 'Hour branch controls the year of life',
	贵人临: 'Gui Ren at', 贵人所乘: 'Gui Ren rides', 三传生旺: 'Transmissions thriving', 旬奇: 'Decade Wonder', 干奇: 'Stem Wonder', 旬仪: 'Decade Yi', 支仪: 'Branch Yi', 驿马: 'Travel Horse', 年支: 'Year branch', 月将: 'Month General', 课传天干池: 'Stems in the cast', 命中天合: 'Heavenly combination', 同课上下相合: 'Combined above and below in one prognostication',
};
const LR_NOTE = { 四仲: 'middle branches', 发用: 'Initial transmission', 全为吉神: 'all lucky', 命中日辰行年: 'on the day or the year of life', 日支上神: 'god above the day branch', 日干上神: 'god above the day stem' };
const LR_WHO = { 日干: 'day stem', 日支: 'day branch', 初传: 'first transmission', 中传: 'middle transmission', 末传: 'last transmission', 太阳: 'Sun', 太阴: 'Moon', 月支: 'month branch', 昨日日支: 'previous day branch', 日支上神: 'god above the day branch', 日干上神: 'god above the day stem', 日干寄支: 'day stem’s lodging branch', '行年/日干/日支上神': 'year of life / day stem / god above the day branch', '行年/日干寄支/日支': 'year of life / day stem’s branch / day branch' };
const lrVal = (v, tr)=>{
	const t = v.trim();
	if(lrGz(t)){ return lrGz(t); }
	if(t === '是' || t === '否'){ return t === '是' ? 'yes' : 'no'; }
	if(/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(t)){ return `${STEM_PY[t[0]]}-${BRANCH_PY[t[1]]}`; }
	if(/^空[子丑寅卯辰巳午未申酉戌亥]$/.test(t)){ return `${BRANCH_PY[t[1]]} (void)`; }
	if(/^([甲乙丙丁戊己庚辛壬癸]{2}|[子丑寅卯辰巳午未申酉戌亥]{2,3})$/.test(t)){ return [...t].map(lrGz).join('-'); }
	if(HAS_OWN.call(LR_NOTE, t)){ return LR_NOTE[t]; }
	if(TY_GOD12[t]){ return TY_GOD12[t]; }
	if(WXQ_EN[t] || t === '王'){ return WXQ_EN[t] || WXQ_EN.旺; }
	if(ELEM5_EN[t]){ return ELEM5_EN[t]; }
	let m;
	if((m = t.match(/^第([一二三四\d])课 (.)\((.)\) ↔ (.)\((.)\)$/))){ return `${['First', 'Second', 'Third', 'Fourth'][(cnNum(m[1]) || m[1]) - 1]} Prognostication, ${lrGz(m[2])} (${lrGz(m[3])}) ↔ ${lrGz(m[4])} (${lrGz(m[5])})`; }
	if((m = t.match(/^课位\((.+)\)$/))){ return `position ${lrVal(m[1], tr)}`; }
	const depth0 = t.replace(/[（(][^（()）]*[）)]/g, '');
	for(const sep of ['、', '→', '↔', ' / ']){ if(depth0.indexOf(sep) > 0 || (depth0 === t && t.indexOf(sep) > 0)){ if(sep === '、'){ return topSplit(t).map((x)=>lrVal(x, tr)).join(', '); } return t.split(sep).map((x)=>lrVal(x, tr)).join(sep === '、' ? ', ' : (sep === ' / ' ? sep : ` ${sep} `)); } }
	if((m = t.match(/^(.+?)[（(](?:乘(.+)|(.+?)[:：](.+)|([^()（）]+))[）)]$/))){ return `${lrVal(m[1], tr)} (${m[2] ? `carries ${lrVal(m[2], tr)}` : (m[3] ? `${LR_WHO[m[3]] || need(tr, m[3])}: ${lrVal(m[4], tr)}` : lrVal(m[5], tr))})`; }
	if((m = t.match(/^(.)(克|乘|临)(.+)$/)) && lrGz(m[1])){ return `${lrGz(m[1])} ${({ 克: 'controls', 乘: 'carries', 临: 'at' })[m[2]]} ${lrVal(m[3], tr)}`; }
	if((m = t.match(/^(月支|日干上神|日支上神)(.) = (昨日日支|日支|日干寄支)(.)$/))){ return `${LR_WHO[m[1]]} ${lrGz(m[2])} = ${LR_WHO[m[3]]} ${lrGz(m[4])}`; }
	if((m = t.match(/^(日干|日支|初传|中传|末传|太阳|太阴)(.)([（(](.+)[）)])?$/)) && lrGz(m[2])){ return `${LR_WHO[m[1]]} ${lrGz(m[2])}${m[4] ? ` (${lrVal(m[4], tr)})` : ''}`; }
	return need(tr, t);
};
export const lrGen = (x, tr)=>{
	let m;
	if((m = x.match(/^(法[一二][:：])?(日支临日干|日干临日支|日支克日干|日干克日支)（(.+)）$/))){ return `${m[1] ? `Method ${m[1][1] === '一' ? 1 : 2}: ` : ''}${({ 日支临日干: 'day branch on the day stem', 日干临日支: 'day stem on the day branch', 日支克日干: 'day branch controls day stem', 日干克日支: 'day stem controls day branch' })[m[2]]} (${lrVal(m[3], tr)})`; }
	if((m = x.match(/^(.+?)[:：](.+)$/)) && HAS_OWN.call(LR_LABEL, m[1])){ return `${LR_LABEL[m[1]]}: ${lrVal(m[2], tr)}`; }
	if((m = x.match(/^三传(.+)尽入四课上神，事在目前$/))){ return `All three transmissions (${lrVal(m[1], tr)}) are among the upper gods of the Four Prognostications: the matter is close at hand`; }
	if((m = x.match(/^地盘申 -> 天盘(.)$/))){ return `Earth Plate Shen -> Heaven Plate ${lrGz(m[1])}`; }
	return /[:：]/.test(x) ? (lrFact(x, tr) || need(tr, x)) : lrVal(x, tr);
};
const LR_MZJ = { 孟: 'first-month branches', 仲: 'middle-month branches', 季: 'last-month branches' };
// 二十八宿盘的星曜落度:福点 4˚亢10分
export const XIU_POS = '([㐀-鿿]{1,4}) ?(\\d+)[˚°º]([㐀-鿿])(\\d+)分';
export const xiuPos = (t, tr)=>t.split('、').map((x)=>{
	const m = x.match(new RegExp(`^${XIU_POS}$`));
	const xiu = m && XIU_PY[TRAD_XIU[m[3]] || m[3]];
	return xiu ? `${POINT[m[1]] || need(tr, m[1])} ${m[2]}° ${xiu} ${m[4]}'` : need(tr, '〇');
}).join(', ');
// 按顿号切,括号里的顿号不切
export const topSplit = (t)=>{
	const out = ['']; let d = 0;
	[...t].forEach((c)=>{ if(/[（(]/.test(c)){ d += 1; } if(/[）)]/.test(c)){ d -= 1; } if(c === '、' && d === 0){ out.push(''); } else { out[out.length - 1] += c; } });
	return out;
};
export const LQ6_EN = { 父母: 'Parents', 兄弟: 'Siblings', 子孙: 'Offspring', 妻财: 'Wealth', 官鬼: 'Officer' };
export const gzList = (t)=>[...t].map(GZ_PY).join('-');
export const PIP_EN = [, 'Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
// 太乙「处境」断语(引擎出繁体,页面部分转简):囚掩对格、宫辰迫击、关、提挾
const TY_PIECE = { 文昌: 'Wen Chang', 始击: 'Shi Ji', 主大将: 'Host Great General', 主参将: 'Host Lieutenant', 客大将: 'Guest Great General', 客参将: 'Guest Lieutenant', 太乙: 'Tai Yi' };
const TY_T2S = { 擊: '击', 參: '参', 將: '将', 對: '对', 內: '内', 宮: '宫', 關: '关', 與: '与', 挾: '挟', 發: '发', 門: '门', 陽: '阳', 陰: '阴', 單: '单', 並: '并', 為: '为', 筭: '算', 無: '无', 貴: '贵', 龍: '龙', 陳: '陈', 蛇: '蛇' };
export const ty2s = (t)=>[...t].map((c)=>TY_T2S[c] || c).join('');
const TY_P = '(文昌|始击|主大将|主参将|客大将|客参将)';
export function tySituation(label){
	const t = ty2s(label);
	let m = t.match(new RegExp(`^${TY_P}(囚|掩|对|格)$`));
	if(m){ return `${TY_PIECE[m[1]]} ${({ 囚: 'is imprisoned in Tai Yi’s palace', 掩: 'covers Tai Yi', 对: 'stands opposite Tai Yi', 格: 'blocks Tai Yi from the opposite side' })[m[2]]}`; }
	m = t.match(new RegExp(`^${TY_P}(内|外)(宫|辰)(迫|击)$`));
	if(m){ return `${TY_PIECE[m[1]]} ${m[4] === '迫' ? 'presses' : 'strikes'} Tai Yi from the ${m[2] === '内' ? 'inner' : 'outer'} ${m[3] === '宫' ? 'palace' : 'branch'}`; }
	m = t.match(new RegExp(`^${TY_P}关${TY_P}$`));
	if(m){ return `${TY_PIECE[m[1]]} confronts ${TY_PIECE[m[2]]} in the same palace`; }
	m = t.match(new RegExp(`^${TY_P}与太乙(?:提|挟)${TY_P}$`));
	if(m){ return `${TY_PIECE[m[1]]} and Tai Yi flank ${TY_PIECE[m[2]]}`; }
	m = t.match(new RegExp(`^(${TY_P}(?:、${TY_P})*)与(${TY_P}(?:、${TY_P})*)(?:提|挟)太乙$`));
	if(m){ return `${t.replace(/(?:提|挟)太乙$/, '').split(/[、与]/).map((x)=>TY_PIECE[x]).join(' and ')} flank Tai Yi`; }
	return undefined;
}
export const tyDeploy = (t)=>{
	const m = ty2s(t).match(/^(主|客)将(?:(发)|不发（(.+)）|(?:主|客)参不出中门，杜塞无门)$/);
	if(!m){ return undefined; }
	const who = m[1] === '主' ? 'Host generals' : 'Guest generals';
	if(m[2]){ return `${who} can deploy`; }
	if(!m[3]){ return `${who} are shut in at the center gate`; }
	// 「文昌、主大將與主參將提太乙」这类一项里自带「、」:单段认不出就与后一段并着认
	const parts = m[3].split('、'); const why = [];
	for(let i = 0; i < parts.length; i++){
		let j = i; let r = tySituation(parts[i]);
		while(!r && j + 1 < parts.length){ j += 1; r = tySituation(parts.slice(i, j + 1).join('、')); }
		if(!r){ return undefined; }
		why.push(r); i = j;
	}
	return why.length ? `${who} cannot deploy (${why.join('; ')})` : undefined;
};
export const TY_GOD12 = { 贵人: 'Nobleman', 螣蛇: 'Teng She', 朱雀: 'Zhu Que', 六合: 'Liu He', 勾陈: 'Gou Chen', 青龙: 'Qing Long', 天空: 'Tian Kong', 白虎: 'Bai Hu', 太常: 'Tai Chang', 玄武: 'Xuan Wu', 太阴: 'Tai Yin', 天后: 'Tian Hou' };
// 金口诀 / 六爻以外的单位取象字
export const JK_KIN = { 祖: 'Grandparents', 父: 'Father', 外: 'Outer', 内: 'Inner', 头: 'Head', 胸: 'Chest', 腹: 'Belly', 财: 'Wealth', 天: 'Heaven', 人: 'Human', 地: 'Earth', 位: 'Position', 合: 'Combination', 破: 'Break', 冲: 'Clash', 刑: 'Punishment', 害: 'Harm', 衰: 'Decline', 病: 'Illness', 死: 'Death', 墓: 'Tomb', 绝: 'Severance', 胎: 'Embryo', 养: 'Nurture' };
// 六爻断诀:逐爻命中的状态词(可连写「化墓化空」)
const LY_STATE = { 真空: 'true void', 假空: 'false void', 旬空: 'void', 空: 'void', 暗动: 'moves in secret', 日破: 'broken by the day', 进神: 'advancing', 退神: 'retreating', 化墓: 'changes to tomb', 化绝: 'changes to severance', 化空: 'changes to void', 反吟: 'repeats in opposition', 伏吟: 'repeats itself' };
export const lyStates = (t)=>{ const out = []; let r = t; while(r){ const k = Object.keys(LY_STATE).find((x)=>r.startsWith(x)); if(!k){ return undefined; } out.push(LY_STATE[k]); r = r.slice(k.length); } return out.join(', '); };
export const LY_SKY = { 雷: 'thunder', 雨: 'rain', 风: 'wind', 晴: 'clear', 阴: 'overcast', 雷雨: 'thunder and rain' };
export const LQ_RE = '(父母|兄弟|子孙|妻财|官鬼)';
export const lyLines = (t)=>t.split('、').map((x)=>`Line ${x.match(/\d/)[0]}`).join(', ');
export const LY_CHECK = { 旺: 'Strong', 刑: 'Punishment', 冲: 'Clash', 克: 'Overcome', 墓: 'Tomb', 空: 'Void', 合: 'Combination' };
export const TAROT_SIGN_BRIEF = { 多才善言: 'versatile, articulate', 敏感可塑: 'sensitive, impressionable', 勤谨挑剔: 'diligent, exacting', 权衡重谊: 'weighs things, values friends', 专注隐深: 'focused, private', 坦率尚自由: 'frank, freedom-loving', 护巢重情: 'protective, tender', 谨慎善谋: 'prudent, strategic', 博爱独行: 'humane, independent', 张扬慷慨: 'showy, generous', 冲动开拓: 'impulsive, pioneering', 沉稳固执: 'steady, stubborn' };
export const TAROT_PLANET_THEME = { '限制/边界/时间': 'limits, boundaries, time', '扩张/机遇/幸运': 'growth, opportunity, luck', '激烈/切割/勇进': 'intensity, severing, courage', '创造/自我/成功': 'creation, self, success', '吸引/和合/美': 'attraction, harmony, beauty', '沟通/思辨/往来': 'communication, thought, exchange', '流变/直觉/滋养': 'change, intuition, nurture' };
export const SHAO_MARK = { 克妻: 'Harms wife', 过房: 'Adopted out', 填房: 'Second wife', 贵子: 'Noble child', 孤: 'Solitude', 泰: 'Tai', 否: 'Pi' };
// 尊贵项(连写时后几项小写);星名、人名一类专名不改大小写
export const DIGNITY_TAIL = /(?:垣|升|三分|界|面|旬|庙|旺|陷|弱|落)$/;
export const DIR_KV = { 发放点: 'Releaser', 时间算法: 'Time method', 推进方式: 'Progression', 事件: 'Events', 年长: 'Year length', 年限: 'Range',
	'Koch 宫（每宫 6 年，宫内匀速）': 'Koch houses (6 years each, even pace within a house)', '等速（自上升每年 5°）': 'even pace (5° a year from the Ascendant)',
	'全部点 × 五种相位': 'all points × five aspects', 只报合七星: 'conjunctions with the seven planets only',
	'斜升差（逐度精确）': 'difference of oblique ascension (exact by degree)', 'Qisma（每度 1 年）': 'Qisma (1 year per degree)' };
export const QM_PAGES = ['dunjia', 'sanshiunited', 'zeri'];
export const gz2 = (t)=>`${STEM_PY[t[0]]}-${BRANCH_PY[t[1]]}`;
export const QM_VOID = { 年空: 'Year Void', 月空: 'Month Void', 日空: 'Day Void', 时空: 'Hour Void', 日空亡: 'Day Void', 时空亡: 'Hour Void', 空亡: 'Void' };
export const HEX_PY = {};
HEX_NAMES.replace(/([一-鿿]{1,2})([A-Z][A-Za-zü ]*?)(?= [一-鿿]|$)/g, (x, zh, py)=>{ HEX_PY[zh] = py; return x; });
export const REGION_EN = { 英格兰: 'England', '法国(高卢)': 'France (Gaul)', '法国(部分)': 'France (part)', 德国: 'Germany', 叙利亚: 'Syria', 巴勒斯坦: 'Palestine', 丹麦: 'Denmark', '波斯(伊朗)': 'Persia (Iran)', 爱尔兰: 'Ireland', 塞浦路斯: 'Cyprus', 小亚细亚: 'Asia Minor', '(波兰/俄南)': '(Poland / southern Russia)', 比利时: 'Belgium', 佛兰德: 'Flanders', '埃及(下)': 'Lower Egypt', 亚美尼亚: 'Armenia', 撒丁: 'Sardinia', '美国(现代)': 'USA (modern)', 苏格兰: 'Scotland', 荷兰: 'Netherlands', '北非(迦太基)': 'North Africa (Carthage)', '(部分非洲)': '(parts of Africa)', 新西兰: 'New Zealand', '意大利(罗马)': 'Italy (Rome)', 西西里: 'Sicily', 波希米亚: 'Bohemia', 阿尔卑斯: 'the Alps', 希腊: 'Greece', '两河/巴比伦': 'Mesopotamia / Babylonia', 亚述: 'Assyria', 瑞士: 'Switzerland', 土耳其: 'Turkey', 克里特: 'Crete', 西印度: 'West Indies', 奥地利: 'Austria', 西藏: 'Tibet', '(埃及 Thebaid)': '(the Thebaid, Egypt)', '中国(现代常引)': 'China (modern, often cited)', 阿根廷: 'Argentina', 摩洛哥: 'Morocco', 挪威: 'Norway', 阿尔及利亚: 'Algeria', 巴伐利亚: 'Bavaria', 加泰罗尼亚: 'Catalonia', '(犹地亚)': '(Judaea)', 西班牙: 'Spain', 匈牙利: 'Hungary', '阿拉伯(Felix)': 'Arabia Felix', 托斯卡纳: 'Tuscany', 达尔马提亚: 'Dalmatia', 澳大利亚: 'Australia', 印度: 'India', 阿富汗: 'Afghanistan', 马其顿: 'Macedonia', 色雷斯: 'Thrace', 立陶宛: 'Lithuania', '(希腊部分)': '(part of Greece)', 墨西哥: 'Mexico', 瑞典: 'Sweden', 普鲁士: 'Prussia', 阿拉伯: 'Arabia', 埃塞俄比亚: 'Ethiopia', '(波兰)': '(Poland)', '俄罗斯(现代)': 'Russia (modern)', 葡萄牙: 'Portugal', 加利西亚: 'Galicia', '北非撒哈拉/尼罗': 'North Africa (Sahara / Nile)', 斯堪的纳维亚: 'Scandinavia', 卡拉布里亚: 'Calabria' };
// 小成图:旬 / 四象 / 断辞 / 中文数字(农历月日)
export const XCT_XUN = { 上: 'first', 中: 'middle', 下: 'last' };
export const XCT_FORM = { 闢: 'Opening (pi)', 辟: 'Opening (pi)', 闔: 'Closing (he)', 阖: 'Closing (he)', 往: 'Going (wang)', 來: 'Coming (lai)', 来: 'Coming (lai)' };
export const XCT_LUCK = { 吉: 'auspicious', 凶: 'inauspicious', 害: 'harm', 利: 'benefit', 亨: 'success', 悔: 'regret', 贞: 'constancy', 貞: 'constancy', 吝: 'remorse' };
export const xctNum = (t)=>{
	const d = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
	const x = t.replace(/^初/, '').replace(/^正$/, '一').replace(/^冬$/, '十一').replace(/^腊$/, '十二').replace(/^廿/, '二十');
	const m = x.match(/^([二三])?(十)?([一二三四五六七八九])?$/);
	return m ? (m[2] ? (m[1] ? d[m[1]] : 1) * 10 : 0) + (m[3] ? d[m[3]] : (m[2] ? 0 : d[m[1]] || 0)) : t;
};
// 地占 · 技法卡:一格里几小段用「·」「；」「→」连着,逐段对照
export const GEO_EL = { 火: 'Fire', 气: 'Air', 风: 'Air', 水: 'Water', 地: 'Earth', 土: 'Earth' };
export const GEO_T3 = { 吉: 'favorable', 凶: 'unfavorable', 中: 'neutral', 弱吉: 'mildly favorable', '—': '—' };
export const GEO_GRADE = { 最强: 'strongest', 辅助: 'assisted', 停滞: 'stagnant', 无力: 'powerless', '—': '—' };
export const GEO_BODY = { 左臂: 'left arm', 右臂: 'right arm', 头: 'head', 脊背: 'back and spine', 肾腰臀皮: 'kidneys, loins, hips, skin', 颈喉: 'neck and throat', 膝骨: 'knees and bones', 足: 'feet', 胃: 'stomach' };

export const GEO_HK = { 吉宫: 'favorable house', 平宫: 'neutral house', 凶宫: 'unfavorable house' };
export const lcGeo = (t)=>(/^(The|A|An) /.test(t) ? lcFirst(t) : t);
export const wordList = (map, t, sep = '、')=>{ const l = t.split(sep); return l.every((x)=>map[x]) ? l.map((x)=>map[x]).join(', ') : undefined; };
export const FN_CLASS = { 命主吉: 'Lagna lord, benefic', 三角吉: 'trikona, benefic', 角宫中性: 'kendra, neutral', 成长凶: 'upachaya, malefic', 凶舍凶: 'dusthana, malefic', 中性: 'neutral' };
export const FN_NATURE = { 吉: 'benefic', 凶: 'malefic', 中性: 'neutral', 自然吉星: 'natural benefic', 自然凶星: 'natural malefic', '瑜伽卡拉卡(最强吉)': 'Yogakaraka (strongest benefic)' };
export const GEO_TONE = { 大吉: 'very favorable', 吉: 'favorable', '小吉/偏吉': 'mildly favorable', 中性: 'neutral', 偏凶: 'somewhat unfavorable', 凶: 'unfavorable', 大凶: 'very unfavorable' };
export const SY_EN = { 世: 'Shi', 应: 'Ying' };
export const YAO_NO = { 初: 1, 二: 2, 三: 3, 四: 4, 五: 5, 上: 6 };
// 二十八宿:单字宿名 → 拼音;「危宿」「尾宿吉」这类整条由它拼出(印占的「危宿」是九宿之一,在印占页分区里另有译名)
export const MANSION_PY = { 角: 'Jiao', 亢: 'Kang', 氐: 'Di', 房: 'Fang', 心: 'Xin', 尾: 'Wei', 箕: 'Ji', 斗: 'Dou', 牛: 'Niu', 女: 'Nü', 虚: 'Xu', 危: 'Wei', 室: 'Shi', 壁: 'Bi', 奎: 'Kui', 娄: 'Lou', 胃: 'Wei', 昴: 'Mao', 毕: 'Bi', 觜: 'Zi', 参: 'Shen', 井: 'Jing', 鬼: 'Gui', 柳: 'Liu', 星: 'Xing', 张: 'Zhang', 翼: 'Yi', 轸: 'Zhen' };
export const MANSION_LINES = Object.keys(MANSION_PY).reduce((o, m)=>{
	const en = `${MANSION_PY[m]} Mansion`;
	if(m !== '星'){ o[`${m}宿`] = en; }   // 「星宿」是泛称
	o[`${m}宿吉`] = `${en} (Favorable)`;
	o[`${m}宿凶`] = `${en} (Unfavorable)`;
	return o;
}, {});
// 北极神数配偶姓氏表里的姓(公开转写);表外的姓返回 undefined,由 need 判成未译
const SURNAME_PY = { 丁: 'Ding', 仲: 'Zhong', 任: 'Ren', 何: 'He', 余: 'Yu', 侯: 'Hou', 倪: 'Ni', 傅: 'Fu', 公: 'Gong', 刘: 'Liu', 卞: 'Bian', 史: 'Shi', 司: 'Si', 吴: 'Wu', 吕: 'Lü', 周: 'Zhou', 和: 'He', 唐: 'Tang', 商: 'Shang', 乔: 'Qiao', 姚: 'Yao', 姜: 'Jiang', 孔: 'Kong', 孟: 'Meng', 孙: 'Sun', 安: 'An', 宋: 'Song', 宗: 'Zong', 容: 'Rong', 尹: 'Yin', 屈: 'Qu', 崔: 'Cui', 左: 'Zuo', 巫: 'Wu', 常: 'Chang', 康: 'Kang', 廖: 'Liao', 张: 'Zhang', 彭: 'Peng', 徐: 'Xu', 敬: 'Jing', 文: 'Wen', 方: 'Fang', 曹: 'Cao', 朱: 'Zhu', 李: 'Li', 杜: 'Du', 林: 'Lin', 栗: 'Li', 梁: 'Liang', 杨: 'Yang', 楚: 'Chu', 樊: 'Fan', 栾: 'Luan', 步: 'Bu', 武: 'Wu', 殷: 'Yin', 毛: 'Mao', 江: 'Jiang', 沈: 'Shen', 洪: 'Hong', 汤: 'Tang', 温: 'Wen', 潘: 'Pan', 燕: 'Yan', 牛: 'Niu', 王: 'Wang', 甘: 'Gan', 田: 'Tian', 申: 'Shen', 白: 'Bai', 瞿: 'Qu', 石: 'Shi', 秦: 'Qin', 程: 'Cheng', 穆: 'Mu', 窦: 'Dou', 童: 'Tong', 纪: 'Ji', 罗: 'Luo', 胡: 'Hu', 艾: 'Ai', 苑: 'Yuan', 苗: 'Miao', 苟: 'Gou', 范: 'Fan', 葛: 'Ge', 董: 'Dong', 蒋: 'Jiang', 萧: 'Xiao', 薛: 'Xue', 蔺: 'Lin', 芦: 'Lu', 苏: 'Su', 袁: 'Yuan', 许: 'Xu', 谢: 'Xie', 费: 'Fei', 贺: 'He', 贾: 'Jia', 赵: 'Zhao', 郝: 'Hao', 郭: 'Guo', 邓: 'Deng', 郑: 'Zheng', 金: 'Jin', 钱: 'Qian', 钟: 'Zhong', 阎: 'Yan', 关: 'Guan', 陈: 'Chen', 陶: 'Tao', 陆: 'Lu', 雷: 'Lei', 靳: 'Jin', 顾: 'Gu', 马: 'Ma', 冯: 'Feng', 高: 'Gao', 魏: 'Wei', 鲁: 'Lu', 鲍: 'Bao', 麻: 'Ma', 黄: 'Huang' };
export const surnamePy = (t)=>SURNAME_PY[t];
export const JIANCHU_EN = { 建: 'Establish', 除: 'Remove', 满: 'Full', 平: 'Balance', 定: 'Stable', 执: 'Initiate', 破: 'Destruction', 危: 'Danger', 成: 'Success', 收: 'Receive', 开: 'Open', 闭: 'Close' };
export const YAO11_EN = { 日: 'Sun', 阳: 'Sun', 月: 'Moon', 阴: 'Moon', 木: 'Jupiter', 火: 'Mars', 土: 'Saturn', 金: 'Venus', 水: 'Mercury', 紫: 'Zi Qi', 孛: 'Yue Bo', 罗: 'Luo Hou', 计: 'Ji Du' };
export const MEWA_EN = { 白: 'White', 黑: 'Black', 蓝: 'Blue', 绿: 'Green', 黄: 'Yellow', 红: 'Red' };

// 年段短标(前202—8、前571—前471、?—前127):两端各自认公元前后,跨元年的不能整段当公元前
export function yearSpanEn(s){
	const m = /^(前)?(\d+|\?)\s*[–—-]\s*(前)?(\d+|\?)$/.exec(s);
	if(!m || (!m[1] && !m[3])){ return undefined; }
	if(m[1] && m[3]){ return `${m[2]}–${m[4]} BCE`; }
	if(m[1]){ return m[4] === '?' ? `${m[2]} BCE – ?` : `${m[2]} BCE – ${m[4]} CE`; }
	return m[2] === '?' ? `? – ${m[4]} BCE` : undefined;
}
