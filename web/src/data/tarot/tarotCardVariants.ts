import type { TarotCardDefinition } from "./tarotTypes";
import { randomInt } from "../../platform/castRandom";
import { TAROT_MAJOR_ARCANA } from "./tarotMajorArcana";
import { TAROT_MINOR_ARCANA } from "./tarotMinorArcana";

const ALL_78_CARDS: TarotCardDefinition[] = [...TAROT_MAJOR_ARCANA, ...TAROT_MINOR_ARCANA];


export function getCardSchoolVariant(
  card: TarotCardDefinition,
  school: string = "RWS"
): { nameZh: string; nameEn: string; numeral: string } {
  if (school === "Marseille") {
    // Marseille swaps VIII (Justice) and XI (Force/Strength)
    if (card.id === "justice") return { nameZh: "正义 (La Justice)", nameEn: "VIII · La Justice", numeral: "VIII" };
    if (card.id === "strength") return { nameZh: "力量 (La Force)", nameEn: "XI · La Force", numeral: "XI" };
    if (card.id === "fool") return { nameZh: "愚者 (Le Mat)", nameEn: "Le Mat", numeral: "0" };
    if (card.id === "magician") return { nameZh: "魔术师 (Le Bateleur)", nameEn: "I · Le Bateleur", numeral: "I" };
    if (card.id === "high_priestess") return { nameZh: "女教皇 (La Papesse)", nameEn: "II · La Papesse", numeral: "II" };
    if (card.id === "hierophant") return { nameZh: "教皇 (Le Pape)", nameEn: "V · Le Pape", numeral: "V" };
    if (card.id === "hanged_man") return { nameZh: "倒吊人 (Le Pendu)", nameEn: "XII · Le Pendu", numeral: "XII" };
    if (card.id === "death") return { nameZh: "无名牌 (L'Arcane sans nom)", nameEn: "XIII · La Mort", numeral: "XIII" };
    if (card.id === "tower") return { nameZh: "上帝之屋 (La Maison Dieu)", nameEn: "XVI · La Maison Dieu", numeral: "XVI" };
    if (card.id === "wheel_of_fortune") return { nameZh: "命运之轮 (La Roue de Fortune)", nameEn: "X · La Roue", numeral: "X" };
    if (card.suit === "pentacles") {
      const rankZh = card.nameZh.replace("星币", "");
      return { nameZh: `钱币${rankZh}`, nameEn: card.nameEn.replace("Pentacles", "Deniers"), numeral: card.numeral };
    }
  }

  if (school === "Thoth") {
    // Thoth specific Major Arcana title mappings
    if (card.id === "magician") return { nameZh: "贤者 (The Magus)", nameEn: "I · The Magus", numeral: "I" };
    if (card.id === "high_priestess") return { nameZh: "女祭司 (The Priestess)", nameEn: "II · The Priestess", numeral: "II" };
    if (card.id === "justice") return { nameZh: "调节 (Adjustment)", nameEn: "VIII · Adjustment", numeral: "VIII" };
    if (card.id === "strength") return { nameZh: "欲望 (Lust)", nameEn: "XI · Lust", numeral: "XI" };
    if (card.id === "wheel_of_fortune") return { nameZh: "命运 (Fortune)", nameEn: "X · Fortune", numeral: "X" };
    if (card.id === "temperance") return { nameZh: "艺术 (Art)", nameEn: "XIV · Art", numeral: "XIV" };
    if (card.id === "judgement") return { nameZh: "新纪元 (The Aeon)", nameEn: "XX · The Aeon", numeral: "XX" };
    if (card.id === "world") return { nameZh: "宇宙 (The Universe)", nameEn: "XXI · The Universe", numeral: "XXI" };
    // Thoth court cards: Princess (Page), Prince (Knight), Queen (Queen), Knight (King)
    if (card.isCourt) {
      if (card.numeral === "P") {
        return { nameZh: card.nameZh.replace("侍从", "公主"), nameEn: card.nameEn.replace("Page", "Princess"), numeral: "Pr" };
      }
      if (card.numeral === "Kn") {
        return { nameZh: card.nameZh.replace("骑士", "王子"), nameEn: card.nameEn.replace("Knight", "Prince"), numeral: "Pn" };
      }
      if (card.numeral === "K") {
        return { nameZh: card.nameZh.replace("国王", "骑士"), nameEn: card.nameEn.replace("King", "Knight"), numeral: "Kn" };
      }
    }
    if (card.suit === "pentacles") {
      const rankZh = card.nameZh.replace("星币", "");
      return { nameZh: `圆盘${rankZh}`, nameEn: card.nameEn.replace("Pentacles", "Disks"), numeral: card.numeral };
    }
  }

  return { nameZh: card.nameZh, nameEn: card.nameEn, numeral: card.numeral };
}

