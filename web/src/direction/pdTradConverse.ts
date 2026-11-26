import {supportsPdPointOptions} from './pdPointOptions';

/** PerChart defaults to traditional converse; only an explicit false disables it. */
export function readPdTradConverse(value:unknown):boolean {
  return !(value===false||value===0||value==='0'||value==='false');
}

/** These are the 3.13 paths for which the nontraditional convention is verified. */
export function supportsPdTradConverse(type:number,framework:string,projection:string,frame:string):boolean {
  return supportsPdPointOptions(type,framework,projection,frame);
}
export function effectivePdTradConverse(value:boolean,type:number,framework:string,projection:string,frame:string):0|1 {
  return supportsPdTradConverse(type,framework,projection,frame)&&!value?0:1;
}
