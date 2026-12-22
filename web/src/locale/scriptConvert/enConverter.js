// 英文界面对照(显示层,见 utils/scriptMode.js 的 UI_EN 档):页面上一段字 → 英文。
// 查法三层,前一层对上就不往下走:
//   ① 整段对照(去掉首尾空白后整段在 PHRASES 里)
//   ② 模板(PATTERNS:带数字 / 变量的句式,如「第 3 宫」)
//   ③ 按分隔符逐段对照(「宫制:Placidus」「太阳 / 月亮」这类拼起来的字):能对上的段换英文、标点换半角,对不上的段保持原文
// 都对不上 → 原样返回(界面照常显示中文),并记进「未翻译清单」—— 那张清单就是翻译工作量的实测仪表:
//   window.__horosaI18n.misses() 列出本次运行里出现过、还没有英文的字(按出现次数排),reset() 清零。
// 只改显示:存储、导出、发给 AI 的内容不经过这里(数据层永远是中文原文)。
// 对照来源(先查先得):该页分区(手写 enCatalog.SCOPED → 生成 en/scoped.json)→ 全站(手写 enCatalog.PHRASES → 生成 en/phrases.json)
// → 帮助手册(en/help.json,量大,单独一块:打开英文档后由 scriptMode 后台加载、setHelpTable 交进来,到之前查不到就保持原文)。
// en/*.json 是生成物,不手改。
import { PHRASES, PATTERNS, PATTERN_MISS, SCOPED, TEMPLATES, TPL_MAPS, WEST_PLANET_CHARS, WEST_PLANET_PAGES, ELEMENT_PAGES, ELEMENT_CHARS } from './enCatalog';
import { BOARD_SCOPE, GLYPH_PAGES, GLYPH_SCOPE, glyphTextEn } from './enGlyphText';
import { yearSpanEn } from './catalog/common';
import { enT2s } from './enT2s';
import { heluoEn } from './enHeluo';
import { shaoziKeyEn } from './enShaoziKeys';
import { vedicCondEn } from './enVedicCond';
import { zeriCondEn } from './enZeriCond';
import { BAZI_LINE, baziLineEn } from './enBaziLines';
import GEN_PHRASES from './en/phrases.json';
import GEN_SCOPED from './en/scoped.json';
import GEN_TEMPLATES from './en/templates.json';
import XUANYU_OVERLAY from './en/xuanyuOverlay.json';

// 附加对照(缺省为空)
let EXTRA_PHRASES = {};
let EXTRA_TEMPLATES = [];
let EXTRA_SCOPED = {};

const CJK = /[㐀-鿿豈-﫿]/;
const HAS = Object.prototype.hasOwnProperty;

// 帮助手册对照(后台加载完才有)
let HELP = {};
// 帮助手册正文里夹在两个加粗词之间、单独成节点的连接字:只在手册里(调用方传 inHelp)按连接词译
const HELP_JOINERS = { 和: 'and', 与: 'and', 及: 'and', 或: 'or' };
let curHelp = false;
export function setHelpTable(t){
	HELP = t && typeof t === 'object' ? t : {};
}
const ONLY_CJK_PUNCT = /^\s*[：、，；／（）【】「」《》〈〉。！？]+\s*$/;
const SEP = /(\s*[：:、，,；;／/|·•（）()【】[\]「」《》〈〉。！？]\s*|\s+)/;
// 只换全角标点;半角标点(时刻 12:30、千分位 1,234、日期 2026/12/11、时区 +8:00 里的)原样保留
const PUNCT = { '：': ': ', '、': ', ', '，': ', ', '；': '; ', '／': ' / ',
	'·': ' · ', '•': ' • ', '（': ' (', '）': ')', '【': '[', '】': ']', '「': '"', '」': '"',
	'《': '“', '》': '”', '〈': '‹', '〉': '›', '。': '. ', '！': '! ', '？': '? ' };

const FW_PUNCT = /[：、，；（）。]/;
const FW_PUNCT_G = /[：、，；（）。]/g;

// 印占瑜伽条件式的字样(先粗筛再交给文法解析)
const VEDIC_COND = /宫(?:恰有|至少有|各恰有|各至少有)\d+星|^七曜(?:不入|共占)|入旺|照|同座|在角宫|的角宫|在[\d、]+宫|起第[\d、]+宫|宫主(?:的星主)?在|在[奇偶]座/;
const misses = new Map();   // 原文 → { count, scope(首次出现所在的页面分区) }
const partials = new Map(); // 译后仍带中文的整段原文 → 页面分区(misses 记的是切出来的片段,补译句式要看整段)
const MISS_MAX = 20000;
const MISS_KEY_MAX = 120;   // 长文(流式 AI 回答每次增长都是新串)只按开头记一条,清单占用有上限
let curScope;
function noteMiss(raw){
	if(!raw || !CJK.test(raw)){ return; }
	const s = raw.length > MISS_KEY_MAX ? `${raw.slice(0, 60)}…(长文)` : raw;
	const hit = misses.get(s);
	if(hit){ hit.count += 1; return; }
	if(misses.size < MISS_MAX){ misses.set(s, { count: 1, scope: curScope }); }
}

