import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/original/astro/primaryDirChartPersist',()=>({savePrimaryDirChartSnapshotFor:vi.fn()}));
vi.mock('../src/direction/AstroReturnComparisonWheel',async(importOriginal)=>{
 const original=await importOriginal<typeof import('../src/direction/AstroReturnComparisonWheel')>();
 return {...original,AstroReturnComparisonWheel:()=> <div role="img" aria-label="主限法双盘"/>};
});
const objects=[{id:'Asc',lon:10},{id:'Sun',lon:90}];
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 chart:{objects,houses},predictives:{primaryDirection:[]}};
const result={arc:1,date:'1990-01-02 12:00:00',chart:{objects,houses}};
beforeEach(()=>{
 sessionStorage.clear();localStorage.clear();rpc.mockReset().mockResolvedValue(result);
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机首屏显示双盘，参数和资料面板保留交互与状态',async()=>{
 const view=render(<TechniqueVisibility.Provider value><PrimaryDateChartPanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(await screen.findByRole('img',{name:'主限法双盘'})).toBeVisible();
 expect(screen.queryByRole('combobox',{name:'主限盘宫制'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'主限法盘参数'}));
 let settings=screen.getByRole('dialog',{name:'主限法盘参数'});
 fireEvent.click(within(settings).getByRole('button',{name:'主限盘向后一步'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  params:expect.objectContaining({datetime:'1990-01-02 12:04:00'})
 })));
 chooseSelectValue('主限盘宫制','wholesign');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  params:expect.objectContaining({pdFrame:'wholesign'})
 })));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'主限法盘资料'}));
 const details=screen.getByRole('dialog',{name:'主限法盘资料'});
 expect(within(details).getByRole('table',{name:'主限法盘当前状态'})).toHaveTextContent('Whole Sign');
 expect(within(details).getByText('查看星体位置')).toBeVisible();
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'主限法盘参数'}));
 settings=screen.getByRole('dialog',{name:'主限法盘参数'});
 expect(within(settings).getByRole('combobox',{name:'主限盘宫制'})).toHaveAttribute('data-value','wholesign');
 view.rerender(<TechniqueVisibility.Provider value={false}><PrimaryDateChartPanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'主限法盘参数'})).toBeNull();
 expect(screen.queryByRole('dialog',{name:'主限法盘参数'})).toBeNull();
});
