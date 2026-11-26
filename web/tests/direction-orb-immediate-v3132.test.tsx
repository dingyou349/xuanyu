import {waitForReturnView,changeReturnView} from './helpers/returnV3132';
import React from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';
import {AstroSolarArcOriginalPanel} from '../src/direction/AstroSolarArcOriginalPanel';
import {AstroPlanetaryArcNativePanel} from '../src/direction/AstroPlanetaryArcNativePanel';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {chooseSelectValue} from './helpers/select';
import {DIRECTED_FIGURES_SETTINGS_EVENT} from '../src/direction/directedFigureSettings';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=> <div>single wheel</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>comparison wheel</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const natal:any={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320}],houses:[]}}};
const result={date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},
 chart:{objects:[{id:'Sun',lon:281}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:60,delta:0.125}]}]},
 dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},
 dirChart:{chart:{objects:[{id:'Sun',lon:281}],houses:[]},lots:[]}};
beforeEach(()=>{localStorage.clear();sessionStorage.clear();__resetTechniqueSnapshots();rpc.mockReset().mockResolvedValue(result);});
afterEach(()=>__resetTechniqueSnapshots());

it('流年容许度立即重算并更新 AI 快照，并采用当前编辑的地点',async()=>{
 render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',natal)?.content).toContain('相位容许度：1'));
 fireEvent.change(screen.getByLabelText('流年纬度度数'),{target:{value:'35'}});
 fireEvent.change(screen.getByLabelText('流年经度度数'),{target:{value:'139'}});
 rpc.mockClear();
 chooseSelectValue('流年相位容许度','3');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  method:'transits',params:expect.objectContaining({asporb:3,dirLat:'35n00',dirLon:'139e00'})})));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',natal)?.content).toContain('相位容许度：3'));
 expect(screen.getByLabelText('流年纬度度数')).toHaveValue(35);
 fireEvent.click(screen.getByRole('button',{name:'提交流年设置'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  params:expect.objectContaining({asporb:3,dirLat:'35n00',dirLon:'139e00'})})));
});

it.each(['solar','lunar'] as const)('%s 返照容许度立即重算并更新 AI 快照，并采用当前编辑的地点',async type=>{
 render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal} chartParams={natal.params}/>);
 const key=type==='solar'?'solarreturn':'lunarreturn';
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart(key,natal)?.content).toContain('相位容许度：1'));
 fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
 fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:'40n43'}});
 fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:'74w00'}});
 rpc.mockClear();
 chooseSelectValue('返照相位容许度','3');
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(1));
 const request=rpc.mock.calls[0][1];
 expect(request.method).toBe('solar_lunar_return');
 expect(request.params.asporb).toBe(3);
 expect(request.params.returnLat).toBe('40n43');
 expect(request.params.returnLon).toBe('74w00');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart(key,natal)?.content).toContain('相位容许度：3'));
 expect(screen.getByLabelText('返照地点纬度')).toHaveValue('40n43');
 fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  params:expect.objectContaining({asporb:3,returnLat:'40n43',returnLon:'74w00'})})));
});


it.each([
 {name:'小限',method:'profection',orb:'小限相位容许度',node:'小限交点逆移',panel:()=> <AstroProfectionOriginalPanel chart={natal} chartParams={natal.params}/>},
 {name:'太阳弧',method:'solar_arc',orb:'太阳弧相位容许度',node:'太阳弧交点逆移',panel:()=> <AstroSolarArcOriginalPanel chart={natal} chartParams={natal.params}/>},
 {name:'行星弧',method:'planetary_arc',orb:'相位容许度',node:'交点逆旋',panel:()=> <AstroPlanetaryArcNativePanel chart={natal} chartParams={natal.params}/>},
])('$name 容许度和交点逆移各自即时重算',async ({method,orb,node,panel})=>{
 render(panel());
 await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method})));
 rpc.mockClear();
 chooseSelectValue(orb,'3');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  method,params:expect.objectContaining({asporb:3,nodeRetrograde:false})})));
 rpc.mockClear();
 const changed=vi.fn();
 window.addEventListener(DIRECTED_FIGURES_SETTINGS_EVENT,changed);
 try{
  chooseSelectValue(node,'true');
  expect(changed).toHaveBeenCalledTimes(1);
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')||'{}').values.nodeRetrograde).toBe(true);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method,params:expect.objectContaining({asporb:3,nodeRetrograde:true})})));
  if(method==='profection'){
   changed.mockClear();
   chooseSelectValue('小限起算点','moon');
   expect(changed).toHaveBeenCalledTimes(1);
   expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')||'{}').values.profStart).toBe('moon');
   changed.mockClear();
   fireEvent.click(screen.getByRole('tab',{name:'月'}));
   expect(changed).toHaveBeenCalledTimes(1);
   expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')||'{}').values.profGrain).toBe('m');
  }
 }finally{window.removeEventListener(DIRECTED_FIGURES_SETTINGS_EVENT,changed);}
});


