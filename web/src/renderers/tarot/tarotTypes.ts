import type { TarotCardDefinition } from "../tarotData";

export interface SpreadPosition {
  card: TarotCardDefinition;
  isReversed: boolean;
  positionLabel: string;
}

export interface TarotStats {
  wands: number;
  cups: number;
  swords: number;
  pentacles: number;
  major: number;
  court: number;
  fire: number;
  water: number;
  air: number;
  earth: number;
  upright: number;
  reversed: number;
  yang: number;
  yin: number;
  majorPercent: number;
  dominantElement: string;
  lackingText: string;
}
