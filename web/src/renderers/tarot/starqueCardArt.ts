import { resolveAppBasePath } from "../../platform/appBaseUrl";
import type { TarotCardRecord } from "./tarotTypes";

/** Bundled artwork. Historical sources and per-card hashes live in tarot-art/historical-sources.json. */
export type TarotArtTier = "historical" | "public_domain_skin" | "vector_art";

/**
 * Resolves a canonical relative tarot artwork key (e.g. `tarot-art/rws/ar00.webp`)
 * against the SPA app root when running on nested Browser History routes like
 * `/chart/result`, while preserving relative output at root `/` for unit contracts.
 */
export function resolveTarotArtSrc(relativePath: string | null | undefined): string | null {
  if (!relativePath) return null;
  if (/^(?:https?:|data:|blob:|\/)/i.test(relativePath)) return relativePath;
  const clean = relativePath.replace(/^\/+/, "");
  const base = resolveAppBasePath();
  if (base !== "/") return `${base}${clean}`;
  if (typeof window !== "undefined" && typeof window.location?.pathname === "string") {
    const pathname = window.location.pathname;
    if (pathname.indexOf("/", 1) !== -1) {
      return `/${clean}`;
    }
  }
  return clean;
}

const SUIT_CODES: Record<string, string> = {
  wands: "wa", cups: "cu", swords: "sw", pentacles: "pe",
};
const COURTS: Record<string, string> = {
  page: "pa", knight: "kn", queen: "qu", king: "ki",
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
const SIBILLA = /^sibilla_(hearts|clubs|diamonds|spades)_(0[1-9]|1[0-3])$/;

const HISTORICAL_DECKS = new Set([
  "rws", "tdm", "etteilla", "visconti", "minchiate",
  "wirth", "egyptian", "lenormand", "sibilla", "cartomancy",
]);
const PUBLIC_DOMAIN_SKIN_DECKS = new Set(["golden_dawn", "bota"]);

export function sourceCardArtUrl(deckId: string, card: TarotCardRecord | null | undefined): string | null {
  if (!card) return null;
  const major = card.arcana === "major" ||
    (typeof card.arcana === "string" && card.arcana.endsWith("_trump"));
  if (deckId === "rws") {
    if (major) {
      return Number.isInteger(card.number)
        ? `tarot-art/rws/ar${String(card.number).padStart(2, "0")}.webp`
        : null;
    }
    const suit = typeof card.suit === "string" ? SUIT_CODES[card.suit] : undefined;
    if (!suit) return null;
    const court = typeof card.court === "string" ? COURTS[card.court] : null;
    if (card.court) return court ? `tarot-art/rws/${suit}${court}.webp` : null;
    if (card.number === 1) return `tarot-art/rws/${suit}ac.webp`;
    if (typeof card.number === "number" && card.number >= 2 && card.number <= 10) {
      return `tarot-art/rws/${suit}${String(card.number).padStart(2, "0")}.webp`;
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
  if (deckId === "sibilla" && SIBILLA.test(sid)) {
    return `tarot-art/sibilla/${sid}.webp`;
  }
  if (deckId === "tdm" && (CORE_MAJORS.has(sid) || CORE_MINOR.test(sid))) {
    return `tarot-art/marseille-noblet/${sid}.webp`;
  }
  if (deckId === "etteilla" && (CORE_MAJORS.has(sid) || CORE_MINOR.test(sid))) {
    return `tarot-art/etteilla/${sid}.webp`;
  }
  if (deckId === "golden_dawn" && (CORE_MAJORS.has(sid) || CORE_MINOR.test(sid))) {
    return `tarot-art/sola-busca/${sid}.webp`;
  }
  if (deckId === "bota" && (CORE_MAJORS.has(sid) || CORE_MINOR.test(sid))) {
    return `tarot-art/bota/${sid}.webp`;
  }
  if (deckId === "visconti" && (CORE_MAJORS.has(sid) || CORE_MINOR.test(sid)) && !VISCONTI_MISSING.has(sid)) {
    return `tarot-art/visconti/${sid}.webp`;
  }
  if (deckId === "minchiate" && (MINCHIATE_MAJORS.has(sid) || CORE_MINOR.test(sid) || MINCHIATE_EXTRA.test(sid))) {
    return `tarot-art/minchiate/${sid}.webp`;
  }
  if (["wirth", "egyptian"].includes(deckId) && major && typeof card.sid === "string" && card.sid) {
    return `tarot-art/${deckId}/${card.sid}.webp`;
  }
  return null;
}

export function sourceDeckArtTier(id: string): TarotArtTier {
  if (HISTORICAL_DECKS.has(id)) return "historical";
  if (PUBLIC_DOMAIN_SKIN_DECKS.has(id)) return "public_domain_skin";
  return "vector_art";
}

export function sourceDeckArtTierMeta(id: string): {
  tier: TarotArtTier;
  badge: string;
  shortLabel: string;
} {
  const tier = sourceDeckArtTier(id);
  if (tier === "historical") {
    return { tier, badge: "历史馆藏真画", shortLabel: "馆藏公版真画" };
  }
  if (tier === "public_domain_skin") {
    return { tier, badge: "公版典籍皮肤", shortLabel: "公版典籍皮肤" };
  }
  return { tier, badge: "流派精绘艺术", shortLabel: "流派精绘矢量" };
}

export function sourceDeckHasRealArt(id: string): boolean {
  return HISTORICAL_DECKS.has(id) || PUBLIC_DOMAIN_SKIN_DECKS.has(id);
}

function sourceDeckMajorsOnly(id: string): boolean {
  return ["wirth", "egyptian"].includes(id);
}

export function sourceDeckArtNote(id: string): string | null {
  if (id === "rws") return "完整收录 78 张 1910 年初版公版韦特-史密斯牌画（Pamela Colman Smith）。";
  if (id === "tdm") return "马赛牌面为 Jean Noblet 木刻复原；缺失的权杖六至十取自 Jacques Viéville。";
  if (id === "etteilla") return "完整收录 78 张法国国家图书馆（BnF）藏 18 世纪手工着色《大埃蒂拉》公版铜版画；前 8 张按创世周与男女双指示牌对应。";
  if (id === "golden_dawn") return "现代金色黎明商业牌受版权保护，此处配备 1491 年文艺复兴公版《Sola-Busca 塔罗》全套 78 张历史图画（金色黎明与史密斯小牌叙事的公认历史先驱）。";
  if (id === "bota") return "B.O.T.A. 现行商业牌受版权保护，此处基于 1910 年公版韦特线稿特制 78 张黑白木刻研习版，致敬 Paul Foster Case 经典的单色涂色研习牌面。";
  if (id === "thoth") return "透特商业原画尚在版权期内（预计 2039 年入公版），已按透特 Art-Deco 几何构图、四色阶色带、卡巴拉质点点数阵列与占星希伯来符文精绘全套 78 张流派矢量卡面。";
  if (id === "visconti") return "历史馆藏真画收录 73 张；历史上原佚的恶魔、高塔、星币骑士、宝剑三与圣杯国王以文艺复兴金箔纹章矢量补面呈现。";
  if (id === "minchiate") return "历史馆藏真画收录 91 张；其余 6 张因历史牌序差异，以佛罗伦萨金箔纹章矢量补面呈现。";
  if (id === "lenormand") return "完整收录 36 张 Dondorf 雷诺曼历史牌面；月亮牌取自大英博物馆馆藏扫描。";
  if (id === "sibilla") return "完整收录 52 张法国国家图书馆（BnF）藏 1827 年 Hippolyte Mansion 手工着色《沙龙西比拉》（La Sibylle des Salons）公版石版画。";
  if (id === "kipper") return "1890 年代原版基帕完整公版高扫稀缺，已为全部 36 张经典人物与情境牌逐张精绘维多利亚复古镀金圆章插画。";
  if (id === "cartomancy") return "完整收录 52 张标准公版扑克牌面。";
  if (sourceDeckMajorsOnly(id)) return "真实牌面仅收录 22 张大牌；花色小牌以典籍矢量卡面呈现。";
  return null;
}
