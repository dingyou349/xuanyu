/** Installed 3.13 aspect-point latitude. Other projections are enabled as
 * their native calculations are verified; preserve the chosen mode meanwhile. */
export type PdAspectLatitude=0|1|2|3|4;
export const PD_ASPECT_LATITUDE_LABELS=['在黄道上','合冲带黄纬','余弦递减','线性递减','按宫位'] as const;
export function normalizePdAspectLatitude(value:unknown):PdAspectLatitude {
  const n=Number(value);
  return Number.isInteger(n)&&n>=0&&n<=4?n as PdAspectLatitude:0;
}
export function supportsPdAspectLatitude(type:number,framework:string,projection:string):boolean {
  return (type===0||type===4&&projection==='in_zodiaco_lon')&&['aspect','release','bounds'].includes(framework)&&['ptolemy','in_zodiaco_lon','in_zodiaco_abs','regiomontanus','campanus','placidus','topocentric','placidus_under_pole','morinus','horizontal','koch','zodiacal','ra_direct','horosa_legacy'].includes(projection);
}
export function effectivePdAspectLatitude(value:PdAspectLatitude,type:number,framework:string,projection:string):PdAspectLatitude {
  return supportsPdAspectLatitude(type,framework,projection)?value:0;
}