// 当前这段字所在的页面分区(toEn 进出时设;转换是同步的,不会交错)。
// 分区可以写几个(空格隔开,如「zeri ziwei」= 择日页里的紫微择日):按先后逐个查各分区的对照(每个分区内手写 → 生成 → 附加),都没有再查全站
let scopeTables = [];
let curScopes = [];
// 择日页里也出现、但不是「星 + 状态」「柱 + 关系」的整词:照对照表译,不按择日条件的拼法拆
const ZERI_PLAIN = new Set(['占时地支', '日落', '月落', '日速', '月速', '日柱说明', '月将换将', '水土同宫（默认）', '水土同宫(默认)', '水平']);
const STAR_STATE = /^[金木水火土][庙旺平落陷弱]$/;
const ZERI_COND_FIRST = new Set(['利主', '利客']);
function exact(core){
	if(curHelp && HAS.call(HELP_JOINERS, core)){ return HELP_JOINERS[core]; }
	if(HAS.call(XUANYU_OVERLAY, core)){ return XUANYU_OVERLAY[core]; }
	for(let i = 0; i < scopeTables.length; i += 1){
		if(HAS.call(scopeTables[i], core)){ return scopeTables[i][core]; }
	}
	if(HAS.call(PHRASES, core)){ return PHRASES[core]; }
	if(HAS.call(GEN_PHRASES, core)){ return GEN_PHRASES[core]; }
	if(HAS.call(EXTRA_PHRASES, core)){ return EXTRA_PHRASES[core]; }
	return HAS.call(HELP, core) ? HELP[core] : undefined;
}

// 最后一道:本页没有、但别的页面分区里有、而且各页译法一致的词(「夫妻」「小运」):照那个译法用,不留中文。
// 各页译法不一(「小限」在西占、紫微、推运各有所指)或只有一个汉字的不猜;专用小分区(缩写 / 图例 / 单字)不算
const PAGE_SCOPES = ['astrochart', 'auxchart', 'astrochart3D', 'astrodata', 'direction', 'relativechart', 'indiachart', 'planetarium',
	'bazi', 'ziwei', 'guolao', 'liureng', 'dunjia', 'taiyi', 'sanshiunited', 'jieqichart', 'cnyibu', 'guazhan', 'calendar', 'cntradition',
	'dongya', 'fengshui', 'mingother', 'shusuan', 'tarot', 'verify', 'xuanshi', 'yizhangjing', 'zeri', 'aianalysis', 'dianji'];
// 建除十二日(「平日」「成日」)在黄历以外多半是普通话里的意思,不外借
const ANYWHERE_SKIP = /^[建除满滿平定执執破危成收开開闭閉]日$/;
let anywhereMap = null;
function anywhere(core){
	if(core.length < 2 || !CJK.test(core) || ANYWHERE_SKIP.test(core)){ return undefined; }
	if(!anywhereMap){
		anywhereMap = new Map();   // 原文 → 译文;译法不一 = null
		[SCOPED, GEN_SCOPED, EXTRA_SCOPED].forEach((tbl)=>PAGE_SCOPES.forEach((pg)=>{
			const t = tbl[pg];
			if(!t){ return; }
			Object.keys(t).forEach((k)=>{
				const v = t[k];
				if(!anywhereMap.has(k)){ anywhereMap.set(k, v); return; }
				const old = anywhereMap.get(k);
				if(old !== null && `${old}`.toLowerCase() !== `${v}`.toLowerCase()){ anywhereMap.set(k, null); }
			});
		}));
	}
	const v = anywhereMap.get(core);
	return v === null ? undefined : v;
}

function byPattern(core){
	for(let i = 0; i < PATTERNS.length; i += 1){
		const [re, to, only] = PATTERNS[i];
		// 第三项 = 只在这些页面分区里用(同一个字在别页另有所指:印占的「火」是火星、塔罗的「火」是火元素)
		if(only && !only.some((sc)=>curScopes.indexOf(sc) >= 0)){ continue; }
		const m = core.match(re);
		if(!m){ continue; }
		let out;
		try{
			out = typeof to === 'function' ? to(m, translatePiece) : core.replace(re, to);
		}catch(e){
			// 写法相近但某一段不合(拆出来的小段再匹配时落空):当这条写法不适用,不让整页换字中断
			if(e !== PATTERN_MISS && !(e instanceof TypeError)){ throw e; }
		}
		if(out !== undefined && out !== null){ return out; }
	}
	return undefined;
}

