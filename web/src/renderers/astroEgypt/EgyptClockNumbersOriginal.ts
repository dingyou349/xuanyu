/**
 * Windows egyptianData.js E4 and E7 original source formulas.
 * Star-clock values are explicitly idealized geometric demonstrations in
 * Windows, not historical tomb-table observations. Petosiris tiers likewise
 * marked as manuscript-dependent in the source.
 */
export const EGYPT_GREEK_VALUES:Readonly<Record<string,number>>={
 α:1,β:2,γ:3,δ:4,ε:5,ϛ:6,ϝ:6,ζ:7,η:8,θ:9,
 ι:10,κ:20,λ:30,μ:40,ν:50,ξ:60,ο:70,π:80,ϟ:90,ϙ:90,
 ρ:100,σ:200,ς:200,τ:300,υ:400,φ:500,χ:600,ψ:700,ω:800,ϡ:900
};
export function egyptIsopsephy(name:string):number{
 let sum=0;for(const char of String(name||"").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase())sum+=EGYPT_GREEK_VALUES[char]||0;
 return sum;
}
export function egyptPythmen(n:number):number{
 let x=Math.abs(Math.floor(n));if(x===0)return 0;
 const r=x%9;return r===0?9:r;
}
export function egyptPetosirisRemainder(nameValue:number,lunarDay:number,modulo:29|30=29):number{
 return ((nameValue+lunarDay)%modulo+modulo)%modulo;
}
export function egyptPetosirisVerdict(remainder:number,modulo:29|30=29){
 const half=modulo/2,upper=remainder<half;
 const within=upper?remainder:remainder-half;
 const tier=within<half/3?"大":within<2*half/3?"中":"小";
 return {life:upper,label:`${upper?"生/吉":"死/凶"}(${tier})`,
  note:"分区边界各抄本不同,精确档位待核(择本)。"};
}
export type EgyptClock="diagonal"|"transit";
export function egyptDiagonalStar(decadeCol:number,nightHour:number){
 return ((decadeCol+(12-nightHour)-1)%36+36)%36+1;
}
export function egyptTransitStar(decadeCol:number,nightHour:number){
 return egyptDiagonalStar(decadeCol,nightHour-6);
}
export function egyptStarClock(clock:EgyptClock,decadeCol:number,nightHour:number){
 return clock==="transit"?egyptTransitStar(decadeCol,nightHour):egyptDiagonalStar(decadeCol,nightHour);
}
