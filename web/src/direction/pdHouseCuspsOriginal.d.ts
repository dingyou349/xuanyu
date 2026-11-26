/** Direct source copy of Windows pdHouseCusps.js; pure original graphical geometry. */
export type OriginalHouseSystem =
  "core_alchabitius"|"equal_ecliptic"|"wholesign"|"porphyry"|
  "meridian"|"equal_hour_circle"|"regiomontanus"|"topocentric"|
  "placidus"|"campanus"|"morinus"|"koch"|string;
export function cuspSystemOfFrame(frame:string):OriginalHouseSystem;
export function eclLonToEq(lambda:number,epsilon:number):{ra:number;decl:number};
export function houseCusps(system:OriginalHouseSystem,armc:number,latitude:number,epsilon:number):
 {cusps:Array<number|null>;full:boolean};
