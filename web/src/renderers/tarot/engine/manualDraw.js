// 实体牌局:用户用自己的实体牌洗切、抽出,再按牌阵位序把牌面(含正逆)报进来 —— 引擎只按报出的牌成阵(reading.js 的 settings.drawn),
// 不洗牌、不补牌。这里管两件事:① 把报出的牌名认成本牌组的牌(各派牌名 / 中英文 / sid);② 核这一局报得齐不齐、牌在不在池里。
import { getDeck, getDeckCards } from './deckRegistry.js';
import { displayName, displayNameCn, displayNameEn, isTarotStructured } from './cardSchema.js';
import { SPREADS } from './spreads.js';
import { resolveSettings } from './reading.js';
import { readingPool, normalizeDrawn } from './pool.js';
import { resolveSignificatorSid } from './significator.js';

const SUIT_WORDS = [
	['wands', ['权杖', '权仗', '魔杖', '木杖', '棍', '棒', '杖', 'wands', 'wand', 'batons', 'baton', 'bâtons', 'staves', 'rods', 'clubs']],
	['cups', ['圣杯', '杯', 'cups', 'cup', 'coupes', 'chalices']],
	['swords', ['宝剑', '剑', 'swords', 'sword', 'épées', 'epees', 'spades']],
	['pentacles', ['星币', '钱币', '金币', '硬币', '五角星', '圆盘', '币', 'pentacles', 'pentacle', 'disks', 'disk', 'discs', 'coins', 'deniers']],
];
const RANK_WORDS = {
	1: ['一', '1', 'ace', 'one', '王牌', '首牌', 'a', 'as'], 2: ['二', '2', 'two'], 3: ['三', '3', 'three'], 4: ['四', '4', 'four'], 5: ['五', '5', 'five'],
	6: ['六', '6', 'six'], 7: ['七', '7', 'seven'], 8: ['八', '8', 'eight'], 9: ['九', '9', 'nine'], 10: ['十', '10', 'ten'],
};
const COURT_WORDS = {
	侍从: ['侍从', '侍者', '侍卫', '侍童', '随从', 'page', 'valet', 'knave', 'jack'],
	骑士: ['骑士', 'knight', 'cavalier'],
	王后: ['王后', '皇后', '女王', 'queen', 'reine'],
	国王: ['国王', 'king', 'roi'],
	王子: ['王子', 'prince'],
	公主: ['公主', 'princess'],
};
const RANK_OF = {};
Object.keys(RANK_WORDS).forEach((n) => RANK_WORDS[n].forEach((w) => { RANK_OF[w] = n; }));
Object.keys(COURT_WORDS).forEach((c) => COURT_WORDS[c].forEach((w) => { RANK_OF[w] = c; }));
const SUIT_OF = {};
SUIT_WORDS.forEach(([s, ws]) => ws.forEach((w) => { SUIT_OF[w] = s; }));
const byLenDesc = (a, b) => b.length - a.length;
const SUIT_LIST = Object.keys(SUIT_OF).sort(byLenDesc);
const RANK_LIST = Object.keys(RANK_OF).sort(byLenDesc);

