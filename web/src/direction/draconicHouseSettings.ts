import { definePageSettings } from "../platform/acg/pageSettingsStore.js";

export type DraconicHouseMode = "whole" | "shift";
export const DRACONIC_HOUSE_LABELS: Record<DraconicHouseMode, string> = {
  whole: "整宫（随龙盘上升）",
  shift: "本命宫头平移（保留分宫制）",
};
export const DRACONIC_HOUSE_SETTINGS_KEY = "horosa.draconic.settings.v1";
export const DRACONIC_HOUSE_SETTINGS_EVENT = "horosa:draconic-house-settings";
const settings = definePageSettings(DRACONIC_HOUSE_SETTINGS_KEY, {
  houseMode: { label: "宫位口径", def: "whole", oneOf: ["whole", "shift"] },
});
export const readDraconicHouseMode = (): DraconicHouseMode => settings.load().houseMode;
export const saveDraconicHouseMode = (houseMode: DraconicHouseMode) => {
  const previous = readDraconicHouseMode();
  const written = settings.save({ houseMode });
  if (written.length && readDraconicHouseMode() !== previous && typeof window !== 'undefined')
    window.dispatchEvent(new Event(DRACONIC_HOUSE_SETTINGS_EVENT));
  return written;
};
