import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {useState,type CSSProperties} from 'react';
import { PlanetIcon } from '../components/shared/PlanetIcon';
// The point catalog and labels are the vendored reference data.
// @ts-expect-error source JS module
import * as AstroConst from '../renderers/astroClassical/astroConst';
// @ts-expect-error source JS module
import {AstroMsg,AstroTxtMsg} from '../renderers/astroClassical/astroText';

type Props={planets:string[];lots:string[];onPlanets:(ids:string[])=>void;onLots:(ids:string[])=>void;embedded?:boolean};
const unavailable=new Set([...AstroConst.LIST_URANIAN,AstroConst.LIFEMASTERDEG74]);
const hermetic=new Set(['Pars Spirit','Pars Eros','Pars Necessity','Pars Courage','Pars Victory','Pars Nemesis']);
const planetary=new Set(['Pars Mercury','Pars Venus','Pars Mars','Pars Jupiter','Pars Saturn']);
export function AstroPrimaryObjectSelector({planets,lots,onPlanets,onLots,embedded=false}:Props){
 const [tab,setTab]=useState<'planets'|'lots'>('planets');
 const toggle=(value:string[],id:string)=>value.includes(id)?value.filter(x=>x!==id):[...value,id];
 const box=(id:string,selected:string[],change:(ids:string[])=>void,disabled=false)=>{
  const reason=id===AstroConst.LIFEMASTERDEG74?'七政四余盘':'量化盘（汉堡学派）';
  return <label key={id} title={disabled?`本盘不绘制；请到「${reason}」查看`:undefined} style={{display:'flex',gap:5,alignItems:'center',opacity:disabled?0.55:1}}>
   <Checkbox aria-label={AstroTxtMsg[id]||id} disabled={disabled} checked={!disabled&&selected.includes(id)} onCheckedChange={()=>change(toggle(selected,id))}/>
   <PlanetIcon
    planet={id}
    size={14}
    fallback={<span aria-hidden="true" style={{fontFamily:AstroConst.LIST_URANIAN.includes(id)?'sans-serif':'ywastrochart'}}>{AstroMsg[id]||''}</span>}
   />
   <span>{AstroTxtMsg[id]||id}</span>
  </label>;
 };
 const grid:CSSProperties={display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(112px,1fr))',gap:'8px 6px'};
 const content = <Tabs unstyled value={tab} onValueChange={value=>{if(value==='planets'||value==='lots')setTab(value);}}>
  <TabsList unstyled activateOnFocus aria-label="显示星体类别" style={{display:'flex',gap:8,margin:'8px 0'}}>
   <TabsTrigger unstyled value="planets">行星</TabsTrigger>
   <TabsTrigger unstyled value="lots">希腊点</TabsTrigger>
  </TabsList>
  <TabsContent unstyled keepMounted value="planets" aria-label="行星" style={tab==='planets'?grid:undefined}>{tab==='planets'&&AstroConst.LIST_POINTS.map((id:string)=>box(id,planets,onPlanets,unavailable.has(id)))}</TabsContent>
  <TabsContent unstyled keepMounted value="lots" aria-label="希腊点">{tab==='lots'&&[
    ['赫尔墨斯七点',AstroConst.LOTS.filter((id:string)=>hermetic.has(id))],
    ['行星点',AstroConst.LOTS.filter((id:string)=>planetary.has(id))],
    ['阿拉伯点',AstroConst.LOTS.filter((id:string)=>!hermetic.has(id)&&!planetary.has(id))]
   ].map(([name,ids])=><section key={name as string}><h4>{name as string}</h4><div style={grid}>{(ids as string[]).map(id=>box(id,lots,onLots))}</div></section>)}</TabsContent>
 </Tabs>;
 return embedded ? content : <details><summary>显示星体与希腊点</summary>{content}</details>;
}
