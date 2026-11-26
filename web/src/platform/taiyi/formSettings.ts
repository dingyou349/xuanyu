import { definePageSettings } from "../acg/pageSettingsStore.js";

// The generic entry form only needs these two small fields. Keeping this
// separate avoids loading the Taiyi calculation engine for every form.
export const TAIYI_FORM_FIELDS = {
  style: { def: 3, oneOf: [0, 1, 2, 3, 4, 5] },
  tn: { def: 0, oneOf: [0, 1, 2, 3] },
};
export const TAIYI_FORM_SETTINGS = definePageSettings("horosa.taiyi.settings.v1", TAIYI_FORM_FIELDS);
