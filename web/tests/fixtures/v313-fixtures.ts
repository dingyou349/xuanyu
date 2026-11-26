// Load large reference datasets as text to avoid TypeScript inferring a type
// for every numeric literal in thousands of rows.
import ageRaw from './ai-agepoint-v313-oracle.json?raw';
import balbillusRaw from './balbillus-v313-oracle.json?raw';
import yearRaw from './yearsystem129-v313-oracle.json?raw';
import distributionsRaw from './ai-distributions-v313-oracle.json?raw';

type Point={id:string;lon:number;[key:string]:any};
type RefChart={name:string;params:Record<string,any>;chart:{objects:Point[];[key:string]:any};[key:string]:any};
type Period={startDate:string;durYears:number;[key:string]:any};
type RefCase={chart:string;opts:any;order:any;rows:any[];roots:Period[];children:Period[][];grandchildren:Period[];snapshot?:string;optionsLine:string;[key:string]:any};
type Oracle={charts:RefChart[];cases:RefCase[];yearTypes:any;[key:string]:any};
type AgeCase={profile:string;chart:RefChart;agepoint:any;opts:any;frozenNow:string;expected:string};
export const agepointV313=JSON.parse(ageRaw) as {cases:AgeCase[]};
export const balbillusV313=JSON.parse(balbillusRaw) as Oracle;
export const year129V313=JSON.parse(yearRaw) as Oracle;
export const distributionsV313=JSON.parse(distributionsRaw) as {cases:{profile:string;chart:RefChart;result:any;opts:any;frozenNow:string;expected:string}[]};
