/**
 * Complete 78 Tarot Cards Database (RWS / Marseille / Thoth Parity)
 * Major Arcana (22) + Minor Arcana (56: Wands, Cups, Swords, Pentacles)
 * Aligned with A.E. Waite (1911), classic Marseille traditions, and Crowley Thoth.
 */

export interface TarotCardDefinition {
  id: string;
  numeral: string;
  nameZh: string;
  nameEn: string;
  suit?: "wands" | "cups" | "swords" | "pentacles";
  arcana: "major" | "minor";
  isCourt?: boolean;
  element: "fire" | "water" | "air" | "earth";
  polarity: "yang" | "yin";
  symbol: string;
  uprightKeywords: string[];
  reversedKeywords: string[];
  uprightReading: string;
  reversedReading: string;
  astrologyCorrespond: string;
}

