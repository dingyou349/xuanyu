import React,{useState} from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectOption} from './helpers/select';
import {SwissEphemerisPanel} from '../src/direction/AstroSwissOriginalPanels';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';

const native=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:native}));
vi.mock('../src/direction/AstroSwissEventTimelinePanel',()=>({SwissEphemerisEvents:()=>{
 const [open,setOpen]=useState(false);return <label><input type="checkbox" checked={open} onChange={e=>setOpen(e.target.checked)}/>计算星历事件</label>;
}}));
vi.mock('../src/direction/AstroSwissObservationPanel',()=>({SwissObservationsPanel:()=> <p>观测数据</p>}));
vi.mock('../src/direction/AstroOriginalCyclesAuditPanel',()=>({AstroOriginalCyclesAuditPanel:()=> <p>慢星周期</p>}));
vi.mock('../src/direction/AstroOriginalDerivedPanel',()=>({AstroOriginalDerivedPanel:()=> <p>派生盘</p>}));
beforeEach(()=>{
 native.mockReset().mockImplementation(async(_name,payload)=>({year:payload.params.year,month:payload.params.month,
  rows:[{date:`${payload.params.year}-${String(payload.params.month).padStart(2,'0')}-01`,positions:[{id:'Sun',lon:15,sign:'Aries',signlon:15,speed:1}]}]}));
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)'||query==='(max-width: 1023px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机月表首屏显示真实数据，参数和扩展面板保持各自状态',async()=>{
 const page=render(<TechniqueVisibility.Provider value><SwissEphemerisPanel chartParams={{zone:'+08:00'}}/></TechniqueVisibility.Provider>);
 expect(await screen.findByRole('table',{name:'瑞士星历抽样日期表'})).toBeVisible();
 expect(screen.getByLabelText('星历年份')).not.toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'月表参数'}));
 const settings=screen.getByRole('dialog',{name:'月表参数'});
 fireEvent.change(within(settings).getByLabelText('星历年份'),{target:{value:'2024'}});
 chooseSelectOption('星历月份','4月');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 await waitFor(()=>expect(screen.getByRole('table',{name:'瑞士星历抽样日期表'})).toHaveTextContent('2024-04-01'));
 expect(native).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({year:2024,month:4})}));
 fireEvent.click(screen.getByRole('button',{name:'月表扩展'}));
 let extras=screen.getByRole('dialog',{name:'月表扩展'});
 fireEvent.click(within(extras).getByRole('checkbox',{name:'计算星历事件'}));
 fireEvent.click(within(extras).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'月表扩展'}));
 extras=screen.getByRole('dialog',{name:'月表扩展'});
 expect(within(extras).getByRole('checkbox',{name:'计算星历事件'})).toBeChecked();
 page.rerender(<TechniqueVisibility.Provider value><SwissEphemerisPanel chartParams={{zone:'+08:00'}} active={false}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'月表参数'})).toBeNull();
});

it('首次计算月表时显示骨架，结果返回后显示表格',async()=>{
 let finish!: (value:unknown)=>void;
 native.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
 render(<SwissEphemerisPanel chartParams={{zone:'+08:00'}}/>);
 expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算星历月表');
 expect(screen.queryByRole('table',{name:'瑞士星历抽样日期表'})).toBeNull();
 await act(async()=>finish({year:2026,month:11,rows:[{date:'2026-11-01',positions:[{id:'Sun',lon:15}]}]}));
 expect(await screen.findByRole('table',{name:'瑞士星历抽样日期表'})).toBeVisible();
 expect(screen.queryByTestId('technique-skeleton')).toBeNull();
});