// 句式模板(TEMPLATES):代码拼出来的整句(卜卦断语、择日红线……)按「中文句式 ↔ 英文句式」整句换,
// 句中 {槽} 里的星名 / 宫位 / 度数再逐个按对照译。槽里有中文却译不出 → 整句不换(记漏译),不出半中半英。
// 全角 / 半角括号冒号逗号视作同一个;句式里的空格可有可无
const TPL_EQ = { '（': '[（(]', '(': '[（(]', '）': '[）)]', ')': '[）)]', '：': '[：:]', ':': '[：:]', '，': '[，,]', ',': '[，,]', '；': '[；;]', ';': '[；;]' };
function compileTemplate(zh){
	const names = [];
	let src = '';
	const parts = zh.split(/(\{[a-z0-9]+\??(?:\|[a-z]+)?\})/).filter((x)=>x !== '');
	parts.forEach((part, i)=>{
		// {名} 必有内容;{名?} 可空(条件拼上的尾巴)
		const slot = part.match(/^\{([a-z0-9]+)(\?)?(?:\|([a-z]+))?\}$/);
		if(slot){ names.push({ name: slot[1], map: slot[3] }); src += slot[2] ? '(.*?)' : '(.+?)'; return; }
		const nearSlot = (k)=>k >= 0 && k < parts.length && /^\{[a-z0-9]+\??(?:\|[a-z]+)?\}$/.test(parts[k]);
		const chars = [...part];
		chars.forEach((ch, k)=>{
			if(HAS.call(TPL_EQ, ch)){ src += TPL_EQ[ch]; return; }
			if(/\s/.test(ch)){
				if(k > 0 && /\s/.test(chars[k - 1])){ return; }
				// 紧挨着槽的空格是槽与字的分界,必须有(否则相邻两槽怎么切都对得上);别处可有可无
				const edge = (k === 0 && nearSlot(i - 1)) || (chars.slice(k).every((c)=>/\s/.test(c)) && nearSlot(i + 1));
				src += edge ? '\\s+' : '\\s*';
				return;
			}
			src += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		});
	});
	return { re: new RegExp(`^\\s*${src}\\s*$`), names };
}
// 句式里写死的汉字段,按先后都在这段字里才去跑正则:槽多的句式对着几千字的长文(挂载快照预览等)逐种切法回溯会卡死页面
const TPL_CORE_MAX = 1200;   // 再长就不是一句界面话了,不按整句句式试(逐段切词照常)
function hasLiterals(core, lits){
	let at = 0;
	for(let i = 0; i < lits.length; i += 1){
		const k = core.indexOf(lits[i], at);
		if(k < 0){ return false; }
		at = k + lits[i].length;
	}
	return true;
}
let templateIndex = null;   // 汉字 → 含这个字的句式(每条只挂在它最少见的那个汉字下);一段字只试它含有的汉字名下的句式
const GZ_PY = { 甲: 'Jia', 乙: 'Yi', 丙: 'Bing', 丁: 'Ding', 戊: 'Wu', 己: 'Ji', 庚: 'Geng', 辛: 'Xin', 壬: 'Ren', 癸: 'Gui', 子: 'Zi', 丑: 'Chou', 寅: 'Yin', 卯: 'Mao', 辰: 'Chen', 巳: 'Si', 午: 'Wu', 未: 'Wei', 申: 'Shen', 酉: 'You', 戌: 'Xu', 亥: 'Hai' };
function templateSlot(x, map){
	const v = x.trim();
	// {名|raw}:用户起的名字、文件名、报错原文 —— 对照里有就译,没有就照写,不让整句因此退回中文
	if(map === 'raw'){ const r = templateSlot(x); return r === undefined ? v : r; }
	if(map){ return HAS.call(TPL_MAPS, map) && HAS.call(TPL_MAPS[map], v) ? TPL_MAPS[map][v] : (CJK.test(v) ? undefined : v); }
	if(!CJK.test(x)){ return /、/.test(x) ? x.replace(/\s*、\s*/g, ', ') : x; }
	const w = westPlanetNode(v, curScopes);
	if(w !== undefined){ return w; }
	const e = exact(v);
	if(e !== undefined){ return e; }
	// 「甲/乙 / 丙/丁」「甲、乙」这类并列清单:每项整条对照(项里自带的「/」不切);带句读的(「标签：甲、乙。」)不是清单,交给下面
	const items = /[：:。；;]/.test(v) ? [v] : v.split(/\s+\/\s+|、/);
	if(items.length > 1){
		const tr = items.map((it)=>(CJK.test(it) ? (westPlanetNode(it, curScopes) || translatePiece(it) || bySegments(it)) : it));
		if(tr.every((t)=>t !== undefined && t !== null)){ return tr.join(v.indexOf('、') >= 0 ? ', ' : ' / '); }
	}
	const t = translatePiece(v);
	if(t !== undefined){ return t; }
	// 「木星 三合 差3.2°；土星 六合 差4.0°」几条并列:逐条按句式译
	if(/[；;]/.test(v)){
		const parts = v.split(/[；;]\s*/).map((it)=>(CJK.test(it) ? translatePiece(it) || bySegments(it) : it));
		if(parts.every((p)=>p !== undefined && p !== null)){ return parts.join('; '); }
	}
	const g = bySegments(v);
	if(g !== null && g !== undefined){ return g; }
	// 「初传未」「本命午」:槽里单独一个干支,写拼音
	return HAS.call(GZ_PY, v) ? GZ_PY[v] : undefined;
}
// 只写死一个汉字的句式(「行{0}」「{0}位」)几乎什么都配得上:槽里有中文时只认整条对照(或并列的整条),
// 不再往下套句式 / 切段 —— 否则「行运时间」会被读成「行」+「运时间」
const REL_CHAR = /[冲沖合刑害破克生会會拱夹夾击擊化]/;
const GZ_LIT = /[年月日时時柱宫宮位支干命坐向山]/;   // 「己日」「子时」「寅宫」「坐子」「午向」:单个干支只配这些字;「子限」「未明」里的不是干支
function looseSlot(x, lit){
	const v = x.trim();
	// 槽里只有一个汉字 = 多半是把一个词拆开了(「日期」「相位」「小格」),词该有自己的条目;干支、两星 / 两支的关系除外
	if(v.length === 1 && !REL_CHAR.test(lit) && !(HAS.call(GZ_PY, v) && GZ_LIT.test(lit))){ return undefined; }
	const one = (t)=>{ if(!CJK.test(t)){ return t; } const w = westPlanetNode(t, curScopes); if(w !== undefined){ return w; } const ex = exact(t); if(ex !== undefined){ return ex; } return HAS.call(GZ_PY, t) ? GZ_PY[t] : anywhere(t); };
	const e = one(v);
	if(e !== undefined && e !== null){ return e; }
	const items = v.split(/(\s*[、,，·+＋/]\s*)/);
	if(items.length < 3){ return undefined; }
	// 槽以顿号 / 斜杠开头或结尾 = 把一份并列清单从某一项中间劈开了(「天德合、天喜」被「{0}合{1}」劈成「天德」+「、天喜」)
	if(!items[0] || !items[items.length - 1]){ return undefined; }
	const out = items.map((t, i)=>(i % 2 === 1 ? (/[、，]/.test(t) ? ', ' : t) : one(t)));
	return out.every((t)=>t !== undefined && t !== null) ? out.join('') : undefined;
}
function buildTemplateIndex(){
	// 手写的排在生成的前面;同一句式手写优先
	const seen = new Set();
	const rows = [...TEMPLATES, ...GEN_TEMPLATES].filter(([zh])=>!seen.has(zh) && seen.add(zh));
	// 附加对照里的同一句式只在另有适用页时并存(各自认自己的页)
	const scopeOf = new Map(rows.map(([zh, , only])=>[zh, only]));
	EXTRA_TEMPLATES.forEach((r)=>{ if(!scopeOf.has(r[0]) || (scopeOf.get(r[0]) && r[2])){ rows.push(r); } });
	// 写死的字越多越先试:宽的句式(「月 {0} {1}」)不抢具体的(「月 接下来会 {0}（{1}）」);一样多的按书写顺序
	const bare = (zh)=>zh.replace(/\{[^}]*\}|\s/g, '');
	const hanOf = (t)=>[...new Set([...t].filter((ch)=>CJK.test(ch)))];
	const freq = new Map();
	const list = rows.map(([zh, en, only], i)=>{
		const han = hanOf(bare(zh));
		han.forEach((ch)=>freq.set(ch, (freq.get(ch) || 0) + 1));
		return { zh, en, only, w: bare(zh).length, i, han, one: [...bare(zh)].filter((ch)=>CJK.test(ch)).length === 1, few: !only && [...bare(zh)].filter((ch)=>CJK.test(ch)).length <= 2 && !SENTENCE_SLOT.test(zh), lits: zh.replace(/\{[^}]*\}/g, '\n').match(/[\u3400-\u4dbf\u4e00-\u9fff]+/g) || [], re: null, names: null };
	});
	const index = new Map();
	list.forEach((t)=>{
		const key = t.han.reduce((a, b)=>(a === null || freq.get(b) < freq.get(a) ? b : a), null);
		if(key === null){ return; }
		if(!index.has(key)){ index.set(key, []); }
		index.get(key).push(t);
	});
	return index;
}
// 「{0}天后」「{0}小时」「{0}周岁」:量词前只能是数(阿拉伯或汉字数)。「…→天后」的天后是神名,不是几天之后
const COUNT_TPL = /\}\s*(?:(?:天|日|年|个月|周|小时|分钟|秒)(?:后|前)|小时|分钟|周岁|岁起)$/;
// (私有区字符 = 夹在句中的行内元素占位,「约 <b>3</b> 小时」里包着的就是数)
const COUNT_SLOT = /^[\d.,~–\-\s一二两三四五六七八九十百千半几数约\uE000-\uE0FF]+$/;
// 写死不到三个汉字的句式太宽:槽里带着冒号 / 分号 / 句号的是另一句话,不是这条句式的一个空
const SENTENCE_SLOT = /[：；。]/;
function slotsMisfit(t, m){
	const last = m[m.length - 1];
	if(COUNT_TPL.test(t.zh) && last && !COUNT_SLOT.test(last)){ return true; }
	return t.few && m.slice(1).some((v)=>v && CJK.test(v) && SENTENCE_SLOT.test(v));
}
function byTemplate(core){
	if(core.length > TPL_CORE_MAX){ return undefined; }
	if(!templateIndex){ templateIndex = buildTemplateIndex(); }
	const cand = [];
	new Set(core).forEach((ch)=>{ const l = templateIndex.get(ch); if(l){ cand.push(...l); } });
	if(!cand.length){ return undefined; }
	cand.sort((x, y)=>y.w - x.w || x.i - y.i);
	for(let i = 0; i < cand.length; i += 1){
		const t = cand[i];
		if(t.only && !t.only.some((sc)=>curScopes.indexOf(sc) >= 0)){ continue; }
		if(!hasLiterals(core, t.lits)){ continue; }
		if(!t.re){ Object.assign(t, compileTemplate(t.zh)); }
		const m = core.match(t.re);
		if(!m || slotsMisfit(t, m)){ continue; }
		const vals = {};
		let ok = true;
		t.names.forEach((n, k)=>{ if(!ok){ return; } const v = (t.one && CJK.test(m[k + 1]) && !n.map) ? looseSlot(m[k + 1], t.zh) : templateSlot(m[k + 1], n.map); if(v === undefined){ ok = false; } else { vals[n.name] = v; } });
		// 可选槽紧跟在字母 / 数字后面时补一个空格(「第 2 爻」+「动」→ Line 2 Moving);槽里是空的不补
		if(ok){
			let out = ''; let from = 0;
			t.en.replace(/\{([a-z0-9]+)(\?)?(?:\|[a-z]+)?\}/g, (all, n, opt, at)=>{
				out += t.en.slice(from, at); from = at + all.length;
				const v = HAS.call(vals, n) ? `${vals[n]}` : '';
				out += opt && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(v) ? ` ${v}` : v;
				return '';
			});
			return (out + t.en.slice(from)).replace(/ {2,}/g, ' ').replace(/\s+$/, '');
		}
	}
	return undefined;
}

