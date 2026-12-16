/** Match the reference calculator's Python truthiness for JSON options. */
export function sourceOptionTruthy(value:unknown):boolean {
 if(value===undefined||value===null||value===false)return false;
 if(typeof value==='number')return value!==0;
 if(typeof value==='string'||Array.isArray(value))return value.length>0;
 if(typeof value==='object')return Object.keys(value).length>0;
 return Boolean(value);
}
