import {PD_PROJECTION_LABELS, SUPPORTED_PD_PROJECTIONS} from './directionConstants';

export type PdGeometry = 'improved'|'classic';
type Context={pdtype:number;pdFrame:string;pdParallel:boolean};

// The 3.13 source exposes two choices when the verified geometry changes
// the calculation. Other zodiacal variants remain to be aligned.
export function hasMundaneGeometryChoice(projection:string,context:Context):boolean {
  if(context.pdtype===4)return projection!=='in_zodiaco_lon'&&projection!=='horosa_legacy';
  if(context.pdtype===0)return ['in_zodiaco_abs','regiomontanus','campanus','placidus','topocentric','horizontal','koch'].includes(projection);
  if(context.pdtype!==1)return false;
  if(['placidus','regiomontanus','campanus','horizontal'].includes(projection))return true;
  if(projection==='morinus')return context.pdParallel;
  return projection==='ptolemy' && (
    ['alcabitius','porphyry'].includes(context.pdFrame) ||
    (context.pdParallel && ['meridian','equal','equal_hour_circle'].includes(context.pdFrame))
  );
}

export function projectionChoices(context:Context){
  return SUPPORTED_PD_PROJECTIONS.flatMap(projection=>{
    const label=PD_PROJECTION_LABELS[projection]||projection;
    const disabled=![0,1,4].includes(context.pdtype)&&['morinus','horizontal','koch'].includes(projection);
    return hasMundaneGeometryChoice(projection,context)
      ? [{value:projection,label:`${label}（改进）`,disabled},{value:`${projection}|classic`,label:`${label}（经典）`,disabled}]
      : [{value:projection,label,disabled}];
  });
}

export function projectionChoiceValue(projection:string,geometry:PdGeometry,context:Context){
  return geometry==='classic'&&hasMundaneGeometryChoice(projection,context)
    ? `${projection}|classic` : projection;
}

export function parseProjectionChoice(value:string):{projection:string;geometry:PdGeometry}{
  const [projection,geometry]=value.split('|');
  return {projection,geometry:geometry==='classic'?'classic':'improved'};
}

export function projectionChoiceLabel(projection:string,geometry:PdGeometry,context:Context){
  const label=PD_PROJECTION_LABELS[projection]||projection;
  return hasMundaneGeometryChoice(projection,context)
    ? `${label}（${geometry==='classic'?'经典':'改进'}）` : label;
}
