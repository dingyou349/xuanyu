import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import fixture from '../../rust/horosa-western/test-data/directed-figures-v3132.json';
import {chooseSelectValue} from './helpers/select';
import {AstroMichonPanel} from '../src/direction/AstroMichonPanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));
const reference=(name:string)=>fixture.cases.find(item=>item.name===name)!.expected;
const params={date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0};
const chart={kind:'astrology',params,result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]},params}};
beforeEach(()=>{
 localStorage.clear();rpc.mockReset().mockImplementation(async(_endpoint,args)=>reference(args.params.mzSwap?'michon_swap':'michon_default'));
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机盘面优先，设置更改同步盘面和完整互动表并保留选择',async()=>{
 render(<AstroMichonPanel chart={chart}/>);
 expect(await screen.findByRole('img',{name:'双黄道图'})).toBeVisible();
 expect(screen.queryByRole('combobox',{name:'双黄道守护'})).toBeNull();
 expect(screen.queryByRole('table',{name:'双黄道叠合'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'双黄道参数'}));
 let settings=screen.getByRole('dialog',{name:'双黄道参数'});
 chooseSelectValue('双黄道守护','swap');
 chooseSelectValue('双黄道互动表','all');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',
  expect.objectContaining({method:'michon',params:expect.objectContaining({mzSwap:1})})));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'双黄道结果'}));
 let details=screen.getByRole('dialog',{name:'双黄道结果'});
 expect(within(details).getByRole('table',{name:'双黄道叠合'})).toBeVisible();
 expect(within(within(details).getByRole('table',{name:'双黄道互动'})).getAllByRole('row')).toHaveLength(67);
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'双黄道参数'}));
 settings=screen.getByRole('dialog',{name:'双黄道参数'});
 expect(within(settings).getByRole('combobox',{name:'双黄道守护'})).toHaveAttribute('data-value','swap');
 expect(within(settings).getByRole('combobox',{name:'双黄道互动表'})).toHaveAttribute('data-value','all');
});

it('手机上没有本命盘时说明缺失且不提供空结果',()=>{
 render(<AstroMichonPanel/>);
 expect(screen.getByText(/需要真实本命盘/)).toBeVisible();
 expect(screen.queryByRole('button',{name:'双黄道结果'})).toBeNull();
});
