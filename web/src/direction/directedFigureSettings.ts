import { canonicalSourceValue } from '../ai/sourceIdentity';
import {readTimeLordSettings,requestFields} from './timeLordOptions';

export const DIRECTED_FIGURES_SETTINGS_KEY = 'horosa.direction.settings.v1';
export const DIRECTED_FIGURES_SETTINGS_EVENT = 'horosa:direction-settings-changed';
export const DIRECTED_FIGURES_KEYS = ['neroman','bezzafigure','jayprofection','michon','timelords'] as const;
export type DirectedFigureKey = typeof DIRECTED_FIGURES_KEYS[number];
export function isDirectedFigureKey(key:string):key is DirectedFigureKey {
 return (DIRECTED_FIGURES_KEYS as readonly string[]).includes(key);
}
const keysByTechnique:Record<DirectedFigureKey,readonly string[]> = {
 neroman:['nerK','nerT0','nerKeepDec','nerOrb'], bezzafigure:['bezzaOrb'],
 jayprofection:['jayFrom'], michon:['michonOrb','michonSwap','michonEqual'], timelords:[],
};

/** Only the selected techniques' saved settings affect automatic AI calculations. */
export function directedFigureSettingsFingerprint(keys:readonly string[],timeLordSettings?:Record<string,string>):string {
 let values:Record<string,unknown>={};
 try { values=JSON.parse(localStorage.getItem(DIRECTED_FIGURES_SETTINGS_KEY)||'{}')?.values||{}; } catch {/* Storage can be unavailable. */}
 const selected=keys.filter(isDirectedFigureKey).sort();
 return canonicalSourceValue(selected.map(key=>key==='timelords'
  ?[key,requestFields(timeLordSettings||readTimeLordSettings())]
  :[key,...keysByTechnique[key].map(field=>values[field])]));
}
