/** Windows primaryDirectionSync / saved chart.params settings, not UI defaults. */
import {
  PD_SCHOOL_PRESETS, pdPresetOf,
  SUPPORTED_PD_PROJECTIONS, SUPPORTED_PD_FRAMES, SUPPORTED_PD_TIME_KEYS,
  PD_SIGNIFICATOR_OPTIONS, PD_PROMISSOR_TYPE_OPTIONS,
} from './directionConstants';
import {readPdSession} from './pdSettingsSession';
import {buildVerifiedAstroRadix} from '../renderers/astro/astroOriginalRadixParams';
import {SUPPORTED_PD_METHODS,pdPairOfMethod} from '../ai/original/astro/primaryDirectionSync';
import {normalizePdAspectSide,type PdAspectSide} from './pdAspectSide';
import {readPdPointOptions,type PdPointOptions} from './pdPointOptions';
import {readPdTradConverse} from './pdTradConverse';
import {normalizePdAspectLatitude,type PdAspectLatitude} from './pdAspectLatitude';
import {normalizePdYears} from './pdYears';
import {asOptionalRecord, asRecord, type DirectionChartLike, type DirectionParamsLike, type UnknownRecord} from './directionTypes';

export type PdOriginalSettings = {
  pdMethod:string;
  pdProjection:string; pdGeometry:'improved'|'classic'; pdFrame:string; pdFramework:string; pdTimeKey:string; pdTimeKeyCustom:number|null;
  pdtype:number; pdDirect:boolean; pdConverse:boolean; pdYears:number; pdAspectSide:PdAspectSide;
  pdPointOptions:PdPointOptions;
  pdPromAspectLat:PdAspectLatitude;
  pdTradConverse:boolean;
  pdYearDays:0|1;
  pdSolarArcRegressive:boolean;
  pdAntiscia:boolean; pdTerms:boolean; pdParallel:boolean; pdRaptParallel:boolean;
  pdSignificators:string[]; pdPromissorTypes:string[]; termsVariant:number;
  pdPreset:string;
};
export function readOriginalPdSettings(chart:DirectionChartLike, chartParams:DirectionParamsLike, includeSession=true):PdOriginalSettings {
  const chartRec = asRecord(chart);
  const resParams = asRecord(asRecord(chartRec.result).params);
  const ownParams = asRecord(chartRec.params);
  const cpRec = asRecord(chartParams);
  const p={...asRecord(cpRec.options),...cpRec,
    ...asRecord(resParams.options),...resParams,
    ...asRecord(ownParams.options),...ownParams,
    ...(includeSession?readPdSession(buildVerifiedAstroRadix(chart,asOptionalRecord(chartParams)).params):{})};
  return normalizeOriginalPdSettings(p);
}
export function normalizeOriginalPdSettings(p:UnknownRecord):PdOriginalSettings {
  const choice=(key:string,values:readonly string[],fallback:string)=>{
    const x=p[key];return typeof x==='string'&&values.includes(x)?x:fallback;
  };
  const enabled=(key:string,fallback=false)=>{
    const x=p[key];return x===undefined||x===null?fallback:
      x===true||x===1||x==='1'||x==='true';
  };
  const numeric=(key:string,def:number)=>{
    const x=Number(p[key]);return p[key]===null||p[key]===undefined||
      p[key]===''||!Number.isFinite(x)?def:x;
  };
  const list=(key:string,choices:{value:string}[])=>
    Array.isArray(p[key])?p[key].filter((x:unknown):x is string=>
      typeof x==='string'&&choices.some(c=>c.value===x)):[];
  const pdMethod=choice('pdMethod',SUPPORTED_PD_METHODS,'core_alchabitius');
  const [methodProjection,methodFrame]=pdPairOfMethod(pdMethod);
  const pdProjection=choice('pdProjection',SUPPORTED_PD_PROJECTIONS,methodProjection);
  const pdFrame=choice('pdFrame',SUPPORTED_PD_FRAMES,methodFrame||'alcabitius');
  const pdFramework=choice('pdFramework',['aspect','bounds','release'],'aspect');
  const pdTimeKey=choice('pdTimeKey',SUPPORTED_PD_TIME_KEYS,'Ptolemy');
  const type=numeric('pdtype',0);
  const pdtype=Number.isInteger(type)&&type>=0&&type<=4?type:0;
  const pdDirect=enabled('pdDirect',true);
  const pdConverse=enabled('pdConverse',true);
  const pdParallel=enabled('pdParallel');
  const pdPromAspectLat=normalizePdAspectLatitude(p.pdPromAspectLat);
  const pdYears=normalizePdYears(numeric('pdYears',100));
  const variant=numeric('termsVariant',0);
  const termsVariant=Number.isInteger(variant)&&variant>=0&&variant<=4?variant:0;
  const pdPreset=pdPresetOf({pdProjection,pdFrame,pdFramework,pdtype,
    pdDirect:pdDirect?1:0,pdConverse:pdConverse?1:0,
    pdTimeKey,pdParallel:pdParallel?1:0,pdPromAspectLat});
  return {
    pdMethod,pdProjection,pdGeometry:p.pdGeometry==='classic'?'classic':'improved',pdFrame,pdFramework,pdTimeKey,
    pdTimeKeyCustom:numeric('pdTimeKeyCustom',0)>0?numeric('pdTimeKeyCustom',0):null,
    pdtype,pdDirect,pdConverse,pdYears,pdAspectSide:normalizePdAspectSide(p.pdAspectSide),pdPointOptions:readPdPointOptions(p),pdPromAspectLat,pdTradConverse:readPdTradConverse(p.pdTradConverse),
    pdYearDays:numeric('pdYearDays',0)===1?1:0,
    pdSolarArcRegressive:enabled('pdSolarArcRegressive'),
    pdAntiscia:enabled('pdAntiscia'),
    pdTerms:enabled('pdTerms'),
    pdParallel,pdRaptParallel:enabled('pdRaptParallel'),
    pdSignificators:list('pdSignificators',PD_SIGNIFICATOR_OPTIONS),
    pdPromissorTypes:list('pdPromissorTypes',PD_PROMISSOR_TYPE_OPTIONS),
    termsVariant,
    pdPreset:PD_SCHOOL_PRESETS[pdPreset]?pdPreset:'custom',
  };
}
