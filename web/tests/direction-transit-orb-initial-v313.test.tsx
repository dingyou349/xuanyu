import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';
import {classicalGlobalValue,setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[{id:'Sun',lon:10},{id:'Moon',lon:70}];
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects,houses},lots:[]}};
beforeEach(()=>{
 localStorage.clear();setClassicalChartGlobal('transitOrb',1);
 rpc.mockReset().mockResolvedValue({ageYears:36,chart:{objects,aspects:[]},natalChart:{chart:{objects,houses}},rateKey:'persian',direction:'direct'});
});
afterEach(()=>setClassicalChartGlobal('transitOrb',1));

it('四档共享初值可选择持久化，新开的波斯向运按所选值请求',async()=>{
 const settings=render(<ChartDisplayOptions/>);
 const group=screen.getByRole('radiogroup',{name:'行运相位容许度（推运族初值）'});
 for(const value of [1,2,3,5]){
  fireEvent.click(within(group).getByRole('radio',{name:`${value}°`}));
  expect(classicalGlobalValue('transitOrb')).toBe(value);
  const panel=render(<AstroPersianOriginalPanel chart={chart}/>);
  expect(screen.getByLabelText('波斯向运容许度')).toHaveValue(value);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'persianchart',params:expect.objectContaining({asporb:value})})));
  panel.unmount();
 }
 settings.unmount();render(<ChartDisplayOptions/>);
 expect(within(screen.getByRole('radiogroup',{name:'行运相位容许度（推运族初值）'})).getByRole('radio',{name:'5°'})).toBeChecked();
});

it('全局初值变化不覆盖已打开的波斯向运容许度',async()=>{
 render(<><ChartDisplayOptions/><AstroPersianOriginalPanel chart={chart}/></>);
 const input=screen.getByLabelText('波斯向运容许度');fireEvent.change(input,{target:{value:'2.5'}});
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:2.5})})));
 fireEvent.click(within(screen.getByRole('radiogroup',{name:'行运相位容许度（推运族初值）'})).getByRole('radio',{name:'5°'}));
 expect(input).toHaveValue(2.5);
 expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:2.5})}));
});

it('已存非档位值时设置不假装选中 1 度，新面板仍使用保存的值',async()=>{
 setClassicalChartGlobal('transitOrb',4);
 render(<><ChartDisplayOptions/><AstroPersianOriginalPanel chart={chart}/></>);
 const group=screen.getByRole('radiogroup',{name:'行运相位容许度（推运族初值）'});
 expect(within(group).getAllByRole('radio').every(input=>!(input as HTMLInputElement).checked)).toBe(true);
 expect(screen.getByLabelText('波斯向运容许度')).toHaveValue(4);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:4})})));
});

it.each([0,-1])('无效全局初值 %s 在新开的波斯向运回退 1 度',async value=>{
 setClassicalChartGlobal('transitOrb',value);
 render(<AstroPersianOriginalPanel chart={chart}/>);
 expect(screen.getByLabelText('波斯向运容许度')).toHaveValue(1);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:1})})));
});

it('小限支持 5 度初值及手动选择并提交 5 度',async()=>{
 setClassicalChartGlobal('transitOrb',5);const panel=render(<AstroProfectionOriginalPanel chart={chart}/>);
 expect(screen.getByRole('combobox',{name:'小限相位容许度'})).toHaveAttribute('data-value','5');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'profection',params:expect.objectContaining({asporb:5})})));
 panel.unmount();setClassicalChartGlobal('transitOrb',1);render(<AstroProfectionOriginalPanel chart={chart}/>);
 chooseSelectValue('小限相位容许度','5');
 expect(screen.getByRole('combobox',{name:'小限相位容许度'})).toHaveAttribute('data-value','5');
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'profection',params:expect.objectContaining({asporb:5})})));
});
