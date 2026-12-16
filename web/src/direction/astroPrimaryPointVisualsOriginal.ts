/** Source PDSphereEngine._buildPoints and AstroConst.Astro3DColor:
 * direct luminous glyphs (not a generic sphere plus a detached caption).
 * Source virtual aspects are grey and are not pickable; unsupported sources
 * must be omitted by the native resolver before entering this function. */
// @ts-expect-error the reference font/translation tables are JavaScript
import {AstroMsg,AstroMsgCN} from "../renderers/astroClassical/astroText";
import {originalSignificatorBaseId} from "./astroPrimarySphereGeometry";
import type {PrimarySphereThemeId} from "./primarySphereTheme";
export const ORIGINAL_PD_POINT_COLORS:Record<string,string>={
 "Sun":"#ffd24d","Moon":"#e8ecf2","Mercury":"#9db4d8",
 "Venus":"#f2e6c9","Mars":"#e05a4e","Jupiter":"#e8a04c",
 "Saturn":"#c9b178","Uranus":"#6fd6d0","Neptune":"#5f8fe0",
 "Pluto":"#9a6fb0","Chiron":"#c9a2d8",
 "Dark Moon":"#b08bc9","Purple Clouds":"#b08bc9",
 "North Node":"#a99ac6","South Node":"#8d80a8",
 "Syzygy":"#d0d6de","Asc":"#ffd700","Desc":"#ffd700",
 "MC":"#ffd700","IC":"#ffd700",
};
const LIGHT_PD_POINT_COLORS:Record<string,string>={
 "Sun":"#9A6808","Moon":"#3A4A5C","Mercury":"#2B5884",
 "Venus":"#1A6B54","Mars":"#A63426","Jupiter":"#8E5316",
 "Saturn":"#5E4A24","Uranus":"#0F6872","Neptune":"#265196",
 "Pluto":"#683E88","Chiron":"#6A4D85",
 "Dark Moon":"#6A4D85","Purple Clouds":"#5B487E",
 "North Node":"#3E587A","South Node":"#525D58",
 "Syzygy":"#4A535C","Asc":"#0B4D40","Desc":"#0B4D40",
 "MC":"#755218","IC":"#755218",
};
const SNOW_PD_POINT_COLORS:Record<string,string>={
 ...LIGHT_PD_POINT_COLORS,
 "Asc":"#0B5245","Desc":"#0B5245","MC":"#7B591B","IC":"#7B591B",
 "Mars":"#B83227","Neptune":"#17528A","Venus":"#0F5D56",
};
export function primaryPointColorMap(theme:PrimarySphereThemeId="ink"):Record<string,string>{
 return theme==="snow"?SNOW_PD_POINT_COLORS:theme==="paper"?LIGHT_PD_POINT_COLORS:ORIGINAL_PD_POINT_COLORS;
}
export function originalPrimaryAspectGlyph(id:string):string|null{
 const match=/^[DSN]_.+_(\d+)$/.exec(id);
 return match&&match[1]!=="0"?
  (AstroMsg as Record<string,string>)[`Asp${match[1]}`]||null:null;
}
/** PDSphereEngine.pointGlyphOf: codes in the bundled ywastrochart font,
 * with the source's Chinese/plain-text fallbacks for non-font points. */
export function originalPrimaryBodyGlyph(id:string):{text:string;astroFont:boolean}{
 const base=originalSignificatorBaseId(id);
 if(base.startsWith("House"))return {text:`${base.slice(5)}宫`,astroFont:false};
 const cusp=/^Cusp(\d+)$/.exec(base);
 if(cusp)return {text:`${cusp[1]}宫`,astroFont:false};
 if(base==="Syzygy")return {text:"朔望",astroFont:false};
 if(base==="Spirit")return {text:"精神点",astroFont:false};
 const names=AstroMsgCN as Record<string,string>;
 if(base.startsWith("Pars "))return {text:names[base]||base.slice(5),astroFont:false};
 const glyph=(AstroMsg as Record<string,string>)[base];
 if(glyph!=null&&String(glyph).length<=3)return {text:String(glyph),astroFont:true};
 return {text:names[base]||base,astroFont:false};
}
export type OriginalPointVisual={id:string;kind:string;text:string;
 color:string;size:number;isVirtual:boolean;astroFont:boolean;};
