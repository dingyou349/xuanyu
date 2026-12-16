import { canonicalSourceValue } from '../ai/sourceIdentity';
import { DIRECTED_FIGURES_SETTINGS_EVENT, DIRECTED_FIGURES_SETTINGS_KEY, readDirectionSettings } from './directionSettingsStore';
import {readTimeLordSettings,requestFields} from './timeLordOptions';

export { DIRECTED_FIGURES_SETTINGS_EVENT, DIRECTED_FIGURES_SETTINGS_KEY };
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
 const values=readDirectionSettings();
 const selected=keys.filter(isDirectedFigureKey).sort();
 return canonicalSourceValue(selected.map(key=>key==='timelords'
  ?[key,requestFields(timeLordSettings||readTimeLordSettings())]
  :[key,...keysByTechnique[key].map(field=>values[field])]));
}
