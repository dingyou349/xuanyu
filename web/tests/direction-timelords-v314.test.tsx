import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectOption} from './helpers/select';
import {AstroTimeLordsPanel} from '../src/direction/AstroTimeLordsPanel';

const native=vi.hoisted(()=>({invoke:vi.fn(),chart:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>true,invokeUniversalBackendRpc:native.invoke,calculateChartNative:native.chart}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:({chartData}:any)=><div data-testid="time-lord-wheel">{chartData?.name||'本命盘'}</div>}));

const chart={name:'甲',calculationId:'natal-1',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n15',lon:'120e10',hsys:0},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:120}],houses:Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}))}}};
const row=(lord:string,age:number)=>({lord,startAge:age,endAge:age+1,start:`200${age}-01-01 12:00:00`,end:`200${age+1}-01-01 12:00:00`});
function result(method:string){
 if(method==='moondays')return {technique:'timelords',method,kind:'events',currentIndex:-1,rows:[{day:3,arc:30,at:150,afterDays:2.8,date:'1990-01-04 08:00:00'}]};
 if(method==='moving')return {technique:'timelords',method,kind:'events',currentIndex:0,rows:[{age:1.2,point:'Mars',aspect:90,side:'S',at:120,date:'1991-03-01 12:00:00'}]};
 return {technique:'timelords',method,kind:'periods',currentIndex:0,startLord:'Mars',rows:[{...row('Mars',0),children:[row('Moon',0)]},row('Venus',1)]};
}
beforeEach(()=>{localStorage.clear();native.chart.mockReset();native.invoke.mockReset().mockImplementation(async (_:string,request:any)=>result(request.params.method));});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();});

describe('时主轮转 3.14',()=>{
 it('初始目标使用本命时区的今日中午，而此刻按钮使用当前时钟',async()=>{
  vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-10-29T16:15:37Z'));
  const west={...chart,calculationId:'zone-west',params:{...chart.params,zone:'-05:00'}};
  render(<AstroTimeLordsPanel chart={west}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2026/10/29',targetTime:'12:00:00'})})));
  fireEvent.click(screen.getByRole('button',{name:'此刻'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2026/10/29',targetTime:'11:15:37'})})));
 });

 it('展示期表与子段，并按方法传递年长和真实参数',async()=>{
  render(<AstroTimeLordsPanel chart={chart}/>);
  const table=await screen.findByRole('table',{name:'时主轮转期表'});
  expect(table).toHaveTextContent('火星');
  expect(screen.getByRole('table',{name:'时主轮转子段'})).toHaveTextContent('月亮');
  expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',{method:'timelords',params:expect.objectContaining({date:'1990/01/01',lat:'30n15',lon:'120e10',method:'turn',turnStart:'asc',turnOrder:'zodiac',yearType:'solar'})});
  chooseSelectOption('时主轮转方法','匀速点');
  await screen.findByRole('table',{name:'时主轮转事件表'});
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'timelords',params:expect.objectContaining({method:'moving',yearType:'sidereal',rateKind:'condition',movingStart:'Asc'})});
  expect(screen.getByRole('table',{name:'时主轮转事件表'})).toHaveTextContent('火星');
 });
 it('新命盘或方法变化时不显示迟到的旧结果',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>request.params.date==='1990/01/01'
   ?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve(result('turn')));
  const view=render(<AstroTimeLordsPanel chart={chart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  const next={...chart,name:'乙',calculationId:'natal-2',params:{...chart.params,date:'2001/01/01'}};
  view.rerender(<AstroTimeLordsPanel chart={next}/>);
  await screen.findByRole('table',{name:'时主轮转期表'});
  resolveOld({...result('turn'),rows:[row('Saturn',0)]});
  await waitFor(()=>expect(screen.getByRole('table',{name:'时主轮转期表'})).not.toHaveTextContent('土星'));
 });
 it('月亮日点击结果查看该时刻盘，再次点击返回本命盘',async()=>{
  native.chart.mockResolvedValue({name:'月亮日盘',result:{chart:{objects:[{id:'Moon',lon:150}],houses:chart.result.chart.houses}}});
  render(<AstroTimeLordsPanel chart={chart}/>);
  await screen.findByRole('table',{name:'时主轮转期表'});
  chooseSelectOption('时主轮转方法','月亮日');
  const table=await screen.findByRole('table',{name:'时主轮转月亮日'});
  expect(screen.queryByRole('button',{name:'时主轮转时间选择'})).toBeNull();
  expect(screen.queryByRole('button',{name:'时主轮转向前一步'})).toBeNull();
  fireEvent.click(within(table).getByRole('button',{name:'查看第 3 日星盘'}));
  await waitFor(()=>expect(native.chart).toHaveBeenCalledWith(expect.objectContaining({params:expect.objectContaining({date:'1990/01/04',time:'08:00:00',zone:'+08:00'})})));
  expect(await screen.findByText('月亮日盘')).toBeTruthy();
  fireEvent.click(within(table).getByRole('button',{name:'返回本命盘'}));
  expect(screen.getByTestId('time-lord-wheel')).toHaveTextContent('甲');
 });
 it('定位当前期段，但不干扰用户随后手动滚动和选择子段',async()=>{
  native.invoke.mockImplementation(async()=>({...result('turn'),currentIndex:1}));
  vi.spyOn(Element.prototype,'clientHeight','get').mockImplementation(function(this:Element){return this.getAttribute('aria-label')==='期表滚动区'?300:0;});
  vi.spyOn(HTMLElement.prototype,'offsetHeight','get').mockImplementation(function(this:HTMLElement){return this.getAttribute('aria-label')==='期表滚动区'?300:this.tagName==='THEAD'?30:0;});
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
   const top=this.matches('tr[aria-current="true"]')?500:100;
   return {top,bottom:top+300,left:0,right:300,width:300,height:300,x:0,y:top,toJSON:()=>({})};
  });
  render(<AstroTimeLordsPanel chart={chart}/>);
  const box=await screen.findByRole('region',{name:'期表滚动区'});
  await waitFor(()=>expect(box.scrollTop).toBeGreaterThan(0));
  box.scrollTop=5;
  fireEvent.click(within(box).getByRole('button',{name:'火星'}));
  expect(screen.getByRole('table',{name:'时主轮转子段'})).toHaveTextContent('月亮');
  expect(box.scrollTop).toBe(5);
 });
});
