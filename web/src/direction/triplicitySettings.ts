import {readDirectionSettings,writeDirectionSettings} from './directionSettingsStore';
export type TriplicityDivision='thirds'|'halves';
export type TriplicitySystem='Dorothean'|'Ptolemaic'|'PtolemaicWaterVariant';
export type TriplicitySettings={division:TriplicityDivision;lifespan:number};
const validDivision=(value:unknown):value is TriplicityDivision=>value==='thirds'||value==='halves';
const validLifespan=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=30&&value<=120;

export function loadTriplicitySettings():TriplicitySettings{
 const value=readDirectionSettings();
 return {division:validDivision(value.triplicityDivision)?value.triplicityDivision:'thirds',
  lifespan:validLifespan(value.triplicityLifespan)?value.triplicityLifespan:75};
}
export function saveTriplicitySetting(field:keyof TriplicitySettings,value:TriplicityDivision|number):void{
 if(field==='division'?!validDivision(value):!validLifespan(value))return;
 writeDirectionSettings({[field==='division'?'triplicityDivision':'triplicityLifespan']:value});
}
