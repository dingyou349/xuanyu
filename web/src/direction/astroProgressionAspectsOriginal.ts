/** Windows astrostudy/astroextra.py::build_progressions:
 * data.aspects or [0,60,90,120,180], orb from UI (default 1.5).
 * A bare [] would silently mean ALL in Python; prevent empty selections
 * instead of pretending the user requested "no aspects".
 */
export const ORIGINAL_PROGRESSION_ASPECTS=[
 {degree:0,label:"合相 0°"},
 {degree:60,label:"六合 60°"},
 {degree:90,label:"刑相 90°"},
 {degree:120,label:"拱相 120°"},
 {degree:180,label:"冲相 180°"},
] as const;
export const ORIGINAL_PROGRESSION_DEFAULT_ASPECTS=
 ORIGINAL_PROGRESSION_ASPECTS.map(x=>x.degree);
export function originalProgressionSelection(
 angles:readonly number[],orb:number,additional=""
):{aspects:number[];orb:number}{
 if(!Number.isFinite(orb)||orb<0||orb>10)
  throw Error("推运相位容许度必须为0–10°的有限数值");
 // The original Python aspects_between accepts any numeric aspect-list
 // degrees: five standard degrees are DEFAULTS, not the allowed domain.
 const extras:number[]=[];
 if(additional.trim()){
  const tokens=additional.split(/[,，、;；\s]+/);
  for(const token of tokens){
   if(!token)continue;
   if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(token))
    throw Error("自定义相位角必须为0–180°之间的数值，使用逗号分隔");
   extras.push(Number(token));
  }
 }
 const all=[...angles,...extras];
 if(!all.length)
  throw Error("必须至少选中一种推运相位；空集合会恢复全部五相");
 if(all.some(n=>!Number.isFinite(n)||n<0||n>180))
  throw Error("自定义推运相位角必须在0–180°范围内");
 if(new Set(all).size!==all.length)
  throw Error("推运相位角不允许重复（包括默认与自定义相位）");
 return {aspects:all.sort((a,b)=>a-b),orb};
}
