import {SUPPORTED_PD_FRAMES,SUPPORTED_PD_PROJECTIONS} from './directionConstants';

/** Point options with native 3.13 support for the listed direction paths.
 * Bounds and release ignore these settings when forming their own tables,
 * but the original keeps them editable and forwards them to the sky. */
export const PD_POINT_OPTION_KEYS=['pdIgnoreSigLat','pdIgnorePromLat','pdLunarParallax','pdTruePosition'] as const;
export type PdPointOptionKey=typeof PD_POINT_OPTION_KEYS[number];
export type PdPointOptions=Record<PdPointOptionKey,boolean>;
export function readPdPointOptions(source:Record<string,unknown>):PdPointOptions {
  const enabled=(value:unknown)=>value===true||value===1||value==='1'||value==='true';
  return {pdIgnoreSigLat:enabled(source.pdIgnoreSigLat),pdIgnorePromLat:enabled(source.pdIgnorePromLat),
    pdLunarParallax:enabled(source.pdLunarParallax),pdTruePosition:enabled(source.pdTruePosition)};
}
export function supportsPdPointOptions(type:number,framework:string,projection:string,frame:string):boolean {
  if(!['aspect','release','bounds'].includes(framework))return false;
  if(type===4)return true;
  if(type===0)return ['ptolemy','in_zodiaco_lon','in_zodiaco_abs','regiomontanus','campanus','placidus','topocentric','placidus_under_pole','morinus','horizontal','koch','zodiacal','ra_direct','horosa_legacy'].includes(projection);
  if(type!==1)return false;
  return SUPPORTED_PD_PROJECTIONS.includes(projection) &&
    (projection!=='ptolemy'||SUPPORTED_PD_FRAMES.includes(frame));
}
export function pdPointOptionParams(options:PdPointOptions,supported:boolean):Record<PdPointOptionKey,0|1> {
  return {pdIgnoreSigLat:supported&&options.pdIgnoreSigLat?1:0,
    pdIgnorePromLat:supported&&options.pdIgnorePromLat?1:0,
    pdLunarParallax:supported&&options.pdLunarParallax?1:0,
    pdTruePosition:supported&&options.pdTruePosition?1:0};
}