it.each([
 {method:'profection',orb:'小限相位容许度',panel:(chart:any)=> <AstroProfectionOriginalPanel chart={chart} chartParams={chart.params}/>},
 {method:'solar_arc',orb:'太阳弧相位容许度',panel:(chart:any)=> <AstroSolarArcOriginalPanel chart={chart} chartParams={chart.params}/>},
 {method:'planetary_arc',orb:'相位容许度',panel:(chart:any)=> <AstroPlanetaryArcNativePanel chart={chart} chartParams={chart.params}/>},
])('$method 设置重算使用目标时刻纪元',async ({method,orb,panel})=>{
 const bc={...natal,params:{...natal.params,date:'-0044/01/01'}};
 render(panel(bc));
 await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method,params:expect.objectContaining({ad:-1})})));
 chooseSelectValue(orb,'3');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method,params:expect.objectContaining({asporb:3,ad:1})})));
});


it.each(['solar','lunar'] as const)('%s 返照单盘禁用内外圈，对比盘可切换并保留设置',async type=>{
 rpc.mockResolvedValue({...result,secLuneReturn:result});
 render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal} chartParams={natal.params}/>);
 await waitForReturnView('对比盘');
 const inverse=screen.getByRole('combobox',{name:'双盘内外圈'});
 expect(inverse).toBeDisabled();
 expect(inverse.closest('[title]')).toHaveAttribute('title','仅在对比盘视图生效');
 changeReturnView('对比盘');
 expect(inverse).toBeEnabled();
 chooseSelectValue('双盘内外圈','return');
 expect(inverse).toHaveAttribute('data-value','return');
 changeReturnView('原命盘');
 expect(inverse).toBeDisabled();
 expect(inverse).toHaveAttribute('data-value','return');
 if(type==='lunar'){
  changeReturnView('第二返照对比盘');
  expect(inverse).toBeEnabled();
  expect(inverse).toHaveAttribute('data-value','return');
  changeReturnView('第二返照盘');
  expect(inverse).toBeDisabled();
 }
});


it('流年单盘禁用内外圈，对比盘可切换并持久保存',async()=>{
 const first=render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params}/>);
 await screen.findByLabelText('流年显示');
 const view=screen.getByLabelText('流年显示');
 const inverse=screen.getByRole('combobox',{name:'流年双盘内外圈'});
 expect(inverse).toBeEnabled();
 chooseSelectValue('流年双盘内外圈','transit');
 for(const value of ['singlechart','nautalchart']){
  chooseSelectValue('流年显示',value);
  expect(inverse).toBeDisabled();
  expect(inverse).toHaveAttribute('data-value','transit');
  expect(inverse.closest('[title]')).toHaveAttribute('title','仅在对比盘视图生效');
 }
 chooseSelectValue('流年显示','doublechart');
 expect(inverse).toBeEnabled();
 expect(inverse).toHaveAttribute('data-value','transit');
 first.unmount();
 render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params}/>);
 await screen.findByLabelText('流年显示');
 expect(screen.getByRole('combobox',{name:'流年双盘内外圈'})).toHaveAttribute('data-value','transit');
});
