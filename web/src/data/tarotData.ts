/**
 * Complete 78 Tarot Cards Database (RWS / Marseille / Thoth Parity)
 * Major Arcana (22) + Minor Arcana (56: Wands, Cups, Swords, Pentacles)
 * Modularized into ./tarot/
 */

import { TAROT_MAJOR_ARCANA } from "./tarot/tarotMajorArcana";
import { TAROT_MINOR_ARCANA } from "./tarot/tarotMinorArcana";

export * from "./tarot/tarotTypes";
export * from "./tarot/tarotMajorArcana";
export * from "./tarot/tarotMinorArcana";
export * from "./tarot/tarotCardVariants";

