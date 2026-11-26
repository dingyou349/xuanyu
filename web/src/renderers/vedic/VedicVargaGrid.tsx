import {Button} from '../../components/ui/button';
import {VedicSouthChart} from './VedicSouthChart';
import {VedicNorthChart} from './VedicNorthChart';
import {VedicEastChart} from './VedicEastChart';
import {INDIA_VARGA_GRID_OPTIONS} from '../../platform/india/indiaVargaSet';
import {DEFAULT_OBJECTS,DEFAULT_LOTS} from '../astroClassical/astroConst.js';
import {SIGN_NAMES} from './vedicConstants';
import type {IndiaVargaCell} from './useIndiaVargaCharts';
import './varga-grid.css';

export function VedicVargaGrid({cells,retry,chartStyle,fields,display,zeriMode,degreeDisplayMode,planetGlyphMode,aspectSourceId,onPlanetClick,overlayBB,ayanamsaLabel,hsysLabel}:{
  cells:IndiaVargaCell[];retry:(fractal:number)=>void;chartStyle:string;fields:Record<string,any>;display:{planets:Iterable<string>;lots:Iterable<string>};zeriMode:boolean;
  degreeDisplayMode:'degree'|'full';planetGlyphMode:'text'|'glyph';aspectSourceId:string|null;onPlanetClick:(id:string)=>void;overlayBB:boolean;ayanamsaLabel:string;hsysLabel:string;
}){
  return <div role="group" aria-label="并列分盘" className={'india-varga-comparison'+(cells.length===1?' is-single':'')}>
    {cells.map(({fractal,result,error})=>{
      const label=INDIA_VARGA_GRID_OPTIONS.find(v=>v.fractal===fractal)?.name||'分盘';
      const referenceObjects=[...(result?.chart?.objects||[]),...(result?.lots||[])];
      const points=new Set<string>(zeriMode?DEFAULT_OBJECTS:display.planets),lots=new Set<string>(zeriMode?DEFAULT_LOTS:display.lots);
      if(points.has('Asc')){points.add('Ascendant');points.add('ASC');}
      const keep=(p:any)=>(points.has(p?.id)||lots.has(p?.id))&&Number.isFinite(p?.lon);
      const chartObj=result&&{...result,chart:{...result.chart,objects:(result.chart?.objects||[]).filter(keep)},lots:(result.lots||[]).filter(keep)};
      const bb=result?.jyotish?.nadi?.bhriguBindu,index=bb?.signIndex,degree=Number(bb?.signlon);
      const overlayPoint=overlayBB&&Number.isInteger(index)&&index>=0&&index<12?{signNumber:index+1,label:'BB',title:'Bhrigu Bindu '+(bb.signLabel||SIGN_NAMES[index+1])+(bb.signlon!=null&&Number.isFinite(degree)?' '+degree.toFixed(1)+'°':'')}:undefined;
      const Board=chartStyle==='south'?VedicSouthChart:chartStyle==='east'?VedicEastChart:VedicNorthChart;
      return <section key={fractal} data-varga-cell={fractal} role="group" aria-label={'D'+fractal+' '+label} className="india-varga-comparison-cell">
        <header><strong>D{fractal}</strong><span>{label}</span></header>
        {chartObj?<Board {...(chartStyle !== 'south' && chartStyle !== 'east' ? {compact:true} : {})} chartObj={chartObj} referenceObjects={referenceObjects} chartnum={fractal} label={label} lagnaRef={fields.indiaLagnaRef}
          degreeDisplayMode={degreeDisplayMode} planetGlyphMode={planetGlyphMode} aspectSourceId={aspectSourceId} aspectParadigm={fields.indiaAspectParadigm}
          overlayPoint={overlayPoint} onPlanetClick={onPlanetClick} ayanamsaLabel={ayanamsaLabel} hsysLabel={hsysLabel} direction={fields.indiaDirection}/>
          :<div className="india-varga-comparison-state"><p role={error?'alert':'status'}>{error||'正在计算 D'+fractal+'…'}</p>
            {error&&<Button type="button" onClick={()=>retry(fractal)} aria-label={'重试 D'+fractal}>重试</Button>}</div>}
      </section>;
    })}
  </div>;
}
