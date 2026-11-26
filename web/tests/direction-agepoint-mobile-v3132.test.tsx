import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroAgePointOriginalPanel} from '../src/direction/AstroAgePointOriginalPanel';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';

const native=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:native}));
const objects=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','North Node','Pars Fortuna','Asc','MC','Desc','IC'].map((id,i)=>({id,lon:10+i}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects}}};
beforeEach(()=>{
 localStorage.clear();native.mockReset().mockImplementation(async(_endpoint,payload)=>({asc:22,kochCusps:[],maxAge:72,
  settings:payload.params,crossings:[],points:[
   {age:0,date:'1990-01-01',apLon:22,sign:'Aries',signlon:22,house:1,cuspCrossing:true,aspects:[]},
   {age:26,date:'2016-01-01',apLon:145,sign:'Leo',signlon:payload.params.apMethod==='equal5'?25:15,house:5,cuspCrossing:false,aspects:[{aspectTo:'Sun',aspect:90,aspectAge:26.4}]},
   {age:27,date:'2017-01-01',apLon:150,sign:'Virgo',signlon:0,house:5,cuspCrossing:false,aspects:[]},
  ]}));
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)'||query==='(max-width: 1023px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机首屏按目标年龄展示数据，可切换年龄、逐年选择和修改推进方式',async()=>{
 const view=render(<TechniqueVisibility.Provider value><AstroAgePointOriginalPanel chart={chart}/></TechniqueVisibility.Provider>);
 let selected=await screen.findByRole('region',{name:'年龄推进点当前结果'});
 expect(within(selected).getByText('2016-01-01')).toBeVisible();
 expect(within(selected).getByText(/26.4岁/)).toBeVisible();
 expect(screen.queryByRole('combobox',{name:'年龄推进点推进方式'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'下一岁'}));
 expect(within(selected).getByText('2017-01-01')).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'年龄推进点逐年表'}));
 const years=screen.getByRole('dialog',{name:'年龄推进点逐年表'});
 fireEvent.click(within(years).getByRole('button',{name:/选择 0 岁/}));
 expect(screen.queryByRole('dialog',{name:'年龄推进点逐年表'})).toBeNull();
 selected=screen.getByRole('region',{name:'年龄推进点当前结果'});
 expect(within(selected).getByText('1990-01-01')).toBeVisible();
 fireEvent.change(screen.getByLabelText('Huber 目标年龄'),{target:{value:'26'}});
 fireEvent.click(screen.getByRole('button',{name:'年龄推进点参数'}));
 const settings=screen.getByRole('dialog',{name:'年龄推进点参数'});
 chooseSelectValue('年龄推进点推进方式','equal5');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 await waitFor(()=>expect(screen.getByRole('region',{name:'年龄推进点当前结果'})).toHaveTextContent('25°'));
 await waitFor(()=>expect(native).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({apMethod:'equal5'})})));
 view.rerender(<TechniqueVisibility.Provider value={false}><AstroAgePointOriginalPanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'年龄推进点逐年表'})).toBeNull();
});

it('缺少本命数据时不显示虚构年龄点',()=>{
 render(<AstroAgePointOriginalPanel/>);
 expect(screen.getByRole('status')).toHaveTextContent(/出生|本命/);
 expect(screen.queryByRole('region',{name:'年龄推进点当前结果'})).toBeNull();
});

it('首次计算年龄推进点时显示骨架，完成后展示结果',async()=>{
 let finish!: (value:unknown)=>void;
 native.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
 render(<AstroAgePointOriginalPanel chart={chart}/>);
 expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算年龄推进点');
 expect(screen.queryByRole('region',{name:'年龄推进点当前结果'})).toBeNull();
 await act(async()=>finish({asc:22,settings:{},crossings:[],points:[
  {age:26,date:'2016-01-01',apLon:145,sign:'Leo',signlon:15,house:5,cuspCrossing:false,aspects:[]},
 ]}));
 expect(await screen.findByRole('region',{name:'年龄推进点当前结果'})).toBeVisible();
 expect(screen.queryByTestId('technique-skeleton')).toBeNull();
});
