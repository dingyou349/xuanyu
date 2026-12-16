// StarQue 3.13 agePointOptions.js: shared page and snapshot settings.
import { readDirectionSettings, writeDirectionSettings } from './directionSettingsStore';
export const AP_METHODS=[{value:'koch',label:'Koch 宫（每宫 6 年，宫内匀速）'},{value:'equal5',label:'等速（自上升每年 5°）'}] as const;
export const AP_EVENTS=[{value:'full',label:'全部点 × 五种相位'},{value:'conj',label:'只报合七星'}] as const;
export const AP_YEARS=[{value:'tropical',label:'回归年（365.2422 日）'},{value:'sidereal',label:'恒星年（365.2564 日）'}] as const;
export const AP_SPANS=[72,100,120,144] as const;
export type AgePointOptions={apMethod:'koch'|'equal5';apEvents:'full'|'conj';apYear:'tropical'|'sidereal';apMaxAge:72|100|120|144};
const defaults:AgePointOptions={apMethod:'koch',apEvents:'full',apYear:'tropical',apMaxAge:72};
export function normalizeApSettings(opts?:Partial<Record<keyof AgePointOptions,unknown>>):AgePointOptions{
 const o=opts||{},span=Number(o.apMaxAge);
 return {
  apMethod:AP_METHODS.some(x=>x.value===o.apMethod)?o.apMethod as AgePointOptions['apMethod']:defaults.apMethod,
  apEvents:AP_EVENTS.some(x=>x.value===o.apEvents)?o.apEvents as AgePointOptions['apEvents']:defaults.apEvents,
  apYear:AP_YEARS.some(x=>x.value===o.apYear)?o.apYear as AgePointOptions['apYear']:defaults.apYear,
  apMaxAge:AP_SPANS.includes(span as AgePointOptions['apMaxAge'])?span as AgePointOptions['apMaxAge']:defaults.apMaxAge,
 };
}
export function loadAgePointSettings():AgePointOptions{
 return normalizeApSettings(readDirectionSettings());
}
export function saveAgePointSettings(opts:AgePointOptions):void{
 writeDirectionSettings(normalizeApSettings(opts));
}
export function apSettingsLine(opts?:Partial<Record<keyof AgePointOptions,unknown>>):string{
 const n=normalizeApSettings(opts);
 const label=(list:readonly {value:string;label:string}[],value:string)=>list.find(x=>x.value===value)?.label||value;
 return `推进方式=${label(AP_METHODS,n.apMethod)}、事件=${label(AP_EVENTS,n.apEvents)}、年长=${label(AP_YEARS,n.apYear)}、年限=${n.apMaxAge} 岁`;
}
export function apAspectText(aspect:unknown,side:unknown):string{
 const a=({0:'合',60:'六合',90:'四分',120:'三分',180:'冲'} as Record<number,string>)[Number(aspect)]||`${aspect}°`;
 return side==='D'?`${a}·右`:side==='S'?`${a}·左`:a;
}
export interface AgePointAspectItem {
  aspectTo: string;
  aspectAge?: number | string;
  age?: number | string;
  aspect?: number;
  aspectType?: number;
  side?: string;
  date?: string;
}

export interface AgePointCrossingItem {
  age?: number | string;
  aspectAge?: number | string;
  aspectTo: string;
  aspect?: number;
  aspectType?: number;
  side?: string;
  date?: string;
  [key: string]: unknown;
}

export interface AgePointRowLike {
  age?: number | string;
  aspects?: AgePointAspectItem[];
  aspectTo?: string | null;
  aspectAge?: number | string;
  [key: string]: unknown;
}

export function rowAspects(p: AgePointRowLike | null | undefined): AgePointAspectItem[] {
  if (!p) return [];
  if (Array.isArray(p.aspects) && p.aspects.length) return p.aspects;
  return p.aspectTo ? [{ aspectTo: p.aspectTo, aspectAge: p.aspectAge, aspectType: 0, side: '' }] : [];
}

export function keyCrossings(
  ap: { crossings?: AgePointCrossingItem[] } | null | undefined,
  points: AgePointRowLike[] | null | undefined,
): AgePointCrossingItem[] {
  if (ap && Array.isArray(ap.crossings) && ap.crossings.length) return ap.crossings;
  const out: AgePointCrossingItem[] = [];
  (points || []).forEach((p) =>
    rowAspects(p).forEach((a) =>
      out.push({
        age: Number.isFinite(Number(a.aspectAge)) ? Number(a.aspectAge) : (p.age ?? ''),
        aspectTo: a.aspectTo,
        aspect: a.aspectType || 0,
        side: a.side || '',
      }),
    ),
  );
  return out;
}

export function fmtAge(v: unknown): string {
  const n = Number(v);
  return Number.isFinite(n) ? (Number.isInteger(n) ? `${n}` : n.toFixed(2).replace(/\.?0+$/, '')) : `${v}`;
}
