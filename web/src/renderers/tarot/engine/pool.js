// 抽牌池(洗牌与实体牌局共用的单一来源)+ 实体牌局报出牌面的结构归一。
import { getDeckCards } from './deckRegistry.js';
import { makeBlankCard } from '../decks/core78.js';
import { SPREADS } from './spreads.js';
import { isTrumpArcana } from './cardSchema.js';

export function readingPool(deck, spreadType, eff){
	let cards = getDeckCards(deck.id);
	const spread = SPREADS[spreadType];
	if(spread && spread.subset === 'majors'){
		cards = cards.filter((c) => isTrumpArcana(c.arcana));
	}else if(eff && eff.includeBlank && deck.caps && deck.caps.blank){
		cards = cards.concat([makeBlankCard(deck.size)]);
	}
	return cards;
}

export function normalizeDrawn(v){
	if(!Array.isArray(v) || !v.length){ return null; }
	const out = [];
	for(let i = 0; i < v.length; i++){
		const d = v[i];
		const id = d && typeof d === 'object' ? Number(d.id) : NaN;
		if(!Number.isInteger(id) || id < 0){ return null; }
		out.push({ id, reversed: !!(d && d.reversed) });
	}
	return out;
}
