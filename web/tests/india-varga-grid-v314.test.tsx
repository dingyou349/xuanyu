import React,{useState} from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import modules from './fixtures/module-results.json';
import {chooseSelectOption} from './helpers/select';
import {createIndiaChartRequestCache} from '../src/platform/india/indiaChartRequests';
import {indiaTableSettingsStore} from '../src/platform/india/indiaTableSettings';
import {saveIndiaVargaSet} from '../src/platform/india/indiaVargaSet';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';
import {buildAiExportDocument} from '../src/platform/aiExport';
const {calculate}=vi.hoisted(()=>({calculate:vi.fn()}));
vi.mock('../src/api',()=>({publicApi:calculate}));
vi.mock('../src/renderers/vedic/VedicDashaDeck',()=>({VedicDashaDeck:({chartObj,currentVarga}:any)=><output aria-label="右栏分盘">{currentVarga}:{chartObj?.params?.chartnum}</output>}));
vi.mock('../src/renderers/vedic/VedicSouthChart',()=>({VedicSouthChart:(p:any)=><output aria-label={'南印 D'+p.chartnum}>{p.chartObj.chart.objects.find((x:any)=>x.id==='Sun')?.lon}</output>}));
vi.mock('../src/renderers/vedic/VedicNorthChart',()=>({VedicNorthChart:(p:any)=><output aria-label={'北印 D'+p.chartnum}>{p.chartObj.chart.objects.find((x:any)=>x.id==='Sun')?.lon}</output>}));
vi.mock('../src/renderers/vedic/VedicEastChart',()=>({VedicEastChart:(p:any)=><output aria-label={'东印 D'+p.chartnum}>{p.chartObj.chart.objects.find((x:any)=>x.id==='Sun')?.lon}</output>}));
import {VedicStudio} from '../src/renderers/vedic/VedicStudio';
const params={date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,gender:'male',hsys:0,indiaHsys:0,indiaAyanamsa:'lahiri',indiaNodeType:'mean',chartnum:1};
function response(p:any){const r=structuredClone((modules as any).india);r.params={...r.params,chartnum:Number(p.chartnum),birth:p.date+' '+p.time,ayanamsa:p.indiaAyanamsa,nodeType:p.indiaNodeType,hsys:p.indiaHsys??p.hsys};// Transport sentinels exercise routing/races; native numerical parity is checked separately.
 r.chart.objects=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Asc','MC'].map((id,i)=>({id,lon:13.125+Number(p.chartnum)+i,signlon:13.125,sign:'Aries',house:'House1',type:'Planet'}));r.chart.houses=Array.from({length:12},(_,i)=>({id:'House'+(i+1),lon:i*30,signlon:0,sign:'Aries'}));return{kind:'india',name:'四格合成盘',params:{...p},result:r};}
function Harness({initial=1,onRequest=()=>{}}:{initial?:number;onRequest?:(p:any)=>void}){
 const [cache]=useState(createIndiaChartRequestCache),[chart,setChart]=useState(()=>response({...params,chartnum:initial}));
 return <VedicStudio chart={chart} indiaChartRequests={cache} onRecalculate={p=>{onRequest(p);void cache.load(p,chart.name).then(setChart);}}/>;
}
const quad=()=>chooseSelectOption('分盘框','并列(2x2)');
const check=(n:number)=>screen.getByRole('checkbox',{name:new RegExp('^D'+n+' ·')});
beforeEach(()=>{localStorage.clear();indiaTableSettingsStore.reset();__resetTechniqueSnapshots();calculate.mockReset();calculate.mockImplementation(async(_url:any,_verb:any,body:any)=>response(body.params));});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
describe('India native varga set',()=>{
 it('enables the existing control and displays four independent native charts',async()=>{
  render(<Harness/>);expect(screen.getByRole('combobox',{name:'分盘框'})).not.toHaveAttribute('aria-disabled','true');quad();
  for(const n of [1,9,10,12])await waitFor(()=>expect(screen.getByLabelText('南印 D'+n)).toHaveTextContent(String(13.125+n)));
  expect(screen.getByRole('group',{name:'并列分盘'}).querySelectorAll('[data-varga-cell]')).toHaveLength(4);
  expect(calculate.mock.calls.map(c=>c[2].params.chartnum)).toEqual([9,10,12]);
  expect(screen.getByLabelText('右栏分盘')).toHaveTextContent('Natal:1');
 });
 it('reuses computed cells when the chart style changes',async()=>{
  render(<Harness/>);quad();await screen.findByLabelText('南印 D12');const calls=calculate.mock.calls.length;
  fireEvent.click(screen.getByRole('radio',{name:'东印'}));
  for(const n of [1,9,10,12])expect(screen.getByLabelText('东印 D'+n)).toHaveTextContent(String(13.125+n));
  expect(calculate).toHaveBeenCalledTimes(calls);
 });
 it('uses the first selection for analysis and AI and restores the previous single chart',async()=>{
  const onRequest=vi.fn();render(<Harness initial={7} onRequest={onRequest}/>);quad();await screen.findByLabelText('南印 D12');
  expect(screen.getByLabelText('右栏分盘')).toHaveTextContent('Natal:1');
  fireEvent.click(screen.getByText(/选择分盘/));expect(check(20)).toHaveAttribute('aria-disabled','true');fireEvent.click(check(1));
  await waitFor(()=>expect(screen.getByLabelText('右栏分盘')).toHaveTextContent('D9:9'));
  fireEvent.click(check(20));await screen.findByLabelText('南印 D20');
  expect(check(2)).toHaveAttribute('aria-disabled','true');expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({chartnum:9}));
  const current=response(onRequest.mock.calls.at(-1)![0]);expect(resolveTechniqueSnapshotForChart('indiachart_current',current as any)?.meta?.chartnum).toBe(9);
  const stored=localStorage.getItem('horosa.india.varga-set.v1')!;expect(stored).not.toMatch(/1990|latitude|longitude|birth|objects/);
  expect(JSON.parse(stored).values.fractals).toEqual([9,10,12,20]);
  chooseSelectOption('分盘框','单盘');await waitFor(()=>expect(screen.getByLabelText('南印 D7')).toBeInTheDocument());
  expect(screen.getByLabelText('右栏分盘')).toHaveTextContent('D7:7');expect(screen.queryByRole('group',{name:'并列分盘'})).toBeNull();
 });
 it('preserves successful cells and retries only a failed varga',async()=>{
  let failed=true;calculate.mockImplementation(async(_u:any,_m:any,b:any)=>{if(b.params.chartnum===10&&failed)throw Error('独立 D10 暂不可用');return response(b.params);});
  render(<Harness/>);quad();await screen.findByLabelText('南印 D12');
  const failedCell=screen.getByRole('group',{name:'D10 事业'});expect(within(failedCell).getByRole('alert')).toHaveTextContent('独立 D10 暂不可用');
  const before=calculate.mock.calls.length;failed=false;fireEvent.click(within(failedCell).getByRole('button',{name:'重试 D10'}));
  await screen.findByLabelText('南印 D10');expect(calculate).toHaveBeenCalledTimes(before+1);
 });
 it('ignores late responses after hiding and changing the source',async()=>{
  let release!:(c:any)=>void;calculate.mockImplementationOnce(()=>new Promise(r=>{release=r;}));
  const cache=createIndiaChartRequestCache(),source=response(params),recalculate=vi.fn();
  const view=render(<TechniqueVisibility.Provider value={true}><VedicStudio chart={source} indiaChartRequests={cache} onRecalculate={recalculate}/></TechniqueVisibility.Provider>);quad();
  await waitFor(()=>expect(calculate).toHaveBeenCalledTimes(1));
  view.rerender(<TechniqueVisibility.Provider value={false}><VedicStudio chart={source} indiaChartRequests={cache} onRecalculate={recalculate}/></TechniqueVisibility.Provider>);
  expect(calculate.mock.calls[0][3].aborted).toBe(true);
  await act(async()=>{release(response({...params,chartnum:9}));});expect(calculate).toHaveBeenCalledTimes(1);
  const next=response({...params,date:'2000-01-01'});
  view.rerender(<TechniqueVisibility.Provider value={true}><VedicStudio chart={next} indiaChartRequests={cache} onRecalculate={recalculate}/></TechniqueVisibility.Provider>);
  await screen.findByLabelText('南印 D12');expect(calculate.mock.calls.slice(1).every(c=>c[2].params.date==='2000-01-01')).toBe(true);
 });
 it('does not export the previous single chart while the first selected chart is pending',async()=>{
  const source=response({...params,chartnum:7});render(<VedicStudio chart={source} onRecalculate={vi.fn()}/>);
  expect(buildAiExportDocument({kind:'india',chart:source as any}).hasSnapshot).toBe(true);
  quad();await screen.findByLabelText('南印 D12');
  expect(screen.queryByLabelText('右栏分盘')).toBeNull();expect(screen.getByText('D1 判读正在计算…')).toBeInTheDocument();
  expect(buildAiExportDocument({kind:'india',chart:source as any}).hasSnapshot).toBe(false);
 });
 it('returns to the selected special stage when the grid closes',async()=>{
  render(<Harness/>);chooseSelectOption('中栏盘面','全吉盘 SBC(28 宿方阵)');
  expect(screen.getByRole('group',{name:'全吉盘 SBC'})).toBeInTheDocument();quad();await screen.findByLabelText('南印 D12');
  expect(screen.queryByRole('group',{name:'全吉盘 SBC'})).toBeNull();chooseSelectOption('分盘框','单盘');
  expect(screen.getByRole('group',{name:'全吉盘 SBC'})).toBeInTheDocument();
 });
 it('restores the default selection after the last varga is removed',async()=>{
  render(<Harness/>);quad();await screen.findByLabelText('南印 D12');fireEvent.click(screen.getByText(/选择分盘/));
  for(const n of [1,9,10,12]){fireEvent.click(check(n));await waitFor(()=>expect(calculate).toHaveBeenCalled());}
  await waitFor(()=>expect(JSON.parse(localStorage.getItem('horosa.india.varga-set.v1')!).values.fractals).toEqual([1,9,10,12]));
  expect(screen.getByRole('group',{name:'并列分盘'}).querySelectorAll('[data-varga-cell]')).toHaveLength(4);
 });
 it('updates the primary chart after preferences are restored outside the current sidebar',async()=>{
  const onRequest=vi.fn();render(<Harness onRequest={onRequest}/>);quad();await screen.findByLabelText('南印 D12');
  act(()=>{saveIndiaVargaSet([12,1]);});
  await waitFor(()=>expect(screen.getByLabelText('右栏分盘')).toHaveTextContent('D12:12'));
  expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({chartnum:12}));
 });
 it('rejects a response for a different varga and continues the remaining cells',async()=>{
  calculate.mockImplementation(async(_u:any,_m:any,b:any)=>response({...b.params,chartnum:b.params.chartnum===9?1:b.params.chartnum}));
  render(<Harness/>);quad();await screen.findByLabelText('南印 D12');
  expect(within(screen.getByRole('group',{name:'D9 合作'})).getByRole('alert')).toHaveTextContent('分盘');
  expect(screen.queryByLabelText('南印 D9')).toBeNull();expect(screen.getByLabelText('南印 D10')).toBeInTheDocument();
 });
});
