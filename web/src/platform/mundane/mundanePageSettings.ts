import { definePageSettings } from "../acg/pageSettingsStore.js";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astro/astroOriginalSettingsOptions";
import { ANGULARITY_ORBS, MUNDANE_RULESETS, SOLUNAR_WEIGHTS } from "./index";

/** Only user-selected calculation preferences persist; chart inputs stay with the event. */
export const MUNDANE_PAGE_SETTINGS = definePageSettings("horosa.mundane.settings.v1", {
  mundaneRuleset: { def: "modern", oneOf: (MUNDANE_RULESETS as Array<{ key: string }>).map((item) => item.key) },
  mundaneOrbScheme: { def: "auto", oneOf: ["auto", "moiety", "by_aspect"] },
  mundaneIngressRule: { def: "auto", oneOf: ["auto", "quarterly", "aries_annual", "capricorn_year"] },
  solunarWeights: { def: "scheme_a", oneOf: Object.keys(SOLUNAR_WEIGHTS) },
  solunarOrb: { def: 3, oneOf: (ANGULARITY_ORBS as Array<{ orb: number }>).map((item) => item.orb) },
  vedicDashaYearLen: { def: 365.2425, oneOf: [365.2425, 360] },
  zodiacal: { def: 0, oneOf: [0, 1] },
  siderealAyanamsa: { def: "", oneOf: ["", ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map(item => item.value)] },
  hsys: { def: 0, oneOf: ASTRO_FULL_HOUSE_SYSTEMS.map(item => item.value) },
});