// 单段(不再切):整段 → 整句模板 → 句式。整句模板是逐句写死的,比通用句式(「标签：取值」之类)更准,排在前面
// 句式的槽值会再回到这里逐个译;槽值就是整句本身时(某条句式把原串原样递回来)会无限递归 —— 正在译的串记一笔,再遇到即当译不出
const inFlight = new Set();
function translatePiece(core){
	const e = exact(core);
	if(e !== undefined){ return e; }
	const span = yearSpanEn(core);   // 先于整句模板:「前{0}」会把跨元年的年段整段当成公元前
	if(span !== undefined){ return span; }
	if(inFlight.has(core)){ return undefined; }
	inFlight.add(core);
	try{
		if(curScopes.indexOf('bazi') >= 0 && BAZI_LINE.test(core)){
			const b = baziLineEn(core, translatePiece);
			if(b !== undefined){ return b; }
		}
		const t = byTemplate(core);
		if(t !== undefined){ return t; }
		const p = byPattern(core);
		return p !== undefined ? p : anywhere(core);
	}finally{ inFlight.delete(core); }
}

function punct(sep){
	const t = sep.trim();
	if(!t){ return sep; }
	return HAS.call(PUNCT, t) ? PUNCT[t] : sep;
}

// 切段时一次最多并几段(段与分隔符各占一位,取偶数)
const JOIN_MAX = 24;
function bySegments(core){
	const parts = core.split(SEP);
	if(parts.length < 2){ return undefined; }
	// 要么带中文的段全部有译文、整段换英文,要么整段保持原文(半中半英的句子不比原文好读;
	// 用户自己写的备注、AI 回答这类长句一般对不全,也就原样不动)。对不上的段记进未翻译清单
	const pending = [];
	const out = [];
	for(let i = 0; i < parts.length; i += 1){
		const p = parts[i];
		// 分隔符:整段换英文时换全角标点;中文里不留空的半角「, ; :」后面接着中文词,英文补一格
		if(i % 2 === 1){ out.push(/^[,;:]$/.test(p) && CJK.test(parts[i + 1] || '') ? `${p} ` : punct(p)); continue; }
		if(!p){ out.push(p); continue; }
		if(!CJK.test(p)){
			// 词条本身以拉丁字开头(「Rider–Waite–Smith (RWS) 韦特-史密斯」):从这一段起整条对得上就用整条,
			// 否则后面的中文段会被单独再译一遍(「… (RWS) Waite-Smith」)
			let hit; let end = i;
			for(let j = Math.min(parts.length - 1, i + JOIN_MAX); j > i; j -= 2){
				const span = parts.slice(i, j + 1).join('');
				if(!CJK.test(span)){ continue; }
				const e = exact(span);
				if(typeof e === 'string'){ hit = e; end = j; break; }
			}
			if(hit === undefined){ out.push(p); continue; }
			out.push(hit); i = end; continue;
		}
		// 括号里 / 分号后那半句本身带着逗号、冒号(「X（昼夜，各半）」):从这一段起先找能整条对上的最长连续几段,再退回单段
		let t; let to = i;
		for(let j = Math.min(parts.length - 1, i + JOIN_MAX); j > i; j -= 2){
			if(!parts[j]){ continue; }
			const span = parts.slice(i, j + 1).join('');
			const tail = j + 1 < parts.length && /^\s*[）)」】》]/.test(parts[j + 1]) ? parts[j + 1].trim() : '';   // 整条以收尾括号 / 引号结束(「或作「不专」」)
			const whole = tail ? exact(span + tail) : undefined;
			if(typeof whole === 'string'){ t = whole; to = j + 1; break; }
			const e = exact(span);
			if(typeof e === 'string'){ t = e; to = j; break; }
		}
		if(t === undefined){ t = translatePiece(p); }
		if(t === undefined){ pending.push(p); out.push(p); continue; }
		out.push(t);
		i = to;
	}
	if(pending.length){
		pending.forEach(noteMiss);
		return null;   // 切开了、但有段对不上(已按段记进清单)
	}
	return out.join('').replace(/ {2,}/g, ' ').trim();
}

