import { definePageSettings } from "../acg/pageSettingsStore.js";
import { DEFAULT_TAIYI_SCHOOL, TAIYI_SCHOOL_OPTIONS } from "./taiyiSchool.js";
import { TAIYI_FORM_FIELDS } from "./formSettings";

// Only choices the user makes on the Taiyi page persist. A restored case
// supplies its own settings; changing one school axis saves that axis alone.
export const TAIYI_PAGE_SETTINGS = definePageSettings("horosa.taiyi.settings.v1", {
  ...TAIYI_FORM_FIELDS,
  yearBound: { def: "pillar", oneOf: ["pillar", "lunar"] },
  dayConst: { def: "sync", oneOf: ["sync", "literal"] },
  timeBasis: { def: "direct", oneOf: ["direct", "trueSolar"] },
  gameTheory: { def: 0, oneOf: [0, 1] },
  showBoardMark: { def: false },
  school: { type: "map", keys: Object.keys(DEFAULT_TAIYI_SCHOOL).reduce((keys: Record<string, unknown>, key) => {
    keys[key] = { def: DEFAULT_TAIYI_SCHOOL[key], oneOf: TAIYI_SCHOOL_OPTIONS[key].map((choice: { value: string }) => choice.value) };
    return keys;
  }, {}) },
});
