import {isStarSelected} from '../renderers/AstroSettingsSidebar';
import {PLANET_ZH,ZODIAC_SIGNS,splitReferenceDegree} from '../renderers/astro/astroConstants';
import {returnComparisonSource} from './AstroReturnComparisonWheel';
import {referenceSu28Text} from '../renderers/astro/referenceSu28';
// @ts-expect-error reference labels are supplied by a JavaScript module
import {AstroMsgCN} from '../renderers/astroClassical/astroText';

type Point={id:string;name?:string;sign?:string;lon?:number;signlon?:number;lonspeed?:number;movedir?:string;stationState?:string};
type Group={label:string;chart:any;visible:boolean};
type Props={view:string;natal:any;returned:any;second:any;returnedOuter?:any;secondOuter?:any;returnInside:boolean;showPlanets:boolean;showDegrees:boolean;showSu28Text?:boolean;planets:string[];lots:string[];returnLabelOverride?:string;referenceSquare?:boolean};

// Square charts can receive an explicitly named sign and sign-relative degree
// without longitude. Match that display source in the mobile position list.
function squarePosition(p:Point){
 const signIndex=ZODIAC_SIGNS.findIndex(sign=>sign.id===p.sign);
 const hasLongitude=typeof p.lon==='number'&&Number.isFinite(p.lon);
 if(signIndex<0&&!hasLongitude)return null;
 const longitude=hasLongitude?((p.lon!%360)+360)%360:0;
 const index=signIndex>=0?signIndex:Math.floor(longitude/30);
 const relative=typeof p.signlon==='number'&&Number.isFinite(p.signlon)?((p.signlon%30)+30)%30:longitude%30;
 return {sign:ZODIAC_SIGNS[index],relative,order:index*30+relative};
}

function singlePoints(chart:any,planets:string[],lots:string[],referenceSquare=false):Point[]{
 const raw=chart?.result?.chart?.objects??chart?.chart?.objects??[];
 const lotData=chart?.result?.lots??chart?.lots??[];
 const objects=Array.isArray(raw)?raw:[];
 if(referenceSquare){
  const selected=new Set([...planets,...lots]);
  if(planets.length){selected.add('Asc');selected.add('MC');}
  return [...objects,...(Array.isArray(lotData)?lotData:[])].filter((p:any)=>p&&typeof p.id==='string'&&
   squarePosition(p)&&(selected.size===0||selected.has(p.id))).sort((a,b)=>squarePosition(a)!.order-squarePosition(b)!.order);
 }
 const extras=Array.isArray(lotData)?lotData.filter((p:any)=>lots.includes(p?.id)&&!objects.some((o:any)=>o?.id===p?.id)):[];
 return [...objects,...extras].filter((p:any)=>p&&typeof p.id==='string'&&typeof p.lon==='number'&&Number.isFinite(p.lon)&&
  (lots.includes(p.id)||isStarSelected(p.id,planets))).sort((a,b)=>a.lon-b.lon);
}

export function ReturnMobilePositions({view,natal,returned,second,returnedOuter,secondOuter,returnInside,showPlanets,showDegrees,showSu28Text,planets,lots,returnLabelOverride,referenceSquare=false}:Props){
 const isDouble=view==='doublechart'||view==='secdoublechart';
 const activeReturn=view==='secsinglechart'||view==='secdoublechart'?second:returned;
 const activeOuter=(view==='secsinglechart'||view==='secdoublechart'?secondOuter:returnedOuter)??activeReturn;
 const returnLabel=returnLabelOverride||(view==='secsinglechart'||view==='secdoublechart'?'第二返照盘':'返照盘');
 let groups:Group[];
 if(isDouble){
  const inside=returnInside?{label:returnLabel,chart:activeReturn}:{label:'原命盘',chart:natal};
  const outside=returnInside?{label:'原命盘',chart:natal}:{label:returnLabel,chart:activeOuter};
  groups=[{...inside,label:`${inside.label}（内圈）`,visible:showPlanets},{...outside,label:`${outside.label}（外圈）`,visible:true}];
 }else groups=[{label:view==='nautalchart'?'原命盘':returnLabel,chart:view==='nautalchart'?natal:activeReturn,visible:showPlanets}];
 const selection=[...planets,...lots];
 return <details className="return-mobile-positions" aria-label="手机星体位置">
  <summary>查看星体位置</summary>
  {groups.filter(g=>g.visible).map(group=>{
   const points=isDouble?returnComparisonSource(group.chart,true,true).objects.filter(p=>selection.includes(p.id)):singlePoints(group.chart,planets,lots,referenceSquare);
   return <section key={group.label} aria-label={group.label}>
    <h4>{group.label}</h4>
    {points.length===0?<p>当前没有显示的星体</p>:<ul>{points.map((p:Point,index:number)=>{
     const lon=typeof p.lon==='number'?((p.lon%360)+360)%360:0;
     const square=referenceSquare?squarePosition(p):null;
     const sign=square?.sign||ZODIAC_SIGNS[Math.floor(lon/30)];
     const [degree,minute]=splitReferenceDegree(square?.relative??(typeof p.signlon==='number'&&Number.isFinite(p.signlon)?p.signlon:lon%30));
     const motion=referenceSquare?(Number(p.lonspeed)<0?'逆行':''):p.stationState==='S'?'留驻':p.stationState==='D'?'顺行留后':p.movedir==='Retrograde'||(typeof p.lonspeed==='number'&&p.lonspeed<0)?'逆行':'';
     const su=showSu28Text&&!isDouble?referenceSu28Text(p,group.chart?.result?.chart?.fixedStarSu28??group.chart?.chart?.fixedStarSu28):null;
     const minuteText=referenceSquare?String(minute).padStart(2,'0'):minute;
     return <li key={`${p.id}-${index}`}><span>{referenceSquare?(AstroMsgCN[p.id]||p.name||p.id):(PLANET_ZH[p.id]||p.id)}</span><span>{showDegrees?`${sign.zh} ${degree}º ${minuteText}′`:''}{motion?` ${motion}`:''}{su?` · ${su.name} ${su.degree}${su.minute}`:''}</span></li>;
    })}</ul>}
   </section>;
  })}
  {!groups.some(g=>g.visible)&&<p>当前没有显示的星体</p>}
 </details>;
}
