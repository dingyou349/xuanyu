import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {AstroOriginalDerivedPanel} from '../src/direction/AstroOriginalDerivedPanel';
import {DISPLAY_CENTER_HOURS,writeChartDisplay} from '../src/renderers/astroSettings/chartDisplayStore';

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:native.invoke}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:({settings}:any)=><output data-testid="derived-wheel-settings">{JSON.stringify(settings||{})}</output>}));

const birth={date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39N54',lon:'116E24',hsys:3};
const chart=(settings:Record<string,unknown>)=>({kind:'astrology',params:{...birth,...settings},
 result:{chart:{objects:[{id:'Sun',lon:280}]}}});
beforeEach(()=>{native.invoke.mockReset();native.invoke.mockResolvedValue({});});

describe('派生盘继承本命古典参数',()=>{
 it('派生盘随共享显示选项切换时主星、星体和相位，不重复请求',async()=>{
  localStorage.removeItem('horosa.astro.chartDisplay');
  native.invoke.mockResolvedValue({positions:[],chart:{chart:{objects:[{id:'Sun',lon:280}],houses:[{id:'House1',lon:0}]}}});
  render(<AstroOriginalDerivedPanel chart={chart({})} initialMethod="harmonic"/>);
  const wheel=await screen.findByTestId('derived-wheel-settings');
  const calls=native.invoke.mock.calls.length;
  act(()=>writeChartDisplay([DISPLAY_CENTER_HOURS]));
  await waitFor(()=>expect(JSON.parse(wheel.textContent||'{}')).toMatchObject({
   showCenterHours:true,showPlanets:false,showAspectLines:false
  }));
  expect(native.invoke).toHaveBeenCalledTimes(calls);
  act(()=>writeChartDisplay([1,2]));
  await waitFor(()=>expect(JSON.parse(wheel.textContent||'{}')).toMatchObject({
   showCenterHours:false,showPlanets:true,showAspectLines:true
  }));
  localStorage.removeItem('horosa.astro.chartDisplay');
 });
 it.each(['harmonic','draconic','relocation'] as const)('%s 首次计算使用随盘映点及恒星设置',async method=>{
  const source=chart({options:{antisciaOrb:3,fixedStarOrb:5,fixedStarOrbMode:'byMagnitude',termsVariant:1,triplicity:'Ptolemaic'}});
  render(<AstroOriginalDerivedPanel chart={source} initialMethod={method}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',{
   method,params:expect.objectContaining({antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude',termsVariant:1,triplicity:'Ptolemaic'})
  }));
  expect(screen.getByLabelText('派生盘映点容许度')).toHaveValue(3);
  expect(screen.getByLabelText('派生盘恒星星等轨档')).toHaveValue('byMagnitude');
 });
 it('换盘后首个请求使用新盘设置，用户编辑仅覆盖当前盘',async()=>{
  const source=chart({antisciaOrb:0.5,starOrb:2,starOrbMode:'school'});
  const view=render(<AstroOriginalDerivedPanel chart={source} initialMethod="harmonic"/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'harmonic',params:expect.objectContaining({antisciaOrb:0.5,starOrb:2,starOrbMode:'flat'})}));
  fireEvent.change(screen.getByLabelText('派生盘映点容许度'),{target:{value:'1.5'}});
  fireEvent.change(screen.getByLabelText('派生盘恒星容许度'),{target:{value:'3'}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'harmonic',params:expect.objectContaining({antisciaOrb:1.5,starOrb:3})}));
  native.invoke.mockClear();
  const next=chart({options:{antisciaOrb:2,starOrb:5,starOrbMode:'byMagnitude'}});
  view.rerender(<AstroOriginalDerivedPanel chart={next} initialMethod="harmonic"/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  for(const [,args] of native.invoke.mock.calls){
   expect(args.params).toMatchObject({antisciaOrb:2,starOrb:5,starOrbMode:'byMagnitude'});
  }
  expect(screen.getByLabelText('派生盘映点容许度')).toHaveValue(2);
  expect(screen.getByLabelText('派生盘恒星星等轨档')).toHaveValue('byMagnitude');
 });
 it('留驻方式继承随盘设置，修改后重算且换盘首个请求恢复新盘设置',async()=>{
  const source=chart({options:{stationMarking:'exactWindow'}});
  const view=render(<AstroOriginalDerivedPanel chart={source} initialMethod="harmonic"/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'harmonic',params:expect.objectContaining({stationMarking:'exactWindow'})}));
  expect(screen.getByLabelText('派生盘留驻判定')).toHaveValue('exactWindow');
  fireEvent.change(screen.getByLabelText('派生盘留驻判定'),{target:{value:'distance'}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'harmonic',params:expect.objectContaining({stationMarking:'distance'})}));
  native.invoke.mockClear();
  const next=chart({stationMarking:'relSpeed',options:{stationMarking:'absSpeed'}});
  view.rerender(<AstroOriginalDerivedPanel chart={next} initialMethod="harmonic"/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  for(const [,args] of native.invoke.mock.calls)expect(args.params.stationMarking).toBe('relSpeed');
  expect(screen.getByLabelText('派生盘留驻判定')).toHaveValue('relSpeed');
 });
});