// 「标签：取值」一行(局注： 一大段注解):标签、取值各按整段对照(取值的键在抽取时收拢了空白);
// 任一对不上 → undefined,交给切段。取值不带中文的(时间：12:30)不走这里
// 取值超过对照表最长单条(约 7k 字)就不按标签拆,免得长文白跑两遍模板
const BY_LABEL_MAX = 8000;
function byLabel(core){
	const m = core.match(/^([^：:\n]{1,8})[：:]\s*([\s\S]+)$/);
	if(!m || m[2].length > BY_LABEL_MAX || !CJK.test(m[2])){ return undefined; }
	const a = translatePiece(m[1].trim());
	if(a === undefined || a === null){ return undefined; }
	let b = translatePiece(m[2]);
	if(b === undefined && /\s/.test(m[2])){ b = translatePiece(m[2].replace(/\s+/g, ' ').trim()); }
	return b === undefined || b === null ? undefined : `${a}: ${b}`;
}

// 多行块(诗句 + 「荀注：」+ 多行注解 + 依据拼成的一整个文字节点)整块对不上时逐行对照:
// 从每行起,先找能拼成对照表整段键的最长连续几行(抽取时多行原文收成了一个空格;末行须有字,空行不并进来),
// 再退回单行(整句 → 模板 → 切段)。与切段同一口径:每个带中文的行都有着落(有译文,或对照记 null = 古籍原文留中文)
// 才整块换,否则整块原样(用户自己写的多行备注不会半中半英),对不上的行记进清单。
const LINES_MAX = 60;
const SPAN_MAX = 10;
function byLines(core){
	const lines = core.split('\n');
	if(lines.length < 2 || lines.length > LINES_MAX){ return undefined; }
	const out = [];
	let hit = false;
	let failed = false;
	let i = 0;
	while(i < lines.length){
		const raw = lines[i];
		if(!CJK.test(raw)){ out.push(raw); i += 1; continue; }
		let step = 0;
		for(let j = Math.min(lines.length, i + SPAN_MAX); j > i + 1 && !step; j -= 1){
			if(!lines[j - 1].trim()){ continue; }
			const e = exact(lines.slice(i, j).join(' ').replace(/\s+/g, ' ').trim());
			if(e === undefined){ continue; }
			if(e === null){ out.push(...lines.slice(i, j)); } else { out.push(`${raw.match(/^\s*/)[0]}${e}`); hit = true; }
			step = j - i;
		}
		if(step){ i += step; continue; }
		const mm = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
		let t = translatePiece(mm[2]);
		if(t === undefined){ t = byLabel(mm[2]); }
		if(t === undefined){
			t = bySegments(mm[2]);   // 切开后有段对不上 → null(已按段记进清单)
			if(t === undefined){ noteMiss(mm[2]); }
			if(t === undefined || t === null){ failed = true; }
		}
		if(t === undefined || t === null){ out.push(raw); } else { out.push(`${mm[1]}${t}${mm[3]}`); hit = true; }
		i += 1;
	}
	return hit && !failed ? out.join('\n') : null;
}

