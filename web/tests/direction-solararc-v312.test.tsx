import {chooseSelectValue,openSelect} from './helpers/select';
import {setTimedYear,setTimedPart} from './helpers/timedPredictive';
import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {AstroSolarArcOriginalPanel} from '../src/direction/AstroSolarArcOriginalPanel';
import {AstroDisplayStyleSection} from '../src/renderers/astroSettings/AstroDisplayStyleSection';
import {DEFAULT_ASTRO_SETTINGS} from '../src/renderers/astroSettings/astroSettingsConstants';
import {sourceSignature} from '../src/ai/sourceIdentity';
const rpc=vi.hoisted(()=>vi.fn());
const save=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:save,invalidateTechniqueSnapshot:vi.fn()}));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320},{id:'Asc',lon:15}],houses},lots:[]}};
function setSolarDate(year:number,month:number,day:number){
 setTimedYear('太阳弧',year);setTimedPart('太阳弧','月份',month);setTimedPart('太阳弧','日期',day);
}
function setSolarTime(hour:number,minute:number,second:number){
 setTimedPart('太阳弧','小时',hour);setTimedPart('太阳弧','分钟',minute);setTimedPart('太阳弧','秒',second);
}
beforeEach(()=>{localStorage.clear();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-10-29T08:15:37Z'));save.mockReset();rpc.mockReset().mockResolvedValue({date:'2026-10-29 16:15',chart:{objects:[{id:'Sun',lon:305},{id:'Moon',lon:345}],aspects:[]},natalChart:{chart:chart.result.chart},lots:[]});});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
describe('星运太阳弧参考交互',()=>{
 it('手机先显示双盘，参数与相位抽屉保留实际选择和结果',async()=>{
  vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
   addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
  rpc.mockImplementation(async (_method:string,{params}:any)=>({date:params.datetime,
   chart:{objects:[{id:'Sun',lon:305}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.2468}]}]},lots:[]}));
  render(<AstroSolarArcOriginalPanel chart={chart}/>);
  expect(await screen.findByRole('img',{name:/太阳弧双盘/})).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'太阳弧参数'}));
  const settings=screen.getByRole('dialog',{name:'太阳弧参数'});
  chooseSelectValue('太阳弧交点逆移','true');
  fireEvent.click(within(settings).getByRole('button',{name:'太阳弧时间选择'}));
  await waitFor(()=>expect(screen.getByRole('dialog',{name:'太阳弧时间编辑器'})).toBeVisible());
  chooseSelectValue('月份','2');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   params:expect.objectContaining({datetime:'2026-02-28 16:15:00',nodeRetrograde:true})})));
  fireEvent.keyDown(screen.getByRole('dialog',{name:'太阳弧时间编辑器'}),{key:'Escape'});
  fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
  fireEvent.click(screen.getByRole('button',{name:'太阳弧相位'}));
  const details=screen.getByRole('dialog',{name:'太阳弧相位'});
  expect(within(details).getByLabelText('行运太阳相位').textContent).toContain('0.247');
  fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
  fireEvent.click(screen.getByRole('button',{name:'太阳弧参数'}));
  expect(screen.getByRole('combobox',{name:'太阳弧交点逆移'})).toHaveAttribute('data-value','true');
  expect(screen.getByRole('button',{name:'太阳弧时间选择'}).textContent).toContain('2026-02-28');
 });
 it('手机参数抽屉打开时显示计算失败并可重试',async()=>{
  vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
   addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
  rpc.mockRejectedValueOnce(new Error('网络中断'));
  render(<AstroSolarArcOriginalPanel chart={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('网络中断');
  fireEvent.click(screen.getByRole('button',{name:'太阳弧参数'}));
  const settings=screen.getByRole('dialog',{name:'太阳弧参数'});
  expect(within(settings).getByRole('alert')).toHaveTextContent('网络中断');
  fireEvent.click(within(settings).getByRole('button',{name:'确定'}));
  await waitFor(()=>expect(within(settings).queryByRole('alert')).toBeNull());
  fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
  expect(await screen.findByRole('img',{name:/太阳弧双盘/})).toBeVisible();
 });
 it('日期、时钟、时区与纪元分项按参考端即时请求',async()=>{
  render(<AstroSolarArcOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(1));
  setTimedYear('太阳弧',2024);
  setTimedPart('太阳弧','月份','1');
  setTimedPart('太阳弧','日期','31');
  setTimedPart('太阳弧','月份','2');
  setTimedPart('太阳弧','小时','14');
  setTimedPart('太阳弧','分钟','42');
  setTimedPart('太阳弧','秒','37');
  setTimedPart('太阳弧','时区','-05:00');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'2024-02-29 14:42:37',dirZone:'-05:00',ad:1})})));
  setTimedPart('太阳弧','纪元','-1');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'-2024-02-28 14:42:37',ad:-1})})));
 });
 it('以目标时刻请求太阳弧，并显示本命内圈和太阳弧外圈',async()=>{
  render(<AstroDirectBoard chart={chart}/>);
  fireEvent.click(screen.getAllByTitle('太阳每日赤经弧统领群星')[0]);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'solar_arc',params:expect.objectContaining({datetime:'2026-10-29 16:15',dirZone:'+08:00',asporb:1,nodeRetrograde:false})})));
  expect(await screen.findByRole('img',{name:'太阳弧双盘：内圈本命，外圈太阳弧'})).toBeTruthy();
  openSelect('太阳弧相位容许度');
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map(x=>x.getAttribute('data-value'))).toEqual(['0.5','1','1.5','2','2.5','3','4','5']);
  fireEvent.keyDown(screen.getByRole('combobox',{name:'太阳弧相位容许度'}),{key:'Escape'});
  setSolarTime(14,42,37);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'2026-10-29 14:42:37'})})));
 });
 it('双盘以响应内本命副本绘制内圈与相位，原盘提供资料和外侧宫头',async()=>{
  const frameHouses=houses.map((h,i)=>({...h,lon:i*30}));
  const copyHouses=houses.map((h,i)=>({...h,lon:i*30+2}));
  const natal={...chart,params:{...chart.params,name:'测试命主',pos:'杭州',birth:'1990-01-01 12:00:00',hsys:1,zodiacal:0},result:{...chart.result,
   chart:{...chart.result.chart,houses:frameHouses,isDiurnal:true},lots:[{id:'Pars Spirit',lon:44}],
   aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:60}]}}}}};
  const copy={chart:{objects:[{id:'Sun',lon:281},{id:'Moon',lon:320},{id:'Asc',lon:15}],houses:copyHouses},
   aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:90}]}}}};
  rpc.mockResolvedValueOnce({date:'2026-10-29 16:15',chart:{objects:[{id:'Sun',lon:305}],aspects:[]},natalChart:copy,lots:[{id:'Pars Spirit',lon:54}]});
  localStorage.setItem('horosa.astro.visibleStars',JSON.stringify(['Sun','Moon','Asc']));
  localStorage.setItem('horosa.astro.visibleLots',JSON.stringify(['Pars Spirit']));
  render(<AstroSolarArcOriginalPanel chart={natal}/>);
  await screen.findByRole('img',{name:'太阳弧双盘：内圈本命，外圈太阳弧'});
  expect(document.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('281.000000');
  expect(document.querySelector('[data-chart="本命"][data-body="Pars Spirit"]')).toBeNull();
  expect(document.querySelector('[data-chart="太阳弧"][data-body="Pars Spirit"]')).toBeTruthy();
  expect(document.querySelector('[data-inner-aspect="Sun:Moon:90"]')).toBeTruthy();
  expect(document.querySelector('[data-inner-aspect="Sun:Moon:60"]')).toBeNull();
  expect(document.querySelector('[data-house="House1"]')?.getAttribute('data-cusp-longitude')).toBe('2.000000');
  expect(document.querySelector('[data-cusp-label="House1"]')?.textContent).toContain('0º');
  expect(document.querySelector('[data-reference-chart-info="natal"]')?.textContent).toContain('测试命主');
  expect(document.querySelector('[data-reference-chart-info="return"]')?.textContent).toContain('2026-10-29 16:15');
  expect(screen.getByLabelText('手机星体位置').querySelector('[aria-label="太阳弧盘（外圈）"]')?.textContent).toContain('太阳');
 });
 it('交点和容许度即时生效，交点选择跨页面保存',async()=>{
  const view=render(<AstroSolarArcOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(1));
  chooseSelectValue('太阳弧交点逆移','true');
  chooseSelectValue('太阳弧相位容许度','2.5');
  expect(rpc).toHaveBeenCalledTimes(3);
  expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({nodeRetrograde:true,asporb:2.5})}));
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({nodeRetrograde:true,asporb:2.5})})));
  view.unmount();render(<AstroSolarArcOriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'太阳弧交点逆移'})).toHaveAttribute('data-value','true');
 });
 it('失败可重试，旧请求晚到不覆盖新盘或快照',async()=>{
  let resolveOld!:(value:any)=>void;
  rpc.mockRejectedValueOnce(new Error('网络中断'));
  render(<AstroSolarArcOriginalPanel chart={chart}/>);
  await screen.findByText(/网络中断/);expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  await screen.findByRole('img',{name:/太阳弧双盘/});
  rpc.mockReturnValueOnce(new Promise(resolve=>{resolveOld=resolve;}));
  setTimedPart('太阳弧','小时','12');
  expect(screen.getByRole('img',{name:/太阳弧双盘/})).toBeTruthy();
  expect(screen.getByText(/太阳弧盘更新中/)).toBeTruthy();
  setTimedPart('太阳弧','小时','13');
  await waitFor(()=>expect(save).toHaveBeenLastCalledWith('solararc',expect.stringContaining('13:15:37'),expect.anything()));
  save.mockClear();
  await act(async()=>resolveOld({date:'old',chart:{objects:[{id:'Sun',lon:1}],aspects:[]},lots:[]}));
  expect(save).not.toHaveBeenCalled();
 });
 it('闰年月底步进保留秒数',async()=>{
  render(<AstroSolarArcOriginalPanel chart={chart}/>);
  setSolarDate(2024,1,31);
  setSolarTime(12,0,37);
  chooseSelectValue('太阳弧步长','1mo');
  fireEvent.click(screen.getByLabelText('太阳弧向后一步'));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'2024-03-01 12:00:37'})})));
 });
 it('相位按行运星分组并显示本命星符号与误差',async()=>{
  rpc.mockResolvedValueOnce({date:'2026-10-29 16:15',chart:{objects:[{id:'Sun',lon:305}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.2468}]},{directId:'Moon',objects:[{natalId:'North Node',aspect:0,delta:0.1}]}]},lots:[]});
  render(<AstroSolarArcOriginalPanel chart={chart}/>);
  const group=await screen.findByLabelText('行运太阳相位');
  expect(group).toHaveAttribute('aria-label','行运太阳相位');
  expect(group.textContent).toContain('0.247');
  expect(screen.getByRole('columnheader',{name:'误差'})).toBeTruthy();
  expect(group.textContent).toContain('月亮');
  expect(screen.getByLabelText('行运月亮相位').textContent).toContain('北交点');
 });
 it('后天宫信息开关分别使用行运和本命数据，切换时不重新计算并持久化',async()=>{
  const natal={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:[{id:'Sun',lon:280},{id:'Moon',lon:320,house:'House4',ruleHouses:['House2','House7']}]}}};
  rpc.mockResolvedValueOnce({chart:{objects:[{id:'Sun',lon:305,house:'House9',ruleHouses:['House5']}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.1}]}]},lots:[]});
  localStorage.setItem('globalSetup',JSON.stringify({unrelated:'keep'}));
  const view=render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/><AstroSolarArcOriginalPanel chart={natal}/></>);
  const group=await screen.findByLabelText('行运太阳相位');
  expect(group.textContent).not.toContain('9th');
  fireEvent.click(screen.getByTitle('切换显示与样式'));
  fireEvent.click(screen.getByRole('checkbox',{name:'星曜附带后天宫信息'}));
  expect(group.textContent).toContain('(9th; 5R)');
  expect(group.textContent).toContain('(4th; 2R7R)');
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(JSON.parse(localStorage.getItem('globalSetup')!)).toMatchObject({unrelated:'keep',showPlanetHouseInfo:1});
  view.unmount();
  render(<AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/>);
  fireEvent.click(screen.getByTitle('切换显示与样式'));
  expect(screen.getByRole('checkbox',{name:'星曜附带后天宫信息'})).toBeChecked();
 });
 it('新目标结果快照包含实际请求时间、时区和相位',async()=>{
  rpc.mockResolvedValue({date:'2030-02-28 14:42:37',chart:{objects:[{id:'Sun',lon:310,sign:'Aquarius',signlon:10}],aspects:[{directId:'Sun',objects:[{natalId:'Moon',aspect:90,delta:0.2468}]}]},lots:[]});
  render(<AstroSolarArcOriginalPanel chart={chart}/>);
  await screen.findByLabelText('行运太阳相位');
  setSolarDate(2030,2,28);
  setSolarTime(14,42,37);
  setTimedPart('太阳弧','时区','-05:00');
  await waitFor(()=>expect(save).toHaveBeenLastCalledWith('solararc',expect.stringContaining('2030-02-28 14:42:37'),{tab:'solararc',sourceSignature:sourceSignature(chart)}));
  const snapshot=save.mock.calls.at(-1)![1] as string;
  expect(snapshot).toContain('-05:00');
  expect(snapshot).toContain('90');
  expect(snapshot).toContain('0.247');
 });
 it('出生资料改变但本命盘尚未更新时隐藏旧结果',async()=>{
  const view=render(<AstroSolarArcOriginalPanel chart={chart} chartParams={chart.params}/>);
  await screen.findByRole('img',{name:/太阳弧双盘/});
  save.mockClear();
  view.rerender(<AstroSolarArcOriginalPanel chart={chart} chartParams={{...chart.params,date:'1991/01/01'}}/>);
  expect(screen.queryByRole('img',{name:/太阳弧双盘/})).toBeNull();
  expect(save).not.toHaveBeenCalled();
 });
});