/**
 * Deterministic mulberry32 for explicit numeric seeds.
 */
function mulberry32(a: number): () => number {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function drawRandomCards(
  count: number,
  allowReversed = true,
  seed?: number
): { card: TarotCardDefinition; isReversed: boolean }[] {
  const rng = typeof seed === "number" ? mulberry32(seed) : null;
  const deck = [...ALL_78_CARDS];

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = rng ? Math.floor(rng() * (i + 1)) : randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  return deck.slice(0, count).map((card) => ({
    card,
    isReversed: allowReversed && (rng ? rng() < 0.35 : randomInt(100) < 35),
  }));
}

/**
 * Authentic Tarot Card Artwork Lookup
 * Maps cards to public-domain local raster artwork (RWS 78 cards, Marseille TdM 22 majors, Wirth 22 majors, Egyptian 22 majors).
 */
const MAJOR_ID_ORDER: string[] = [
  "fool", "magician", "high_priestess", "empress", "emperor",
  "hierophant", "lovers", "chariot", "strength", "hermit",
  "wheel_of_fortune", "justice", "hanged_man", "death", "temperance",
  "devil", "tower", "star", "moon", "sun", "judgement", "world"
];

const SUIT_CODES: Record<string, string> = {
  wands: "wa",
  cups: "cu",
  swords: "sw",
  pentacles: "pe",
};

const RANK_CODES: Record<string, string> = {
  ace: "ac",
  two: "02",
  three: "03",
  four: "04",
  five: "05",
  six: "06",
  seven: "07",
  eight: "08",
  nine: "09",
  ten: "10",
  page: "pa",
  knight: "kn",
  queen: "qu",
  king: "ki",
};

const SID_MAP: Record<string, string> = {
  fool: "the_fool",
  magician: "the_magician",
  high_priestess: "high_priestess",
  empress: "the_empress",
  emperor: "the_emperor",
  hierophant: "the_hierophant",
  lovers: "the_lovers",
  chariot: "the_chariot",
  strength: "strength",
  hermit: "the_hermit",
  wheel_of_fortune: "wheel_of_fortune",
  justice: "justice",
  hanged_man: "hanged_man",
  death: "death",
  temperance: "temperance",
  devil: "the_devil",
  tower: "the_tower",
  star: "the_star",
  moon: "the_moon",
  sun: "the_sun",
  judgement: "judgement",
  world: "the_world",
};

export function getCardArtUrl(card: TarotCardDefinition, school = "RWS"): string | null {
  if (!card) return null;

  const schoolLower = (school || "").toLowerCase();

  // Marseille (TdM - Nicolas Conver 1760, 22 Majors)
  if (schoolLower === "marseille" && card.arcana === "major") {
    const sid = SID_MAP[card.id];
    if (sid) return `tarot-art/tdm/${sid}.jpg`;
  }

  // Wirth (Oswald Wirth 1889, 22 Majors)
  if (schoolLower === "wirth" && card.arcana === "major") {
    const sid = SID_MAP[card.id];
    if (sid) return `tarot-art/wirth/${sid}.jpg`;
  }

  // Egyptian (Falconnier 1896, 22 Majors)
  if (schoolLower === "egyptian" && card.arcana === "major") {
    const sid = SID_MAP[card.id];
    if (sid) return `tarot-art/egyptian/${sid}.jpg`;
  }

  // RWS (Pamela Colman Smith 1909 - 78 Full Cards)
  if (card.arcana === "major") {
    const idx = MAJOR_ID_ORDER.indexOf(card.id);
    if (idx !== -1) {
      return `tarot-art/rws/ar${String(idx).padStart(2, "0")}.jpg`;
    }
  } else if (card.suit) {
    const sCode = SUIT_CODES[card.suit];
    if (sCode) {
      for (const [rank, rCode] of Object.entries(RANK_CODES)) {
        if (card.id.startsWith(rank)) {
          return `tarot-art/rws/${sCode}${rCode}.jpg`;
        }
      }
    }
  }

  return null;
}


