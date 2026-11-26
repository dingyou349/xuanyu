import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {DIRECTED_FIGURES_SETTINGS_EVENT} from '../src/direction/directedFigureSettings';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';
import fixtures from './fixtures/ai-minor-fixtures.json';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div role="img" aria-label="波斯向运双盘"/>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=> <details aria-label="手机星体位置"><summary>查看星体位置</summary></details>}));
const source=(fixtures as any).cases.balbillus.chartObj;
const chart={params:{...source.params,date:'1990/01/01',time:'12:00:00',zone:'+08:00'},result:{chart:source.chart}};
const response={ageYears:36,rateKey:'persian',direction:'direct',chart:{objects:[{id:'Sun',lon:36}],aspects:[]},natalChart:{chart:{objects:[{id:'Sun',lon:10}],houses:[]}}};
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();rpc.mockReset().mockResolvedValue(response);
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机先显示双盘，参数和应期资料分开且保留设置',async()=>{
 const view=render(<TechniqueVisibility.Provider value><AstroPersianOriginalPanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(await screen.findByRole('img',{name:'波斯向运双盘'})).toBeVisible();
 expect(screen.queryByRole('combobox',{name:'波斯向运年弧口径'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'波斯向运参数'}));
 let settings=screen.getByRole('dialog',{name:'波斯向运参数'});
 const events=vi.fn();window.addEventListener(DIRECTED_FIGURES_SETTINGS_EVENT,events);
 chooseSelectValue('波斯向运年弧口径','naibod');
 chooseSelectValue('波斯向运方向','converse');
 chooseSelectValue('波斯向运应期上限','120');
 expect(events).toHaveBeenCalledTimes(3);
 window.removeEventListener(DIRECTED_FIGURES_SETTINGS_EVENT,events);
 expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')||'{}').values).toMatchObject({
  persianRateKey:'naibod',persianDirection:'converse',persianMaxYears:120,
 });
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'persianchart',params:expect.objectContaining({rateKey:'naibod'})})));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'波斯向运资料'}));
 const details=screen.getByRole('dialog',{name:'波斯向运资料'});
 expect(within(details).getByText('查看星体位置')).toBeVisible();
 expect(within(details).getByRole('table',{name:'波斯向运应期年表'})).toBeVisible();
 fireEvent.click(within(details).getByText('更多向运数据'));
 expect(within(details).getByRole('checkbox',{name:'交点反向移动'})).toBeVisible();
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'波斯向运参数'}));
 settings=screen.getByRole('dialog',{name:'波斯向运参数'});
 expect(within(settings).getByRole('combobox',{name:'波斯向运年弧口径'})).toHaveAttribute('data-value','naibod');
 view.rerender(<TechniqueVisibility.Provider value={false}><AstroPersianOriginalPanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'波斯向运参数'})).toBeNull();
});


it('手机年表首次打开定位到目标年龄，重开保留手动滚动位置',async()=>{
 render(<TechniqueVisibility.Provider value><AstroPersianOriginalPanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(await screen.findByRole('img',{name:'波斯向运双盘'})).toBeVisible();
 const box=document.querySelector('.persian-mobile-overlay .persian-full-table') as HTMLDivElement;
 expect(box).toBeTruthy();
 Object.defineProperty(box,'clientHeight',{configurable:true,value:200});
 vi.spyOn(box,'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
 vi.spyOn(box,'getBoundingClientRect').mockReturnValue({top:100} as DOMRect);
 for(const row of box.querySelectorAll('tbody tr')) vi.spyOn(row,'getBoundingClientRect').mockReturnValue({top:900} as DOMRect);
 fireEvent.click(screen.getByRole('button',{name:'波斯向运资料'}));
 await waitFor(()=>expect(box.scrollTop).toBe(700));
 box.scrollTop=123;
 fireEvent.click(within(screen.getByRole('dialog',{name:'波斯向运资料'})).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'波斯向运资料'}));
 await act(async()=>{await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));});
 expect(box.scrollTop).toBe(123);
});

it('周期律和年长切换后请求、年表及保存的设置保持一致',async()=>{
 render(<TechniqueVisibility.Provider value><AstroPersianOriginalPanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(await screen.findByRole('img',{name:'波斯向运双盘'})).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'波斯向运参数'}));
 chooseSelectValue('波斯向运年弧口径','periodic');
 chooseSelectValue('波斯向运年长','hellenistic');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
  method:'persianchart',params:expect.objectContaining({rateKey:'periodic',persianYear:'hellenistic'}),
 })));
 expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')||'{}').values).toMatchObject({persianRateKey:'periodic',persianYear:'hellenistic'});
});