function squash(s){
	return `${s === undefined || s === null ? '' : s}`.toLowerCase().normalize('NFC')
		.replace(/[\s·•・._\-–—'’"“”()（）【】[\]]+/g, '')
		.replace(/^the/, '');
}
function minorKey(s){
	const t = squash(s).replace(/of/g, '').replace(/([^王首])牌$/, '$1');
	if(!t){ return ''; }
	for(const sw of SUIT_LIST){
		if(t.startsWith(sw)){ const r = t.slice(sw.length); if(RANK_OF[r]){ return `${SUIT_OF[sw]}|${RANK_OF[r]}`; } }
	}
	for(const rw of RANK_LIST){
		if(t.startsWith(rw)){ const r = t.slice(rw.length); if(SUIT_OF[r]){ return `${SUIT_OF[r]}|${RANK_OF[rw]}`; } }
	}
	return '';
}
function nameKeys(s){
	const out = [];
	const q = squash(s);
	if(q){ out.push(q); }
	const m = minorKey(s);
	if(m){ out.push(`#${m}`); }
	return out;
}

const TAIL_REV = /^(.+?)\s*(?:[(（【[]\s*)?(?:逆位|倒立|逆)(?:\s*[)）】\]])?$/;
const TAIL_REV_EN = /^(.+?)(?:\s+|\s*[(（【[]\s*)(?:reversed|rev|rx|r)(?:\s*[)）】\]])?$/i;
const TAIL_UP = /^(.+?)\s*(?:[(（【[]\s*)?正位(?:\s*[)）】\]])?$/;
const TAIL_UP_BARE = /^(.+?)(?:\s+|\s*[(（【[]\s*)(?:正|upright|up)(?:\s*[)）】\]])?$/i;
const HEAD_REV = /^(?:逆位|倒立|逆)[\s:：、,，]*(.+)$/;
const HEAD_UP = /^(?:正位[\s:：、,，]*|正[\s:：、,，]+)(.+)$/;

export function parseCardRef(raw){
	if(raw && typeof raw === 'object' && !Array.isArray(raw)){
		const rev = raw.reversed;
		const inner = raw.card !== undefined ? raw.card : (raw.sid !== undefined ? raw.sid : raw.name);
		const p = inner === undefined ? { ref: '', reversed: undefined } : parseCardRef(inner);
		return { ref: p.ref, reversed: rev === undefined || rev === null ? p.reversed : !!rev, ...(raw.id !== undefined ? { id: raw.id } : {}) };
	}
	const s = `${raw === undefined || raw === null ? '' : raw}`.trim();
	const tries = [[HEAD_REV, true], [HEAD_UP, false], [TAIL_REV, true], [TAIL_REV_EN, true], [TAIL_UP, false], [TAIL_UP_BARE, false]];
	for(const [re, rev] of tries){
		const m = s.match(re);
		if(m && m[1].trim()){ return { ref: m[1].trim(), reversed: rev }; }
	}
	return { ref: s, reversed: undefined };
}

function cardNameTiers(card, deck){
	const t1 = [];
	const t2 = [];
	if(isTarotStructured(card)){
		[displayNameCn(card, deck), displayNameEn(card, deck), displayName(card, deck)].forEach((n) => t1.push(...nameKeys(n)));
	}else{
		t1.push(...nameKeys(card.name_cn), ...nameKeys(card.name_en));
	}
	t2.push(...nameKeys(card.name_cn), ...nameKeys(card.name_en));
	if(card.names && typeof card.names === 'object'){ Object.keys(card.names).forEach((k) => t2.push(...nameKeys(card.names[k]))); }
	return [t1, t2];
}

export function resolveCardRef(deckId, ref, pool){
	const deck = getDeck(deckId);
	const cards = Array.isArray(pool) ? pool : getDeckCards(deck.id);
	if(ref && typeof ref === 'object' && ref.id !== undefined){
		const id = Number(ref.id);
		const c = cards.find((x) => x.id === id);
		return c ? { ok: true, card: c } : { ok: false, message: `本局牌池里没有编号 ${ref.id} 的牌` };
	}
	const raw = `${ref === undefined || ref === null ? '' : ref}`.trim();
	if(!raw){ return { ok: false, message: '有一张没写牌名' }; }
	const bySid = cards.find((c) => c.sid === raw || c.sid === raw.toLowerCase());
	if(bySid){ return { ok: true, card: bySid }; }
	const keys = nameKeys(raw);
	if(!keys.length){ return { ok: false, message: `认不出「${raw}」` }; }
	const tiers = cards.map((c) => ({ c, t: cardNameTiers(c, deck) }));
	for(let layer = 0; layer < 2; layer++){
		const hit = tiers.filter((x) => x.t[layer].some((k) => keys.indexOf(k) >= 0)).map((x) => x.c);
		const uniq = hit.filter((c, i) => hit.findIndex((y) => y.id === c.id) === i);
		if(uniq.length === 1){ return { ok: true, card: uniq[0] }; }
		if(uniq.length > 1){ return { ok: false, message: `「${raw}」在${deck.title}里对得上不止一张(${uniq.slice(0, 4).map((c) => `${displayNameCn(c, deck)}=${c.sid}`).join('、')}),请写全名或 sid` }; }
	}
	return { ok: false, message: `「${raw}」不是${deck.title}这一局里的牌(写本牌组的中文 / 英文牌名或 sid,如 ${cards.slice(0, 2).concat(cards.slice(-1)).map((c) => c.sid).join(' / ')})` };
}

export function drawnCountOf(spreadType){
	const sp = SPREADS[spreadType];
	if(!sp){ return 0; }
	return sp.firstReversal ? null : sp.positions.length;
}

export function drawnFits(deckId, spreadType, drawnInput, settings){
	const deck = getDeck(deckId);
	const sp = SPREADS[spreadType];
	if(!deck || !sp){ return { ok: false, message: '牌组或牌阵不认' }; }
	const allowed = (deck.caps && deck.caps.spreads) || Object.keys(SPREADS);
	if(allowed.indexOf(spreadType) < 0){ return { ok: false, message: `${deck.title}不用「${sp.label}」这个牌阵` }; }
	if(sp.ook){ return { ok: false, message: '开钥要整副七十八张逐次分堆计数,实体牌局报不全;请改别的牌阵,或在塔罗页抽牌' }; }
	const drawn = normalizeDrawn(drawnInput);
	if(!drawn){ return { ok: false, message: '没有报出牌面' }; }
	const eff = resolveSettings(deck, settings || {});
	const pool = readingPool(deck, spreadType, eff);
	const need = drawnCountOf(spreadType);
	if(need !== null && drawn.length !== need){ return { ok: false, message: `「${sp.label}」要 ${need} 张,报了 ${drawn.length} 张` }; }
	if(need === null){
		if(!eff.reversals){ return { ok: false, message: '单张逆位占卜以第一张逆位牌为讯息,须开启逆位' }; }
		const firstRev = drawn.findIndex((d) => d.reversed);
		if(firstRev < 0){ return { ok: false, message: '单张逆位占卜要按翻牌顺序报到第一张逆位牌为止(最后一张标逆位)' }; }
		if(firstRev !== drawn.length - 1){ return { ok: false, message: `第 ${firstRev + 1} 张已是逆位,翻牌到此为止,后面 ${drawn.length - firstRev - 1} 张不该再翻` }; }
		if(drawn.length > pool.length){ return { ok: false, message: '报的张数比整副还多' }; }
	}
	const ids = pool.map((c) => c.id);
	const missing = drawn.filter((d) => ids.indexOf(d.id) < 0);
	if(missing.length){ return { ok: false, message: sp.subset === 'majors' ? `「${sp.label}」只用大牌,报了大牌以外的牌` : '有牌不在本局牌池里' }; }
	const dup = drawn.find((d, i) => drawn.findIndex((x) => x.id === d.id) !== i);
	if(dup){ const c = pool.find((x) => x.id === dup.id); return { ok: false, message: `「${displayNameCn(c, deck)}」报了两次(一副牌每张只有一张)` }; }
	const sigSid = deck.caps && deck.caps.significator ? resolveSignificatorSid(eff.sig) : null;
	if(sigSid){
		const sig = pool.find((c) => c.sid === sigSid);
		if(sig && drawn.some((d) => d.id === sig.id)){ return { ok: false, message: `「${displayNameCn(sig, deck)}」是这一局的指示牌,抽牌前已从牌堆里拿出,不会再抽到` }; }
	}
	return { ok: true };
}

export function resolveDrawnInput(deckId, spreadType, list, settings){
	if(!Array.isArray(list) || !list.length){ return { ok: false, message: 'cards 须为按牌阵位序报出的牌(数组)' }; }
	const deck = getDeck(deckId);
	const eff = resolveSettings(deck, settings || {});
	const pool = readingPool(deck, SPREADS[spreadType] ? spreadType : 'single', eff);
	const drawn = [];
	const cards = [];
	let reversedGiven = false;
	for(let i = 0; i < list.length; i++){
		const p = parseCardRef(list[i]);
		const r = resolveCardRef(deck.id, p.id !== undefined ? { id: p.id } : p.ref, pool);
		if(!r.ok){ return { ok: false, message: `第 ${i + 1} 张:${r.message}` }; }
		if(p.reversed){ reversedGiven = true; }
		drawn.push({ id: r.card.id, reversed: !!p.reversed });
		cards.push(r.card);
	}
	return { ok: true, drawn, cards, reversedGiven };
}
