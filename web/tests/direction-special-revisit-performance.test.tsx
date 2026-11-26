import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {agepointV313,distributionsV313} from './fixtures/v313-fixtures';
import directed from '../../rust/horosa-western/test-data/directed-figures-v3132.json';
import wheels from '../../rust/horosa-western/test-data/directed-figures-chart-v3132.json';
import minorFixtures from './fixtures/ai-minor-fixtures.json';
import {AstroAgePointOriginalPanel} from '../src/direction/AstroAgePointOriginalPanel';
import {AstroTermDistributionsPanel} from '../src/direction/AstroTermDistributionsPanel';
import {AstroDirectedFiguresPanel} from '../src/direction/AstroDirectedFiguresPanel';
import {AstroMichonPanel} from '../src/direction/AstroMichonPanel';
import {AstroDeclinationOriginalPanel} from '../src/direction/AstroDeclinationOriginalPanel';
import {AstroExtraReturnsOriginalPanel} from '../src/direction/AstroExtraReturnsOriginalPanel';
import {setDirectionCalculationCacheSource} from '../src/direction/directionCalculationCache';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>结果星盘</div>}));

const sourceId='special-revisit';
const age=agepointV313.cases[0],dist=distributionsV313.cases[0];
const ageObjects=age.chart.chart.objects;
const ageChart={calculationId:sourceId,params:age.chart.params,result:{chart:{
 objects:ageObjects.filter(x=>!['Asc','MC','Desc','IC'].includes(x.id)),
 angles:ageObjects.filter(x=>['Asc','MC','Desc','IC'].includes(x.id)),
}}};
const distChart={calculationId:sourceId,params:dist.chart.params,result:{chart:{objects:dist.chart.chart.objects}}};
const params={date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0};
const figureChart={calculationId:sourceId,kind:'astrology',params,
 result:{chart:{objects:wheels.cases[0].objects,houses:wheels.cases[0].houses},params}};
const declination=(minorFixtures as any).cases.jaynesprog;
const declinationChart={calculationId:sourceId,params:declination.chartObj.params,result:{chart:declination.chartObj.chart}};
function fixture(name:string){
 const result=directed.cases.find(c=>c.name===name)!.expected;
 const wheel=wheels.cases.find(c=>c.name===name.replace('_default',''))||wheels.cases[0];
 return {...result,chart:{chart:{objects:wheel.objects,houses:wheel.houses},lots:wheel.lots}};
}
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();
 setDirectionCalculationCacheSource(null);setDirectionCalculationCacheSource(sourceId);
 rpc.mockReset().mockImplementation(async(_endpoint,request)=>{
  if(request.method==='agepoint')return age.agepoint;
  if(request.method==='term_distributions')return dist.result;
  if(request.method==='michon')return directed.cases.find(c=>c.name==='michon_default')!.expected;
  if(request.method==='jaynesprog')return {...declination.result,ageDays:365.2425};
  if(request.method==='planetreturn')return returnResult(request.params.body,'2040-01-01');
  const name=request.method==='bezzafigure'?'bezza':request.method==='jayprofection'?'jay':request.method;
  return fixture(`${name}_default`);
 });
});
afterEach(()=>setDirectionCalculationCacheSource(null));

function returnResult(body:string,date:string){
 return {body,natalLon:123.4,returns:Array.from({length:5},(_,i)=>({which:i+1,found:true,date,time:'12:00:00',jd:2460000+i,passes:[]}))};
}

it('年龄推进点重新进入时复用真实结果',async()=>{
 const first=render(<AstroAgePointOriginalPanel chart={ageChart}/>);
 await screen.findByRole('table');
 first.unmount();
 render(<AstroAgePointOriginalPanel chart={ageChart}/>);
 await screen.findByRole('table');
 expect(rpc).toHaveBeenCalledTimes(1);
});

