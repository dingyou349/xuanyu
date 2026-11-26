import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320},{id:'Asc',lon:15}],houses:[]},lots:[]}};
beforeEach(()=>{
 localStorage.clear();
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
 rpc.mockReset().mockResolvedValue({date:'2026-01-01 12:00:00',chart:{objects:[{id:'Sun',lon:305}],
  aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.125}]}]},lots:[]});
});
afterEach(()=>vi.unstubAllGlobals());

it('手机先显示小限双盘，参数与判读保持选择并使用真实相位',async()=>{
 render(<AstroProfectionOriginalPanel chart={chart}/>);
 expect(await screen.findByRole('img',{name:/小限双盘/})).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'小限法参数'}));
 const settings=screen.getByRole('dialog',{name:'小限法参数'});
 chooseSelectValue('小限相位容许度','2.5');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  method:'profection',params:expect.objectContaining({asporb:2.5})})));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'小限法判读'}));
 const details=screen.getByRole('dialog',{name:'小限法判读'});
 fireEvent.click(within(details).getByRole('tab',{name:'月'}));
 chooseSelectValue('小限起算点','moon');
 expect(within(details).getByRole('tabpanel',{name:/小限摘要/})).toHaveTextContent('当前月小限（自月亮）');
 expect(within(details).getByRole('table',{name:'小限对本命相位'})).toHaveTextContent('0.125');
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'小限法判读'}));
 expect(screen.getByRole('tab',{name:'月'})).toHaveAttribute('aria-selected','true');
 expect(screen.getByRole('combobox',{name:'小限起算点'})).toHaveAttribute('data-value','moon');
});
