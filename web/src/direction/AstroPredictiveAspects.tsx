import {appendPlanetHouseInfoById,splitPlanetHouseInfoText} from '../ai/original/astro/planetHouseInfo';
import {usePlanetHouseInfo} from '../renderers/astroSettings/planetHouseInfoStore';
import {CELESTIAL_NAMES_CN} from './directionConstants';
// @ts-expect-error original symbol and translated label maps
import {AstroMsg,AstroMsgCN} from '../renderers/astroClassical/astroText';

export function AstroPredictiveAspects({result,natal,label,showHeading=true,glyphOnly=false}:{result:any;natal:any;label:string;showHeading?:boolean;glyphOnly?:boolean}){
 const enabled=usePlanetHouseInfo();
 const name=(id:string)=>CELESTIAL_NAMES_CN[id]||AstroMsgCN[id]||id;
 const body=(id:string,source:any)=>{
  const {info}=splitPlanetHouseInfoText(appendPlanetHouseInfoById(name(id),source,id,enabled));
  const glyph=AstroMsg[id]||'';
  return <><span style={{fontFamily:'ywastrochart'}} aria-hidden="true">{glyph}</span><span className={glyphOnly&&glyph?'sr-only':undefined}>{name(id)}</span>{info&&<span> ({info})</span>}</>;
 };
 const groups=(result?.chart?.aspects||[]).filter((group:any)=>group.objects?.length);
 return <>{showHeading&&<h3>相位</h3>}<div className="solararc-aspects" aria-label={label}>{groups.map((group:any)=><div className="solararc-aspect-group" aria-label={`行运${name(group.directId)}相位`} key={group.directId}><div>行运 {body(group.directId,result)}</div>{group.objects.map((row:any,i:number)=><div className="solararc-aspect-entry" key={`${row.natalId}-${i}`} data-direct={group.directId} data-natal={row.natalId} data-aspect={row.aspect} data-delta={row.delta}><span style={{fontFamily:'ywastrochart'}} aria-hidden="true">{AstroMsg[`Asp${row.aspect}`]||''}</span> {body(row.natalId,natal)} <span>误差{Math.round(Number(row.delta)*1000)/1000}</span></div>)}</div>)}</div></>;
}
