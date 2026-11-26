/** Bundled artwork. Historical sources and per-card hashes live in tarot-art/historical-sources.json. */
const SUIT_CODES: Record<string,string> = {
  wands:"wa", cups:"cu", swords:"sw", pentacles:"pe",
};
const COURTS: Record<string,string> = {
  page:"pa", knight:"kn", queen:"qu", king:"ki",
};
const CORE_MAJORS = new Set([
  "the_fool", "the_magician", "high_priestess", "the_empress", "the_emperor",
  "the_hierophant", "the_lovers", "the_chariot", "justice", "the_hermit",
  "wheel_of_fortune", "strength", "hanged_man", "death", "temperance",
  "the_devil", "the_tower", "the_star", "the_moon", "the_sun", "judgement", "the_world",
]);
const MINCHIATE_MAJORS = new Set([
  "the_fool", "temperance", "strength", "justice", "wheel_of_fortune", "the_chariot",
  "hanged_man", "death", "the_devil", "the_tower", "the_star", "the_moon", "the_sun",
  "the_world", "judgement",
]);
const VISCONTI_MISSING = new Set(["the_devil", "the_tower", "pentacles_knight", "swords_03", "cups_king"]);
const CORE_MINOR = /^(wands|cups|swords|pentacles)_(0[1-9]|10|page|knight|queen|king)$/;
const MINCHIATE_EXTRA = /^minchiate_(virtue_[0-3]|elem_[0-3]|zod_(?:[0-9]|1[01]))$/;
const LENORMAND = /^lenormand_(0[1-9]|[12][0-9]|3[0-6])$/;
const PLAYING_CARD = /^card_(hearts|clubs|diamonds|spades)_(0[1-9]|1[0-3])$/;

export function sourceCardArtUrl(deckId:string, card:Record<string,any>|null):string|null {
  if (!card) return null;
  const major = card.arcana === "major" ||
    (typeof card.arcana === "string" && card.arcana.endsWith("_trump"));
  if(deckId === "rws") {
    if(major) return Number.isInteger(card.number)
      ? `tarot-art/rws/ar${String(card.number).padStart(2,"0")}.jpg` : null;
    const suit=SUIT_CODES[card.suit];
    if(!suit) return null;
    const court=card.court ? COURTS[card.court] : null;
    if(card.court) return court ? `tarot-art/rws/${suit}${court}.jpg` : null;
    if(card.number===1) return `tarot-art/rws/${suit}ac.jpg`;
    if(card.number>=2 && card.number<=10) {
      return `tarot-art/rws/${suit}${String(card.number).padStart(2,"0")}.jpg`;
    }
    return null;
  }
  const sid = typeof card.sid === "string" ? card.sid : "";
  if (deckId === "lenormand" && LENORMAND.test(sid)) {
    return `tarot-art/lenormand-dondorf/${sid}.webp`;
  }
  if (deckId === "cartomancy" && PLAYING_CARD.test(sid)) {
    return `tarot-art/cartomancy/${sid}.webp`;
  }
  if (deckId === "tdm" && (CORE_MAJORS.has(sid) || CORE_MINOR.test(sid))) {
    return `tarot-art/marseille-noblet/${sid}.webp`;
  }
  if (deckId === "visconti" && (CORE_MAJORS.has(sid) || CORE_MINOR.test(sid)) && !VISCONTI_MISSING.has(sid)) {
    return `tarot-art/visconti/${sid}.webp`;
  }
  if (deckId === "minchiate" && (MINCHIATE_MAJORS.has(sid) || CORE_MINOR.test(sid) || MINCHIATE_EXTRA.test(sid))) {
    return `tarot-art/minchiate/${sid}.webp`;
  }
  if(["wirth","egyptian"].includes(deckId) && major &&
    typeof card.sid==="string" && card.sid) {
    return `tarot-art/${deckId}/${card.sid}.jpg`;
  }
  return null;
}
export function sourceDeckHasRealArt(id:string):boolean {
  return ["rws","tdm","wirth","egyptian","visconti","minchiate","lenormand","cartomancy"].includes(id);
}
export function sourceDeckMajorsOnly(id:string):boolean {
  return ["wirth","egyptian"].includes(id);
}
export function sourceDeckArtNote(id:string):string | null {
  if (id === "tdm") return "马赛牌面为 Jean Noblet 木刻复原；缺失的权杖六至十取自 Jacques Viéville。";
  if (id === "visconti") return "历史牌面已收录 73 张；恶魔、高塔、星币骑士、宝剑三与圣杯国王以符号呈现。";
  if (id === "minchiate") return "已收录 91 张可对应的历史牌面；其余牌因历史牌序和当前牌库定义不同，以符号呈现。";
  if (id === "lenormand") return "已收录 36 张 Dondorf 雷诺曼历史牌面；月亮牌取自大英博物馆馆藏扫描。";
  if (id === "cartomancy") return "已收录 52 张标准扑克牌面。";
  if (sourceDeckMajorsOnly(id)) return "真实牌面仅收录 22 张大牌；花色小牌以符号呈现。";
  return null;
}