// 「中文名 English」「中文名(English)」这类双语标签(卡片标题、表头):作者写好的英文名就是该术语的英文正名,
// 中文那半的译文与它是同一个词(行星时 Planetary Hours → Planetary Hour + Planetary Hours)时只留英文名,不重复说两遍。
// 两半不是同一个词(使用 Gemini = Use Gemini)不在这里处理,照常往下逐段译。
const BILINGUAL = /^([^A-Za-z0-9]*?[㐀-鿿][^A-Za-z0-9]*?)\s*[（(]?\s*([A-Z][A-Za-z'’-]*(?:(?:\s+|\s*[/&]\s*)[A-Za-z'’-]+)*)\s*[)）]?$/;
const stemsOf = (t)=>`${t}`.toLowerCase().match(/[a-z]{4,}/g) || [];
const stem = (w)=>w.replace(/(ies|es|s)$/, '').slice(0, 6);
function byBilingual(core){
	const m = core.match(BILINGUAL);
	if(!m || m[1].replace(/\s/g, '').length > 12){ return undefined; }
	const latin = m[2].trim();
	if(!/[A-Za-z]{4,}/.test(latin)){ return undefined; }
	const zh = translatePiece(m[1].replace(/[\s·:：]+$/, '').trim());
	if(typeof zh !== 'string' || !zh){ return undefined; }
	const a = new Set(stemsOf(zh).map(stem));
	return stemsOf(latin).some((w)=>a.has(stem(w))) ? latin : undefined;
}

// scope:页面分区名(见 scriptMode.js 的 I18N_SCOPE_ATTR);该页有自己的对照就先查它。inHelp:这段字在帮助手册正文里
// 西洋占星页整节点星名单字:「日」「A 日」(字形 + 名)「金、火」「月·金·火」「日 / 金」→ 行星英文名;只认整节点,切词不借(见 enCatalog)
// 光一个「水 / 火 / 土」按行星:这几页里单写这三个字的几乎都是行星;真是火象 / 土象 / 水象元素的几处在出处标 data-horosa-i18n="elemshort"
const WEST_PLANET_NODE = /^([A-Za-z]\s?)?([（(])?([日月水金火木土天海冥罗计彗](?:\s*[、,，·/]\s*[日月水金火木土天海冥罗计])*)([)）])?$/;
// 不加顿号连写的几颗星(宫主星「火土」、居星「日水」):七曜加罗计,两颗以上;「月日」两字是日期,不算
const WEST_PLANET_RUN = /^[日月水金火木土罗计]{2,9}$/;
const ELEMENT_LIST = /^[木火土金水](?:\s*[·、，,\/]\s*[木火土金水]){1,4}$/;
function elementNode(core, scopes){
	if(!ELEMENT_LIST.test(core) || !scopes.some((s)=>ELEMENT_PAGES.indexOf(s) >= 0)){ return undefined; }
	return core.replace(/\s*[、，,]\s*/g, ', ').replace(/\s*([·/])\s*/g, ' $1 ').replace(/[木火土金水]/g, (c)=>ELEMENT_CHARS[c]);
}
function westPlanetNode(core, scopes){
	if(!scopes.length || WEST_PLANET_PAGES.indexOf(scopes[0]) < 0){ return undefined; }
	if(WEST_PLANET_RUN.test(core) && core !== '月日' && new Set(core).size === core.length){
		return [...core].map((c)=>WEST_PLANET_CHARS[c]).join(', ');
	}
	const m = core.match(WEST_PLANET_NODE);
	if(!m || !m[2] !== !m[4]){ return undefined; }
	const names = m[3].replace(/\s*[、,，]\s*/g, ', ').replace(/\s*·\s*/g, ' · ').replace(/\s*\/\s*/g, ' / ').replace(/[㐀-鿿]/g, (c)=>WEST_PLANET_CHARS[c]);
	return `${m[1] || ''}${m[2] ? `(${names})` : names}`;
}

// 原文自带英文小注的标签(「整宫制 Whole Sign」「飞马 Pegasus」)夹在长句里切段译时,中文那半译出来恰与小注同词
// →「Whole Sign Whole Sign」。只收「原文里本来就有」的那串英文的紧邻重复,别的重复(原文没有的)不动
const GLOSS_DUP = /(^|[^A-Za-z])([A-Za-z][A-Za-z'’-]*(?: [A-Za-z][A-Za-z'’-]*){0,4}) \2(?![A-Za-z])/g;
// 中文用半角标点时两侧不留空格(「标题(缺省:甲)」「技能「甲」已保存」),译成英文要补上;
// 原文里本来就连写的(公式「asin(x)」、时刻「13:15」、「(s)」)不动
// 直引号成对看(单数 = 引号内):引号里两头不留空格,引号外挨着字的一侧补空格。个数是奇数就不动(英寸 / 角秒)
function tidyQuotes(t){
	const seg = t.split('"');
	if(seg.length < 3 || seg.length % 2 === 0){ return t; }
	return seg.map((x, i)=>{
		if(i % 2 === 1){ return `"${x.trim()}"`; }
		let y = x;
		if(i > 0 && /^[A-Za-z0-9(]/.test(y)){ y = ` ${y}`; }
		if(i < seg.length - 1 && /[A-Za-z0-9,;:.)]$/.test(y)){ y = `${y} `; }
		return y;
	}).join('');
}
function tidySeams(out, core){
	let o = out;
	const kept = (t)=>core.indexOf(t) >= 0;
	if(/[㐀-鿿)）」][(（]/.test(core)){ o = o.replace(/([A-Za-z0-9.]*[A-Za-z0-9)"”])\((?!s\))/g, (m, w)=>(kept(m) ? m : `${w} (`)); }
	if(/[)）][㐀-鿿「]/.test(core)){ o = o.replace(/\)(["“]?[A-Za-z0-9]+)/g, (m, w)=>(kept(m) ? m : `) ${w}`)); }
	if(/[㐀-鿿)）」]:\S/.test(core)){ o = o.replace(/([A-Za-z)"”]):(?=[A-Za-z0-9(+\-−—"“])/g, '$1: '); }
	if(/[㐀-鿿)）」][,;]\S/.test(core)){ o = o.replace(/([A-Za-z)"”])([,;])(?=[A-Za-z0-9("“])/g, (m, a, b, at, all)=>(kept(all.slice(Math.max(0, at - 1), at + 4)) ? m : `${a}${b} `)); }
	if(/[「“]/.test(core)){ o = tidyQuotes(o); }
	if(/[)）][—–]/.test(core)){ o = o.replace(/\)(?=[—–])/g, ') '); }
	if(/[)）]\/ \S/.test(core)){ o = o.replace(/\)\/ (?=\S)/g, ') / '); }
	// 中文的双破折号「——」:英文只用一道 em dash,夹在两段字之间时前后各空一格,在串首时后空一格(「… 24000 chars — if content …」)
	if(core.indexOf('——') >= 0){ o = o.replace(/(^|\S)[ \u00a0]*——[ \u00a0]*(?=\S)/g, (m, a)=>(a ? `${a} — ` : '— ')); }
	return o;
}
// 「Sagittarius(射手)」:括注里的中文译出来与原文那串英文同词,括注省去
const GLOSS_PAREN = /(^|[^A-Za-z])([A-Za-z][A-Za-z'’-]*(?: [A-Za-z][A-Za-z'’-]*){0,4}) ?[(（]\2[)）]/g;
function dedupeGloss(out, core){
	if(typeof out !== 'string' || out.indexOf(' ') < 0){ return out; }
	return out.replace(GLOSS_PAREN, (all, pre, phrase)=>(core.indexOf(phrase) >= 0 ? `${pre}${phrase}` : all))
		.replace(GLOSS_DUP, (all, pre, phrase)=>(core.indexOf(phrase) >= 0 ? `${pre}${phrase}` : all));
}

