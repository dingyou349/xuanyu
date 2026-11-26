export interface CityMatch {
 name:string; en:string; region:string; lat:number; lng:number;
}
export function searchCities(query:string,lists:unknown[][],foldMap:Record<string,string>,limit:number):CityMatch[];
export function searchCitiesScored(query:string,lists:unknown[][],foldMap:Record<string,string>,limit:number):Array<{c:unknown;score:number}>;
export function enrichCity(city:unknown):unknown;
export function toCityItem(city:unknown):CityMatch;
export function foldTrad(value:string,foldMap:Record<string,string>):string;
