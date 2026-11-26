import React,{useState} from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroReturnTimelineOriginalPanel} from '../src/direction/AstroReturnTimelineOriginalPanel';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'}};
function Supplement(){const [count,setCount]=useState(5);return <label>行星返照次数<input aria-label="行星返照次数" value={count} onChange={e=>setCount(Number(e.target.value))}/></label>;}
beforeEach(()=>{
 rpc.mockReset().mockImplementation(async(_endpoint,args)=>({rows:Array.from({length:args.params.count},(_,i)=>{
  const year=args.params.startYear+i;return {year,solarReturn:{datetime:`${year}-01-01 10:00:00`},lunarReturn:{datetime:`${year}-01-15 10:00:00`},solarAsc:{id:'Asc',lon:7.23},lunarAsc:{id:'Asc',lon:52.83}};
 })}));
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)'||query==='(max-width: 1023px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机先显示日月返照，区间与其他行星返照放入各自面板且保留状态',async()=>{
 const page=render(<TechniqueVisibility.Provider value><AstroReturnTimelineOriginalPanel chart={chart} supplement={<Supplement/>}/></TechniqueVisibility.Provider>);
 expect(await screen.findByRole('region',{name:'逐年返照结果'})).toBeVisible();
 expect(screen.getByLabelText('回归轴起始年')).not.toBeVisible();
 expect(screen.getByLabelText('行星返照次数')).not.toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'回归轴参数'}));
 const settings=screen.getByRole('dialog',{name:'回归轴参数'});
 fireEvent.change(within(settings).getByLabelText('回归轴起始年'),{target:{value:'2024'}});
 fireEvent.change(within(settings).getByLabelText('回归轴年数'),{target:{value:'2'}});
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 await waitFor(()=>expect(screen.getByRole('region',{name:'逐年返照结果'})).toHaveTextContent('2024-01-15 10:00:00'));
 expect(screen.getByRole('region',{name:'逐年返照结果'}).querySelectorAll('article')).toHaveLength(2);
 fireEvent.click(screen.getByRole('button',{name:'回归轴其他返照'}));
 let extras=screen.getByRole('dialog',{name:'回归轴其他返照'});
 fireEvent.change(within(extras).getByLabelText('行星返照次数'),{target:{value:'3'}});
 fireEvent.click(within(extras).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'回归轴其他返照'}));
 extras=screen.getByRole('dialog',{name:'回归轴其他返照'});
 expect(within(extras).getByLabelText('行星返照次数')).toHaveValue('3');
 page.rerender(<TechniqueVisibility.Provider value={false}><AstroReturnTimelineOriginalPanel chart={chart} supplement={<Supplement/>}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'回归轴参数'})).toBeNull();
});
