import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroTermDistributionsPanel} from '../src/direction/AstroTermDistributionsPanel';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>true,invokeUniversalBackendRpc:native.invoke}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:90},{id:'Asc',lon:100}]}}};
beforeEach(()=>{
 localStorage.clear();native.invoke.mockReset();
 native.invoke.mockImplementation(async(_cmd,args)=>({
  dist:[{startArc:0,endArc:5,startYears:0,years:5,distributor:args.params.distMethod==='exact'?'Venus':'Jupiter',
   sign:'Aries',startDate:'1990-01-01 12:00:00',endDate:'1995-01-01 12:00:00',participants:['Moon']}],
  distPartners:[{planet:'Moon',aspect:90,side:'S',lon:10.5,startYears:1,years:4,
   startDate:'1991-01-01 12:00:00',endDate:'1995-01-01 12:00:00'}],
  distSettings:{...args.params,releaserLon:100},
 }));
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机先显示分配星期，参数改动后结果更新，伙伴星期可从底部打开',async()=>{
 const view=render(<TechniqueVisibility.Provider value><AstroTermDistributionsPanel chart={chart}/></TechniqueVisibility.Provider>);
 let list=await screen.findByRole('region',{name:'界推运分配星期'});
 expect(within(list).getByText('木星')).toBeVisible();
 expect(within(list).getByText('1995-01-01 12:00:00')).toBeVisible();
 expect(screen.queryByRole('combobox',{name:'界推运时间算法'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'界推运参数'}));
 let settings=screen.getByRole('dialog',{name:'界推运参数'});
 chooseSelectValue('界推运时间算法','exact');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 list=await screen.findByRole('region',{name:'界推运分配星期'});
 await waitFor(()=>expect(within(list).getByText('金星')).toBeVisible());
 await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
  method:'term_distributions',params:expect.objectContaining({distMethod:'exact'})
 })));
 fireEvent.click(screen.getByRole('button',{name:'界推运伙伴星期'}));
 const partners=screen.getByRole('dialog',{name:'界推运伙伴星期'});
 expect(within(partners).getByText('四分·左（10.50°）')).toBeVisible();
 expect(within(partners).getByText('1991-01-01 12:00:00')).toBeVisible();
 fireEvent.click(within(partners).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'界推运参数'}));
 settings=screen.getByRole('dialog',{name:'界推运参数'});
 expect(within(settings).getByRole('combobox',{name:'界推运时间算法'})).toHaveAttribute('data-value','exact');
 view.rerender(<TechniqueVisibility.Provider value={false}><AstroTermDistributionsPanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'界推运参数'})).toBeNull();
 expect(screen.queryByRole('dialog',{name:'界推运参数'})).toBeNull();
});

it('缺少真实本命数据时，手机首屏显示原因',()=>{
 render(<AstroTermDistributionsPanel/>);
 expect(screen.getByRole('status')).toHaveTextContent(/缺少本命上升点|出生/);
 expect(screen.queryByRole('region',{name:'界推运分配星期'})).toBeNull();
});