it('界推运重新进入时复用真实分配表',async()=>{
 const first=render(<AstroTermDistributionsPanel chart={distChart}/>);
 await screen.findByRole('table',{name:'界推运分配表'});
 first.unmount();
 render(<AstroTermDistributionsPanel chart={distChart}/>);
 await screen.findByRole('table',{name:'界推运分配表'});
 expect(rpc).toHaveBeenCalledTimes(1);
});

it.each([
 ['neroman','演进位置'],['bezzafigure','推运图接触'],['jayprofection','周日小限逐年'],
] as const)('%s 重新进入时复用结果星盘和数据表',async(method,table)=>{
 const first=render(<AstroDirectedFiguresPanel method={method} chart={figureChart}/>);
 await screen.findByRole('table',{name:table});
 first.unmount();
 render(<AstroDirectedFiguresPanel method={method} chart={figureChart}/>);
 await screen.findByRole('table',{name:table});
 expect(rpc).toHaveBeenCalledTimes(1);
});

it('双黄道重新进入时复用图表，本命代次改变时重新计算',async()=>{
 const first=render(<AstroMichonPanel chart={figureChart}/>);
 await screen.findByRole('img',{name:'双黄道图'});
 first.unmount();
 const second=render(<AstroMichonPanel chart={figureChart}/>);
 await screen.findByRole('img',{name:'双黄道图'});
 expect(rpc).toHaveBeenCalledTimes(1);
 const next={...figureChart,calculationId:'special-recalculated'};
 setDirectionCalculationCacheSource(next.calculationId);
 second.rerender(<AstroMichonPanel chart={next}/>);
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
});

it('赤纬推运重新进入时复用结果，主动确定时重新计算',async()=>{
 const first=render(<AstroDeclinationOriginalPanel chart={declinationChart}/>);
 await screen.findByRole('table',{name:'推运赤纬'});
 first.unmount();
 render(<AstroDeclinationOriginalPanel chart={declinationChart}/>);
 await screen.findByRole('table',{name:'推运赤纬'});
 expect(rpc).toHaveBeenCalledTimes(1);
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
});

it('赤纬推运刷新 AI 结果后重新进入使用最新结果',async()=>{
 const first=render(<AstroDeclinationOriginalPanel chart={declinationChart}/>);
 await screen.findByRole('table',{name:'推运赤纬'});
 rpc.mockResolvedValue({...declination.result,ageDays:730.485});
 const detail={module:'jaynesprog',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 await waitFor(()=>expect(detail.snapshotText).toContain('赤纬推运'));
 first.unmount();
 render(<AstroDeclinationOriginalPanel chart={declinationChart}/>);
 await screen.findByText(/2\.00 岁/);
 expect(rpc).toHaveBeenCalledTimes(2);
});

it('多重回归重新进入时复用三个星体的结果',async()=>{
 const first=render(<AstroExtraReturnsOriginalPanel chart={figureChart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',figureChart)).toBeTruthy());
 expect(rpc).toHaveBeenCalledTimes(3);
 first.unmount();
 render(<AstroExtraReturnsOriginalPanel chart={figureChart}/>);
 expect(await screen.findByLabelText('多重回归结果')).toHaveTextContent('2040-01-01');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',figureChart)).toBeTruthy());
 expect(rpc).toHaveBeenCalledTimes(3);
});

it('多重回归刷新 AI 结果后重新进入使用最新返照',async()=>{
 const first=render(<AstroExtraReturnsOriginalPanel chart={figureChart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',figureChart)).toBeTruthy());
 rpc.mockImplementation(async(_endpoint,request)=>returnResult(request.params.body,'2045-01-01'));
 const detail={module:'extrareturns',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 await waitFor(()=>expect(detail.snapshotText).toContain('2045-01-01'));
 first.unmount();
 render(<AstroExtraReturnsOriginalPanel chart={figureChart}/>);
 expect(await screen.findByLabelText('多重回归结果')).toHaveTextContent('2045-01-01');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('extrareturns',figureChart)).toBeTruthy());
 expect(rpc).toHaveBeenCalledTimes(6);
});