// 数目是 1 时量词用单数(「{0} 枚」→「1 piece」)。只认独立的数:串首、或标点 / 分隔点之后 —— 「House 1 planets」里的 1 是序号,不动
const PLURAL_ONE = /(^|[(,;:·—|]\s*|\d [a-z]+ in )1 (pieces|items|backs|cards|lines|layers|times|charts|records|matches|hits|points|days|years|months|weeks|hours|minutes|signs|stars|planets|results|rows|cases|entries|groups|steps|coins|names|characters|paragraphs|books|messages|candidates|sections|places|rules|events|counterexamples|chars|tokens|rounds|yrs|chats|ranges|techniques|chapters|bars|periods|duplicates|intervals|moments|volumes|vols|images|models|combinations|figures|terms|settings|schemes|categories|highlights|notes|pages|passages|materials|conditions|files|works|sources|tags|excerpts|classics|titles|citations|aspects|conflicts|contacts|segments|samples|suggestions|notices|warnings|drafts|copies)(?![A-Za-z-])/g;
const ONE_IRREG = { matches: 'match', entries: 'entry', categories: 'category', copies: 'copy' };
function singularOne(t){
	if(t.indexOf('1 ') < 0){ return t; }
	const one = (s)=>s.replace(PLURAL_ONE, (x, pre, w)=>`${pre}1 ${ONE_IRREG[w] || w.slice(0, -1)}`);
	// 页数缩写:1 页是「1 p.」,不是「1 pp.」
	return one(one(t)).replace(/(^|[(,;:·—|]\s*)1 pp\./g, '$11 p.');   // 「1 place in 1 paragraphs」后一个接在前一个后面,一遍只认得到前一个
}

function toEnOnce(text, scope, inHelp){
	const s = text === undefined || text === null ? '' : `${text}`;
	// 单独成节点的中文标点(标签与取值之间的「：」、句末「。」)换成英文标点
	// (译文首尾的空格交给 scriptMode 的接缝处理:挨着标点 / 没有邻居时去掉)
	if(s && ONLY_CJK_PUNCT.test(s)){ return [...s.trim()].map((c)=>(HAS.call(PUNCT, c) ? PUNCT[c] : c)).join('').replace(/ {2,}/g, ' '); }
	if(!s){ return s; }
	// 中文界面沿用的宫制拼写少一个 i;英文界面按通行拼写 Alcabitius
	if(s.indexOf('Alcabitus') >= 0 && !CJK.test(s)){ return s.replace(/\bAlcabitus\b/g, 'Alcabitius'); }
	// 没有中文、只夹着全角标点的字(度数后的「；」「：」、括号):标点换成半角
	// 「）— 」这类夹在两段字之间的标点节点:右括号贴着破折号时同整句一样空一格(「(Upright) — 」)
	if(!CJK.test(s)){ return FW_PUNCT.test(s) ? s.replace(FW_PUNCT_G, (c)=>PUNCT[c]).replace(/\)(?=[—–])/g, ') ').replace(/ {2,}/g, ' ') : s; }
	const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
	const lead = m[1]; const core = m[2]; const trail = m[3];
	const scopes = scope ? `${scope}`.split(/\s+/).filter(Boolean) : [];
	scopeTables = [];
	scopes.forEach((sc)=>[SCOPED, GEN_SCOPED, EXTRA_SCOPED].forEach((t)=>{ if(HAS.call(t, sc)){ scopeTables.push(t[sc]); } }));
	curScope = scopes[0];
	curScopes = scopes;
	curHelp = !!inHelp;
	const inQimen = scopes.indexOf('dunjia') >= 0 || scopes.indexOf('sanshiunited') >= 0;
	const zeriCond = scopes.indexOf('zeri') >= 0 && !(scopes.indexOf(BOARD_SCOPE) >= 0 && [...core].length === 1);
	try{
		let out = westPlanetNode(core, scopes);
		if(out === undefined){ out = elementNode(core, scopes); }
		if(out === undefined && VEDIC_COND.test(core) && scopes.indexOf('indiachart') >= 0){ out = vedicCondEn(core); }
		// 河洛理数的短句与邵子神数的 64 钥匙:词条按「卦变 + 象数 + 事项」拼成,按词拆开译
		if(out === undefined && scopes.indexOf('shusuan') >= 0){ out = heluoEn(core, translatePiece) || shaoziKeyEn(core); }
		// 择日条件卡的描述与实际值:由条件表按「柱 / 宫 / 星 + 关系 + 取值」拼出,照拼法拆开译(上万种组合,不逐条对照)
		// 整条已有现成译文的先用现成的(「水平」「木旺」是普通说法,不当成「水星 · 平」);要照条件写法译的列在 ZERI_COND_FIRST。七政择日里「木旺」说的是木星
		if(out === undefined && zeriCond && !ZERI_PLAIN.has(core)){
			const ready = exact(core);
			if(typeof ready !== 'string' || CJK.test(ready) || ZERI_COND_FIRST.has(core) || (STAR_STATE.test(core) && scopes.indexOf('guolao') >= 0)){
				out = /^[金木水火土]弱$/.test(core) && scopes.indexOf('guolao') < 0 ? undefined : zeriCondEn(core, translatePiece, false, inQimen);
			}
		}
		if(out === undefined){ out = translatePiece(core); }
		// 对照表的键在抽取时把空白串(含换行)收成一个空格:多行原文(模板字面量的说明段)按收拢后的整段再对一次,
		// 免得整段译文在那里却退回逐段切词
		if(out === undefined && /\s\s|[\t\n\r\f\v]/.test(core)){ out = translatePiece(core.replace(/\s+/g, ' ')); }
		if(out === undefined){ out = byBilingual(core); }
		if(out === undefined && core.indexOf('\n') >= 0){ out = byLines(core); }
		if(out === undefined){ out = byLabel(core); }
		if(out === undefined){ out = bySegments(core); }
		if((out === undefined || out === null || CJK.test(out)) && zeriCond){
			const z = zeriCondEn(core, translatePiece, true, inQimen);
			if(z !== undefined){ out = z; }
		}
		// 盘图以外的单字术语与连写:别的对照都落空(或只译出一半)时,每一段都认得才整串换
		if((out === undefined || out === null || CJK.test(out)) && scopes.indexOf(GLYPH_SCOPE) >= 0){
			const g = glyphTextEn(core, scopes.find((x)=>GLYPH_PAGES.indexOf(x) >= 0) || scopes[0], translatePiece);
			if(g !== undefined){ out = g; }
		}
		if(out === null){ return s; }
		if((out === undefined || CJK.test(out)) && partials.size < MISS_MAX && !partials.has(core)){ partials.set(core, curScope); }
		if(out === undefined){ noteMiss(core); return s; }
		out = dedupeGloss(out, core);
		out = singularOne(tidySeams(out, core));
		// 译成空(英文语序已在别处表达的句尾字):两侧空白只留一份,免得「☉  (庙)」
		if(out === '' && lead && trail){ return lead; }
		return `${lead}${out}${trail}`;
	}finally{
		scopeTables = [];
		curScope = undefined;
		curScopes = [];
		curHelp = false;
	}
}

// 合参页里摆的是各单术页的同一批卡片:本页对照译不全时,依次借所含单术页的分区再译一遍,整串译全才采用
const SCOPE_PARENTS = { sanshiunited: ['dunjia', 'taiyi', 'liureng'] };
function toEnScoped(text, scope, inHelp){
	const out = toEnOnce(text, scope, inHelp);
	if(!scope || typeof out !== 'string' || !CJK.test(out)){ return out; }
	const scopes = `${scope}`.split(/\s+/).filter(Boolean);
	const host = scopes.find((x)=>HAS.call(SCOPE_PARENTS, x));
	if(!host){ return out; }
	const core = `${text}`.trim();
	for(const p of SCOPE_PARENTS[host]){
		if(scopes.indexOf(p) >= 0){ continue; }
		const r = toEnOnce(text, `${scopes.join(' ')} ${p}`, inHelp);
		if(!CJK.test(r)){ misses.delete(core); partials.delete(core); return r; }
	}
	return out;
}

// 后端有些字段直接出繁体(河洛理数的「澤地萃」「含艮為天元」),对照与句式按简体写:原样译不全时按简体再查一次,
// 整段译全了才用,否则仍给原文。典籍页的书名、作者本来就留原字,不走这一步。
export function toEn(text, scope, inHelp){
	const out = toEnScoped(text, scope, inHelp);
	if(typeof out !== 'string' || !CJK.test(out) || /(^|\s)dianji(\s|$)/.test(`${scope || ''}`)){ return out; }
	const src = `${text}`;
	const plain = enT2s(src);
	if(plain === src){ return out; }
	const again = toEnScoped(plain, scope, inHelp);
	misses.delete(plain.trim()); partials.delete(plain.trim());
	if(CJK.test(again)){ return out; }
	misses.delete(src.trim()); partials.delete(src.trim());
	return again;
}

// 未翻译清单(按出现次数排;scope = 首次出现所在的页面分区,补译时据此归页);reset 清零。只读本次运行的统计,不碰任何存储。
export function enMisses(){
	return Array.from(misses.entries()).sort((a, b)=>b[1].count - a[1].count).map(([text, m])=>({ text, count: m.count, scope: m.scope }));
}
export function enPartials(){
	return Array.from(partials.entries()).map(([text, scope])=>({ text, scope }));
}
export function resetEnMisses(){
	misses.clear();
	partials.clear();
}
if(typeof window !== 'undefined'){
	window.__horosaI18n = { misses: enMisses, partials: enPartials, reset: resetEnMisses, phraseCount: ()=>Object.keys(PHRASES).length + Object.keys(GEN_PHRASES).length + Object.keys(EXTRA_PHRASES).length };
}

export default toEn;