export function originalPrimaryPointVisual(id:string,kind:string,theme:PrimarySphereThemeId="ink"):
 OriginalPointVisual{
 const raw=id.trim(),base=originalSignificatorBaseId(raw);
 const virtual=["aspect","antiscia","term"].includes(kind);
 const glyph=originalPrimaryBodyGlyph(raw),aspect=originalPrimaryAspectGlyph(raw);
 const text=kind==="star"?"★"+glyph.text:
  kind==="aspect"&&glyph.astroFont&&aspect?glyph.text+aspect:glyph.text;
 const palette=primaryPointColorMap(theme);
 const virtualColor=theme==="ink"?"#8a8a8a":"#636368";
 const fallbackColor=theme==="ink"?"#e3c17a":theme==="snow"?"#0b5245":"#0b4d40";
 const color=virtual?virtualColor:palette[base]??fallbackColor;
 return {id:raw,kind,text,color,astroFont:glyph.astroFont,
  size:kind==="aspect"?.04:kind==="antiscia"||kind==="term"?.008:
   kind==="star"?.045:.058,isVirtual:virtual};
}
/** The selected moving glyph differs from the static point for antiscion
 * and term rows: the source renders a readable Chinese identity card. */
export function originalPrimaryMovingVisual(id:string,kind:string):
 {text:string;astroFont:boolean;size:number;minSize:number}{
 const body=originalPrimaryBodyGlyph(id);
 if(kind==="antiscia"||kind==="term"){
  const base=originalSignificatorBaseId(id),names=AstroMsgCN as Record<string,string>;
  const cusp=/^Cusp(\d+)$/.exec(base);
  const name=names[base]||(base.startsWith("House")?`${base.slice(5)}宫`:
   cusp?`第${cusp[1]}宫头`:base==="Syzygy"?"产前朔望":
   base==="Spirit"?"精神点":base.startsWith("Pars ")?`${base.slice(5)}点`:base);
  return {text:`${name}·${kind==="term"?"界":id.startsWith("C_")?"反映":"映"}`,
   astroFont:false,size:.046,minSize:6.5};
 }
 const aspect=kind==="aspect"?originalPrimaryAspectGlyph(id):null;
 return {text:kind==="star"?`★${body.text}`:
  body.astroFont&&aspect?body.text+aspect:body.text,
  astroFont:body.astroFont,size:kind==="star"?.048:.06,
  minSize:kind==="star"?7:8.5};
}
/** Exact original labelSprite.js::liftLuma HSL-lightness clamp;
 * no RGB mixing: that would change original hue/saturation and goldens. */
export function originalPrimaryLiftLuma(hex:string,min=0.6):string{
 if(!min||min<=0||!/^#[0-9a-f]{6}$/i.test(hex))return hex;
 const n=parseInt(hex.slice(1),16);
 let r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255;
 const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
 let h=0,s=0,l=(mx+mn)/2;
 if(mx!==mn){
  const d=mx-mn;
  s=l>.5?d/(2-mx-mn):d/(mx+mn);
  if(mx===r)h=(g-b)/d+(g<b?6:0);
  else if(mx===g)h=(b-r)/d+2;
  else h=(r-g)/d+4;
  h/=6;
 }
 if(l>=min)return hex;
 l=min;
 const hue2rgb=(p:number,q:number,t:number)=>{
  if(t<0)t+=1;if(t>1)t-=1;
  if(t<1/6)return p+(q-p)*6*t;
  if(t<1/2)return q;
  if(t<2/3)return p+(q-p)*(2/3-t)*6;
  return p;
 };
 const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;
 r=Math.round(hue2rgb(p,q,h+1/3)*255);
 g=Math.round(hue2rgb(p,q,h)*255);
 b=Math.round(hue2rgb(p,q,h-1/3)*255);
 return "#"+((r<<16)|(g<<8)|b).toString(16).padStart(6,"0");
}
