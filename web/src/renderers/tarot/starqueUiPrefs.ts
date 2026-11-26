/** Whitelisted per-device UI preferences. No question, birth details, or last seed is stored. */
import { STARQUE_DECKS, STARQUE_SPREADS, sourceDeck,
  originalDefaults, type StarqueSettings } from "./starqueNativeContract";
export const STARQUE_PREFS_KEY = "horosa.tarot.original.ui.v1";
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
  if(typeof localStorage==="undefined") return;
  const savedSettings:Record<string,unknown>={};
  for(const key of FIELDS) savedSettings[key]=data.settings[key];
  localStorage.setItem(STARQUE_PREFS_KEY,JSON.stringify({
    version:1,deckId:data.deckId,spreadId:data.spreadId,seedMode:data.seedMode,
    artStyle:data.artStyle,geometry:data.geometry,savedSettings,
  }));
}
function referencePreferences(): StarqueUiPrefs | null {
  const raw = JSON.parse(localStorage.getItem(REFERENCE_PREFS_KEY) ?? "null");
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const values = raw.v === 1 ? raw.values : raw;
  if (!values || typeof values !== "object" || Array.isArray(values)) return null;
  const deck = STARQUE_DECKS.find(item => item.id === values.deckId) ?? sourceDeck("rws");
  const spread = values.spreadType;
  return {
    version: 1,
    deckId: deck.id,
    spreadId: deck.caps.spreads.includes(spread) ? spread : deck.caps.spreads[0] ?? "three",
    seedMode: values.seedMode === "birth" ? "birth" : DEFAULT_TAROT_SEED_MODE,
    artStyle: values.artStyle === "symbol" ? "symbol" : "image",
    geometry: false,
    savedSettings: { ...values, reversals: values.useReversals, dignities: values.useDignities },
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
    const settings:Partial<StarqueSettings>={};
    for(const key of FIELDS) {
      const value=obj.savedSettings?.[key];
      if(typeof value===typeof defaults[key]) (settings as any)[key]=value;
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