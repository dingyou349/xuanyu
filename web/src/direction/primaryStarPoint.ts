/** 3.13 fixed-star promissor identifiers and their aspect semantics. */
export function parsePrimaryStarPoint(id:string){
 const parts=String(id||'').split('_');
 // Before 3.13 saved rows could omit the conjunction suffix.
 if(parts.length===2&&parts[0]==='FS'&&parts[1])return {head:'N' as const,name:parts[1],degree:0};
 const head=parts[0]==='FS'?'N':parts[0]==='FSD'?'D':parts[0]==='FSS'?'S':null;
 if(parts.length<3||!head)return null;
 const degree=Number(parts[parts.length-1]);
 return {head,name:parts.slice(1,-1).join('_'),
  degree:Number.isFinite(degree)?degree:0};
}
