import {supportsPdPointOptions} from './pdPointOptions';

/** Until each calculation is checked against 3.13, only offer side selection
 * where the native engine implements it. Keep the stored choice when another
 * projection is selected, but send the default for that projection. */
export type PdAspectSide = 0|1|2;
export function normalizePdAspectSide(value:unknown):PdAspectSide {
  const n=Number(value);
  return n===1?1:n===2?2:0;
}
export function supportsPdAspectSide(type:number,framework:string,projection:string,frame:string):boolean {
  return supportsPdPointOptions(type,framework,projection,frame);
}
export function effectivePdAspectSide(side:PdAspectSide,type:number,framework:string,projection:string,frame:string):PdAspectSide {
  return supportsPdAspectSide(type,framework,projection,frame)?side:0;
}
