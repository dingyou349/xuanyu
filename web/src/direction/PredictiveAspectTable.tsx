import { Table as SharedTable } from "@/components/ui/table";
import {appendPlanetHouseInfoById,splitPlanetHouseInfoText} from '../ai/original/astro/planetHouseInfo';
import {usePlanetHouseInfo} from '../renderers/astroSettings/planetHouseInfoStore';
import {CELESTIAL_NAMES_CN} from './directionConstants';
// @ts-expect-error original symbol and translated label maps
import {AstroMsg,AstroMsgCN} from '../renderers/astroClassical/astroText';

const ASPECTS:Record<number,string>={0:'合',45:'45°',60:'六合',90:'刑',120:'拱',135:'135°',180:'冲'};

/** Display only the returned aspect rows, with positions from the appropriate chart. */
export function PredictiveAspectTable({result,natal,label,moverTitle}:{result:any;natal:any;label:string;moverTitle:string}){
 const enabled=usePlanetHouseInfo();
 const name=(id:string)=>CELESTIAL_NAMES_CN[id]||AstroMsgCN[id]||id;
 const point=(id:string,source:any)=>{
  const {info}=splitPlanetHouseInfoText(appendPlanetHouseInfoById(name(id),source,id,enabled));
  return <><span aria-hidden="true" style={{fontFamily:'ywastrochart'}}>{AstroMsg[id]||''}</span> {name(id)}{info&&<span> ({info})</span>}</>;
 };
 const groups=Array.isArray(result?.chart?.aspects)?result.chart.aspects:[];
 const rows=groups.flatMap((group:any)=>(Array.isArray(group?.objects)?group.objects:[]).map((row:any)=>({directId:group.directId,...row}))).slice(0,160);
 const numberOf=(value:unknown)=>value===null||value===undefined||(typeof value==='string'&&!value.trim())?NaN:Number(value);
 if(!rows.length)return <p className="timed-predictive-empty" role="status">{result?'容许度内无相位。':'取盘后显示相位。'}</p>;
 return <SharedTable density="compact" containerProps={{"className":"timed-predictive-table-scroll"}} aria-label={label}>
  <thead><tr><th>{moverTitle}</th><th>相位</th><th>本命星</th><th>误差</th></tr></thead>
  <tbody>{rows.map((row:any,i:number)=><tr key={`${row.directId}-${row.natalId}-${i}`} aria-label={`行运${name(row.directId)}相位`}>
   <td>{point(row.directId,result)}</td><td>{Number.isFinite(numberOf(row.aspect))?(ASPECTS[Math.round(numberOf(row.aspect))]||`${row.aspect}°`):'—'}</td>
   <td>{point(row.natalId,natal)}</td><td>{Number.isFinite(numberOf(row.delta))?numberOf(row.delta).toFixed(3):'—'}</td>
  </tr>)}</tbody>
 </SharedTable>;
}
