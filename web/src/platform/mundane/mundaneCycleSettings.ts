import {createSharedPageSettingsStore} from '../sharedPageSettingsStore';
import {MUNDANE_CYCLE_DEFAULTS,MUNDANE_CYCLE_OPTIONS,MUNDANE_CYCLE_TABLES,mundaneCycleFieldLabel} from './mundaneCycleText';

export type MundaneCyclePreferences={
  cycleTable:string;conjKind:string;meanTable:string;flood:string;cycleYear:string;firdariaLevel:string;firdariaYears:number;
  profRate:string;profBase:string;dawrStart:string;eraKind:string;ingressPoint:number;cycleVariant:string;mpdKey:string;weatherMonths:number;
};
export const MUNDANE_CYCLE_SCHEMA=Object.fromEntries(Object.entries(MUNDANE_CYCLE_DEFAULTS).map(([key,def])=>[key,{
  label:`世俗周期表·${key==='cycleTable'?'当前表':mundaneCycleFieldLabel(key)}`,def,
  oneOf:(key==='cycleTable'?MUNDANE_CYCLE_TABLES:MUNDANE_CYCLE_OPTIONS[key as keyof typeof MUNDANE_CYCLE_OPTIONS]).map((item:{value:unknown})=>item.value),
}])) as Record<keyof MundaneCyclePreferences,{label:string;def:unknown;oneOf:unknown[]}>;
export const mundaneCycleSettingsStore=createSharedPageSettingsStore<MundaneCyclePreferences>('horosa.mundane.cycles.v1',MUNDANE_CYCLE_SCHEMA);
/** Saved cases restore a complete, validated set without reading or changing page preferences. */
export function normalizeMundaneCycleSettings(patch:Record<string,unknown>={}):MundaneCyclePreferences{
  return Object.fromEntries(Object.entries(MUNDANE_CYCLE_SCHEMA).map(([key,spec])=>[key,spec.oneOf.includes(patch[key])?patch[key]:spec.def])) as MundaneCyclePreferences;
}
export function resolveMundaneCycleSettings(patch:Record<string,unknown>={}):MundaneCyclePreferences{
  const saved=mundaneCycleSettingsStore.read();
  for(const key of Object.keys(MUNDANE_CYCLE_SCHEMA) as (keyof MundaneCyclePreferences)[]){
    const value=patch[key];if(MUNDANE_CYCLE_SCHEMA[key].oneOf.includes(value))Object.assign(saved,{[key]:value});
  }
  return saved;
}
export type MundaneCycleYears={startYear?:number;endYear?:number};
const years=new Map<string,MundaneCycleYears>(),listeners=new Set<()=>void>();
export const readMundaneCycleYears=(source:string):MundaneCycleYears=>({...years.get(source)});
export const subscribeMundaneCycleYears=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
export function setMundaneCycleYears(source:string,value:MundaneCycleYears){
  const valid:MundaneCycleYears={};
  for(const key of ['startYear','endYear'] as const){const n=value[key];if(Number.isInteger(n)&&n!==0&&Math.abs(n!)<=1000000)valid[key]=n;}
  years.delete(source);years.set(source,valid);while(years.size>16)years.delete(years.keys().next().value!);
  listeners.forEach(listener=>listener());
}
