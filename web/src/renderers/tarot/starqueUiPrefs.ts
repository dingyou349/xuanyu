/** Whitelisted per-device UI preferences. No question, birth details, or last seed is stored. */
import { readJsonStorage, writeJsonStorage } from "../shared/rendererStorage";
import { asRecord } from "./tarotRecordHelpers";
import { STARQUE_DECKS, STARQUE_SPREADS, sourceDeck,
  originalDefaults, type StarqueSettings } from "./starqueNativeContract";
export const STARQUE_PREFS_KEY = "xuanyu.tarot.original.ui.v1";
const REFERENCE_PREFS_KEY = "horosa.tarot.settings.v1";
export const DEFAULT_TAROT_SEED_MODE = "random";
const FIELDS = [
  "reversals","reversalGen","showBottomCard","showCutCard","majorsOverlay",
  "timingMethod","timingUnit","meaningSystem","reversalMode","dignities","variant",
  "showCorrespondences","includeBlank","courtElementSystem","courtZodiacSystem",
  "edVersion","astroModern","suitElementSwap","crossingUpright",
  "ookTable","dummettOrder","verdictMode","quintMode",
] as const satisfies readonly (keyof StarqueSettings)[];
export interface StarqueUiPrefs {
  version: 1;
  deckId: string;
  spreadId: string;
  seedMode: "birth" | "random";
  artStyle: "symbol" | "image";
  geometry: boolean;
  savedSettings: Partial<StarqueSettings>;
}
export function persistStarqueUiPrefs(data:Omit<StarqueUiPrefs,"version"|"savedSettings"> & {
  settings:StarqueSettings;
}):void {
  const savedSettings:Record<string,unknown>={};
  for(const key of FIELDS) savedSettings[key]=data.settings[key];
  writeJsonStorage(STARQUE_PREFS_KEY, {
    version:1,deckId:data.deckId,spreadId:data.spreadId,seedMode:data.seedMode,
    artStyle:data.artStyle,geometry:data.geometry,savedSettings,
  });
}
function referencePreferences(): StarqueUiPrefs | null {
  const raw = readJsonStorage<Record<string, unknown> | null>(REFERENCE_PREFS_KEY, null);
  if (!raw || Array.isArray(raw)) return null;
  const values = asRecord(raw.v === 1 ? raw.values : raw);
  if (!values) return null;
  const deck = STARQUE_DECKS.find(item => item.id === values.deckId) ?? sourceDeck("rws");
  const spread = typeof values.spreadType === "string" ? values.spreadType : "";
  return {
    version: 1,
    deckId: deck.id,
    spreadId: deck.caps.spreads.includes(spread) ? spread : deck.caps.spreads[0] ?? "three",
    seedMode: values.seedMode === "birth" ? "birth" : DEFAULT_TAROT_SEED_MODE,
    artStyle: values.artStyle === "symbol" ? "symbol" : "image",
    geometry: false,
    savedSettings: {
      ...(values as Partial<StarqueSettings>),
      ...(typeof values.useReversals === "boolean" ? { reversals: values.useReversals } : {}),
      ...(typeof values.useDignities === "boolean" ? { dignities: values.useDignities } : {}),
    },
  };
}
export function loadStarqueUiPrefs():StarqueUiPrefs|null {
  if(typeof localStorage==="undefined") return null;
  try {
    const raw=localStorage.getItem(STARQUE_PREFS_KEY);
    const obj=raw ? JSON.parse(raw) as StarqueUiPrefs : referencePreferences();
    if (!obj) return null;
    if(obj.version!==1 || !STARQUE_DECKS.some(d=>d.id===obj.deckId)) return null;
    const deck=sourceDeck(obj.deckId);
    if(!deck.caps.spreads.includes(obj.spreadId) ||
      !STARQUE_SPREADS[obj.spreadId]) return null;
    const defaults=originalDefaults(deck);
    const settings: Partial<StarqueSettings> = {};
    const settingsMap = settings as Record<string, unknown>;
    for(const key of FIELDS) {
      const value=obj.savedSettings?.[key];
      if(typeof value===typeof defaults[key]) settingsMap[key]=value;
    }
    return {
      version:1,deckId:obj.deckId,spreadId:obj.spreadId,
      seedMode:["birth","random"].includes(obj.seedMode)?obj.seedMode:DEFAULT_TAROT_SEED_MODE,
      artStyle:["symbol","image"].includes(obj.artStyle)?obj.artStyle:"symbol",
      geometry:typeof obj.geometry==="boolean"?obj.geometry:true,
      savedSettings:settings,
    };
  } catch {return null;}
}