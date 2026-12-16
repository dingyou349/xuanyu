import {openReturnEditor,closeReturnEditor,readReturnYear,setReturnYear,setReturnPart,returnTimeName} from './helpers/returnTimeV3132';
import {openSelect,chooseOpenOption,chooseSelectValue} from './helpers/select';
import {returnViewValue,queryReturnViewOption,waitForReturnView,changeReturnView,changeReturnViewAfterReady} from './helpers/returnV3132';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {PredictiveAspectTable} from '../src/direction/PredictiveAspectTable';
import {setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';
import {writePlanetHouseInfo} from '../src/renderers/astroSettings/planetHouseInfoStore';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';
import {saveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const asp=(id:string)=>({normalAsp:{Sun:{Exact:[{id,asp:60}],Separative:[],Applicative:[]}}});
const chart:any={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:10},{id:'Moon',lon:70},{id:'Mars',lon:130}],houses},lots:[{id:'Pars Spirit',lon:44}],aspects:asp('Moon')}};
function side(sun:number,other:string,lot:number,date:string){const [day,time]=date.split(' ');return {date,pos:{lat:0,lon:0},chart:{aspects:[{directId:'Ceres',objects:[{natalId:'Juno',aspect:90,delta:0.125}]}]},dirParams:{date:day,time,zone:'+08:00'},dirChart:{chart:{objects:[{id:'Sun',lon:sun},{id:'Moon',lon:80},{id:'Mars',lon:140}],houses},lots:[{id:'Pars Spirit',lon:lot}],aspects:asp(other)}};}
beforeEach(()=>{localStorage.clear();sessionStorage.clear();writeAstroWheelVisualStyle('classical');localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Moon','Mars']));localStorage.setItem('xuanyu.astro.visibleLots',JSON.stringify(['Pars Spirit']));rpc.mockReset().mockResolvedValue({...side(20,'Mars',55,'2026-01-01 12:00:00'),secLuneReturn:side(30,'Moon',66,'2026-01-28 12:00:00')});});
describe('返照双盘共享显示选择',()=>{
 it.each(['solar','lunar'] as const)('%s 常用返照控件按参考页面顺序排列，扩展设置可展开',async(type)=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  const date=screen.getByRole('button',{name:`${type==='solar'?'太阳返照':'月亮返照'}时间选择`});
  const step=screen.getByLabelText('返照步长');
  const view=screen.getByLabelText('返照显示');
  const inverse=screen.getByLabelText('双盘内外圈');
  const orb=screen.getByLabelText('返照相位容许度');
  const latitude=screen.getByLabelText('返照纬度方向');
  const longitude=screen.getByLabelText('返照经度方向');
  const submit=screen.getByLabelText('提交返照设置');
  const aspects=screen.getByLabelText('真实返照本命相位');
  for(const [before,after] of [[date,step],[step,view],[view,inverse],[inverse,orb],[orb,latitude],[latitude,longitude],[longitude,submit],[submit,aspects]])
   expect(before.compareDocumentPosition(after)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  openReturnEditor();expect(screen.getByRole('combobox',{name:'时区'})).toBeInTheDocument();closeReturnEditor();
  const advanced=screen.getByText('更多返照设置').closest('details')!;
  expect(advanced.open).toBe(false);
  fireEvent.click(screen.getByText('更多返照设置'));
  expect(advanced.open).toBe(true);
  expect(within(advanced).getByLabelText('返照地点时区')).toBeTruthy();
  if(type==='solar')expect(within(advanced).getByLabelText('太阳返照流派')).toBeTruthy();
 });
 it('相位组件挂载期间设置发生变化时仍同步后天宫信息',()=>{
  const natal={chart:{objects:[{id:'Juno',house:'House4',ruleHouses:['House2','House7']}]}};
  const result={chart:{objects:[{id:'Ceres',house:'House9',ruleHouses:['House5']}],aspects:[{directId:'Ceres',objects:[{natalId:'Juno',aspect:90,delta:0.125}]}]}};
  function DuringMount(){
   React.useLayoutEffect(()=>{writePlanetHouseInfo(true);},[]);
   return <PredictiveAspectTable result={result} natal={natal} label="相位" moverTitle="返照星"/>;
  }
  render(<DuringMount/>);
  const group=screen.getByLabelText('行运谷神星相位');
  expect(group.textContent).toContain('(9th; 5R)');
  expect(group.textContent).toContain('(4th; 2R7R)');
 });
 it('日月返照单盘响应行星开关及独立的阿拉伯点选择',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={chart}/>);
  await waitForReturnView('第二返照盘');
  for(const tab of ['返照盘','原命盘','第二返照盘']){
   changeReturnView(tab);
   expect(document.querySelector('[data-natal-point="Sun"]')).toBeTruthy();
   expect(document.querySelector('[data-natal-point="Asc"]')).toBeNull();
   expect(document.querySelector('[data-natal-point="Pars Spirit"]')).toBeTruthy();
   act(()=>{localStorage.setItem('xuanyu.astro.visibleLots','[]');window.dispatchEvent(new Event('xuanyu:astro-visible-stars-changed'));});
   expect(document.querySelector('[data-natal-point="Pars Spirit"]')).toBeNull();
   expect(document.querySelector('[data-natal-point="Sun"]')).toBeTruthy();
   act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
   expect(document.querySelector('[data-natal-point="Sun"]')).toBeNull();
   act(()=>{localStorage.setItem('xuanyu.astro.visibleLots',JSON.stringify(['Pars Spirit']));localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  }
 });
 it('返照单盘的宫头度数和四角线按共享开关分别显示',async()=>{
  const withAxes={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:[...chart.result.chart.objects,{id:'Asc',lon:0},{id:'Desc',lon:180},{id:'MC',lon:270},{id:'IC',lon:90}]}}};
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={withAxes}/>);
  await changeReturnViewAfterReady('原命盘');
  const count=(selector:string)=>document.querySelectorAll(selector).length;
  expect(count('[data-cusp-degree]')).toBe(12);
  expect(count('.cusp-outer-label line')).toBe(0);
  expect(count('[data-reference-cusp-sector]')).toBe(0);
  expect(count('[data-reference-angle-line]')).toBe(4);
  expect(count('[data-reference-planet-sector]')).toBe(12);
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(count('[data-cusp-degree]')).toBe(0);
  expect(count('[data-reference-cusp-sector]')).toBe(12);
  expect(count('[data-reference-angle-line]')).toBe(0);
  expect(count('.house-radial-sector')).toBe(12);
  expect(count('[data-reference-planet-sector]')).toBe(12);
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(count('[data-cusp-degree]')).toBe(12);
  expect(count('[data-reference-angle-line]')).toBe(4);
 });
 it('隐藏行星时保留相位并将宫位带移至外侧，同时隐藏四角标签',async()=>{
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Moon','Mars','Asc','MC']));
  const withAxes={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:[...chart.result.chart.objects,{id:'Asc',lon:0},{id:'MC',lon:270}]}}};
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={withAxes}/>);
  await changeReturnViewAfterReady('原命盘');
  expect(document.querySelectorAll('[data-single-aspect]')).toHaveLength(1);
  expect(document.querySelector('[data-natal-point="Asc"]')).toBeTruthy();
  expect(document.querySelector('[data-natal-point="MC"]')).toBeTruthy();
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(document.querySelector('[data-natal-point]')).toBeNull();
  expect(document.querySelector('.asc-horizon-label')).toBeNull();
  expect(document.querySelector('.mc-axis')).toBeNull();
  const line=document.querySelector('.house-radial-sector line')!;
  expect(Math.hypot(Number(line.getAttribute('x2'))-400,Number(line.getAttribute('y2'))-400)).toBeCloseTo(338);
  const aspect=document.querySelector('[data-single-aspect] line')!;
  expect(aspect).toBeTruthy();
  expect(Math.hypot(Number(aspect.getAttribute('x1'))-400,Number(aspect.getAttribute('y1'))-400)).toBeCloseTo(311);
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,1024,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  const termLine=document.querySelector('.house-radial-sector line')!;
  expect(Math.hypot(Number(termLine.getAttribute('x2'))-400,Number(termLine.getAttribute('y2'))-400)).toBeCloseTo(318);
 });
 it('单盘将真实四角作为星体列参与选择和避让，未返回的四角不伪造',async()=>{
  const axes=[{id:'Asc',lon:11.229},{id:'Desc',lon:191},{id:'MC',lon:270},{id:'IC',lon:90}];
  const data={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:[...chart.result.chart.objects,...axes]}}};
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Moon','Mars',...axes.map(a=>a.id)]));
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={data}/>);
  await changeReturnViewAfterReady('原命盘');
  for(const axis of axes){
   const el=document.querySelector(`[data-natal-point="${axis.id}"]`)!;
   expect(el.querySelector('[data-natal-glyph]')?.getAttribute('data-planet-id')).toBe(axis.id);
   expect(el.querySelector('[data-natal-planet-degree]')).toBeTruthy();
  }
  const sun=document.querySelector('[data-natal-glyph="Sun"]')!;
  const asc=document.querySelector('[data-natal-glyph="Asc"]')!;
  const ascDegree=document.querySelector('[data-natal-point="Asc"] [data-natal-planet-degree]')!;
  expect(ascDegree.textContent).toBe("11º13'");
  expect(ascDegree.querySelector('[data-zodiac-sign="Aries"]')).toBeTruthy();
  expect([asc.getAttribute('data-glyph-x')??asc.getAttribute('x'),asc.getAttribute('data-glyph-y')??asc.getAttribute('y')])
   .not.toEqual([sun.getAttribute('data-glyph-x')??sun.getAttribute('x'),sun.getAttribute('data-glyph-y')??sun.getAttribute('y')]);
  const firstHouse=document.querySelector('.house-radial-sector line')!;
  expect(Number(firstHouse.getAttribute('y2'))).toBeCloseTo(400);
  expect(Number(firstHouse.getAttribute('x2'))).toBeLessThan(400);
  expect(document.querySelector('.asc-horizon-label')).toBeNull();
  expect(document.querySelector('.mc-axis')).toBeNull();
  act(()=>{localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Moon','Mars','IC']));window.dispatchEvent(new Event('xuanyu:astro-visible-stars-changed'));});
  expect(document.querySelector('[data-natal-point="Asc"]')).toBeNull();
  expect(document.querySelector('[data-natal-point="IC"]')).toBeTruthy();
 });
 it('手机位置清单随盘面、显示选择和隐度数切换，不补造数据',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('原命盘');
  const details=screen.getByLabelText('手机星体位置');
  expect(within(details).getByText('返照盘')).toBeTruthy();
  expect(within(details).getByText('白羊 20º 0′')).toBeTruthy();
  changeReturnView('原命盘');
  expect(within(details).getByText('原命盘')).toBeTruthy();
  expect(within(details).getByText('白羊 10º 0′')).toBeTruthy();
  expect(within(details).queryByText('上升')).toBeNull();
  act(()=>{localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Moon']));localStorage.setItem('xuanyu.astro.visibleLots','[]');window.dispatchEvent(new Event('xuanyu:astro-visible-stars-changed'));});
  expect(within(details).queryByText('太阳')).toBeNull();
  expect(within(details).getByText('月亮')).toBeTruthy();
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,33554432]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(within(details).queryByText(/双子 10º/)).toBeNull();
  changeReturnView('对比盘');
  expect(within(details).getByText('返照盘（内圈）')).toBeTruthy();
  expect(within(details).getByText('原命盘（外圈）')).toBeTruthy();
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(within(details).queryByText('返照盘（内圈）')).toBeNull();
  expect(within(details).getByText('原命盘（外圈）')).toBeTruthy();
 });
 it('手机位置清单支持第二次月返照与双盘内外圈互换',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={chart}/>);
  await changeReturnViewAfterReady('第二返照盘');
  const details=screen.getByLabelText('手机星体位置');
  expect(within(details).getByText('第二返照盘')).toBeTruthy();
  expect(within(details).getByText('金牛 0º 0′')).toBeTruthy();
  changeReturnView('第二返照对比盘');
  chooseSelectValue('双盘内外圈','natal');
  expect(within(details).getByText('原命盘（内圈）')).toBeTruthy();
  expect(within(details).getByText('第二返照盘（外圈）')).toBeTruthy();
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(within(details).queryByText('原命盘（内圈）')).toBeNull();
  expect(within(details).getByText('第二返照盘（外圈）')).toBeTruthy();
 });
 it('单盘界限带跟随当前盘自己的界系参数和显示开关',async()=>{
  const base=side(20,'Mars',55,'2026-01-01 12:00:00');
  const returned={...base,dirChart:{...base.dirChart,params:{termsVariant:1}}};
  rpc.mockResolvedValueOnce(returned);
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,1024,8192,256]));
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={{...chart,params:{...chart.params,termsVariant:0}}}/>);
  await waitForReturnView('原命盘');
  const segments=()=>Array.from(document.querySelectorAll('[data-single-term-sign="Aries"]'));
  const planetSectorEndRadius=()=>{
   const sector=document.querySelector<SVGGeometryElement>('[data-reference-planet-sector]')!;
   const outer=sector.getAttribute('data-reference-planet-outer');
   if(outer!==null)return Number(outer);
   const svg=sector.ownerSVGElement!;
   const [,,width,height]=svg.getAttribute('viewBox')!.split(/\s+/).map(Number);
   return Math.hypot(Number(sector.getAttribute('x2'))-width/2,Number(sector.getAttribute('y2'))-height/2);
  };
  const radiusWithTerms=planetSectorEndRadius();
  expect(document.querySelectorAll('[data-single-term-sign]')).toHaveLength(60);
  expect(segments()[1].getAttribute('data-term-end')).toBe('14');
  changeReturnView('原命盘');
  expect(segments()[1].getAttribute('data-term-end')).toBe('12');
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(document.querySelectorAll('[data-single-term-sign]')).toHaveLength(0);
  expect(planetSectorEndRadius()-radiusWithTerms).toBeCloseTo(20);
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(document.querySelectorAll('[data-reference-planet-sector]')).toHaveLength(0);
 });
 it('单盘自定义界限按盘面昼夜表绘制',async()=>{
  const row=[['mars',3],['venus',4],['mercury',5],['jupiter',8],['saturn',10]];
  const night=[['saturn',2],['venus',4],['mercury',5],['jupiter',8],['mars',11]];
  const custom={...chart,params:{...chart.params,termsVariant:4,customTermsDay:Array.from({length:12},()=>row),customTermsNight:Array.from({length:12},()=>night)},result:{...chart.result,chart:{...chart.result.chart,isDiurnal:false}}};
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,1024,8192,256]));
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={custom}/>);
  await changeReturnViewAfterReady('原命盘');
  const first=document.querySelector('[data-single-term-sign="Aries"]')!;
  expect(first.getAttribute('data-term-owner')).toBe('Saturn');
  expect(first.getAttribute('data-term-end')).toBe('2');
  fireEvent.click(screen.getByRole('button',{name:'日夜盘切换'}));
  expect(document.querySelector('[data-single-term-sign="Aries"]')?.getAttribute('data-term-owner')).toBe('Mars');
  expect(document.querySelector('[data-single-term-sign="Aries"]')?.getAttribute('data-term-end')).toBe('3');
 });
 it('单盘按相位选择与三王星开关过滤后端条目，保留双向条目和四角参与',async()=>{
  const points=[{id:'Sun',lon:0},{id:'Moon',lon:60},{id:'Uranus',lon:120},{id:'Neptune',lon:210},{id:'Asc',lon:10}];
  const normalAsp={Sun:{Exact:[{id:'Moon',asp:60},{id:'Asc',asp:0}],Separative:[],Applicative:[]},Moon:{Exact:[{id:'Sun',asp:60}],Separative:[],Applicative:[]},Uranus:{Exact:[{id:'Neptune',asp:90}],Separative:[],Applicative:[]}};
  const data={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:points},aspects:{normalAsp}}};
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(points.map(p=>p.id)));
  localStorage.setItem('aspects',JSON.stringify(['Asp0','Asp60','Asp90']));
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={data}/>);
  await changeReturnViewAfterReady('原命盘');
  const selectors=()=>Array.from(document.querySelectorAll('[data-single-aspect]')).map(e=>e.getAttribute('data-single-aspect'));
  expect(selectors()).toEqual(['Sun:Moon:60','Sun:Asc:0','Moon:Sun:60']);
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256,16384]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(selectors()).toContain('Uranus:Neptune:90');
  act(()=>{localStorage.setItem('aspects',JSON.stringify(['Asp90']));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(selectors()).toEqual(['Uranus:Neptune:90']);
 });
 it('单盘星体按显示选项切换着色和文字方向，隐度数时保留留驻标记',async()=>{
  const data={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:[{id:'Sun',lon:10,stationState:'S',lonspeed:-0.01}]}}};
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={data}/>);
  await changeReturnViewAfterReady('原命盘');
  const point=()=>document.querySelector('[data-natal-point="Sun"]')!;
  const glyph=()=>point().querySelector('[data-natal-glyph]')!;
  expect(glyph().getAttribute('fill')).toBe('#ff6f58');
  expect(glyph().getAttribute('transform')||'').not.toContain('rotate(');
  expect(point().querySelector('[data-natal-motion]')?.getAttribute('data-motion-id')).toBe('stationary');
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,32,128,33554432]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(glyph().getAttribute('fill')).toBe('var(--theme-deg-text, #EDE6DA)');
  expect(glyph().getAttribute('transform')).toContain('rotate(');
  expect(point().querySelector('[data-natal-planet-degree]')).toBeNull();
  expect(point().querySelector('[data-natal-motion]')?.getAttribute('data-motion-id')).toBe('stationary');
 });
 it('单盘及双盘的内外度数刻线独立切换，隐藏行星时只保留外刻线',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256,2048,4096]));
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('对比盘');
  for(const tab of ['返照盘','对比盘']){
   changeReturnView(tab);
   expect(document.querySelectorAll('[data-degree-tick="outer"]')).toHaveLength(360);
   expect(document.querySelectorAll('[data-degree-tick="inner"]')).toHaveLength(360);
   act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,8192,256,2048,4096]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
   expect(document.querySelectorAll('[data-degree-tick="outer"]')).toHaveLength(360);
   expect(document.querySelectorAll('[data-degree-tick="inner"]')).toHaveLength(0);
   act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
   expect(document.querySelectorAll('[data-degree-tick]')).toHaveLength(0);
   act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256,2048,4096]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  }
 });
 it('太阳返照默认按年步进，月亮返照默认按月步进',async()=>{
  const {rerender}=render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  expect(screen.getByRole('combobox',{name:'返照步长'})).toHaveAttribute('data-value','1y');
  rerender(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'返照步长'})).toHaveAttribute('data-value','1mo');
 });
 it.each([
  ['solar',['一年']],
  ['lunar',['一月','一年']],
 ] as const)('%s 的可选步长与参考端一致',async(type,labels)=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  openSelect('返照步长');
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map(option=>option.textContent)).toEqual(labels);
 });
 it.each([
  ['solar',false],
  ['lunar',true],
 ] as const)('%s 默认日期控件只显示参考端提供的粒度',async(type,showMonth)=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  openReturnEditor();
  await waitFor(()=>expect(screen.getByRole('combobox',{name:'纪元'})).toBeVisible());
  expect(screen.getByLabelText('年份')).toBeVisible();
  if(showMonth)expect(screen.getByRole('combobox',{name:'月份'})).toBeVisible();
  else expect(screen.queryByRole('combobox',{name:'月份'})).toBeNull();
  expect(screen.queryByRole('combobox',{name:'日期'})).toBeNull();
  expect(screen.queryByRole('combobox',{name:'小时'})).toBeNull();
  expect(screen.queryByRole('combobox',{name:'分钟'})).toBeNull();
  expect(screen.queryByRole('combobox',{name:'秒'})).toBeNull();
  closeReturnEditor();
  expect(screen.getByRole('button',{name:'确认返照时间'})).toBeVisible();
 });
 it.each(['solar','lunar'] as const)('%s 确定时提交未失焦年份和当前设置，也能重试相同时刻',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  chooseSelectValue('返照相位容许度','3');
  openReturnEditor();
  fireEvent.change(screen.getByLabelText('年份'),{target:{value:'2031'}});
  rpc.mockClear();
  fireEvent.click(within(screen.getByRole('dialog',{name:`${returnTimeName()}时间编辑器`})).getByRole('button',{name:'确定'}));
  closeReturnEditor();
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2031/01/01',asporb:3})})));
  rpc.mockClear();
  fireEvent.click(screen.getByRole('button',{name:'确认返照时间'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2031/01/01',asporb:3})})));
 });
 it.each(['solar','lunar'] as const)('%s 更新时保留当前盘和页签，失败后仍可查看，换本命盘时不混用',async type=>{
  const {rerender}=render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('对比盘');
  changeReturnView('对比盘');
  let resolve!:(value:any)=>void;
  rpc.mockReturnValueOnce(new Promise(r=>{resolve=r;}));
  fireEvent.click(screen.getByLabelText('返照向后一步'));
  expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',returnViewValue('对比盘'));
  expect(screen.getByText('精确返照：').parentElement?.textContent).toContain('2026-01-01 12:00:00');
  expect(screen.getByText(/返照盘更新中/)).toBeTruthy();
  await act(async()=>resolve({...side(25,'Mars',55,'2026-01-02 12:00:00'),secLuneReturn:side(30,'Moon',66,'2026-01-28 12:00:00')}));
  expect(screen.getByText('精确返照：').parentElement?.textContent).toContain('2026-01-02 12:00:00');
  expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',returnViewValue('对比盘'));
  rpc.mockRejectedValueOnce(new Error('连接失败'));
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  expect((await screen.findByRole('alert')).textContent).toContain('连接失败');
  expect(screen.getByText('精确返照：').parentElement?.textContent).toContain('2026-01-02 12:00:00');
  rpc.mockReturnValueOnce(new Promise(()=>{}));
  const snapshotsBefore=vi.mocked(saveTechniqueSnapshot).mock.calls.length;
  const next={...chart,params:{...chart.params,date:'1991/01/01'}};
  rerender(<AstroSolarLunarReturnOriginalPanel type={type} chart={next}/>);
  expect(screen.queryByText(/2026-01-02 12:00:00/)).toBeNull();
  expect(vi.mocked(saveTechniqueSnapshot).mock.calls.length).toBe(snapshotsBefore);
 });
 it('下次月返照不再有第二张盘时回到返照盘',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={chart}/>);
  await changeReturnViewAfterReady('第二返照盘');
  rpc.mockResolvedValueOnce(side(25,'Mars',55,'2026-02-02 12:00:00'));
  fireEvent.click(screen.getByLabelText('返照向后一步'));
  expect((await screen.findAllByText(/2026-02-02 12:00:00/)).length).toBeGreaterThan(0);
  expect(queryReturnViewOption('第二返照盘')).toBeNull();
  expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',returnViewValue('返照盘'));
 });
 it('重算或失败时显示旧盘对应的容许度，成功后才更新标签',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  expect(screen.getByText(/容许度 1°/)).toBeTruthy();
  let resolve!:(value:any)=>void;
  rpc.mockReturnValueOnce(new Promise(r=>{resolve=r;}));
  chooseSelectValue('返照相位容许度','3');
  fireEvent.click(screen.getByLabelText('提交返照设置'));
  expect(screen.getByText(/容许度 1°/)).toBeTruthy();
  expect(screen.queryByText(/容许度 3°/)).toBeNull();
  await act(async()=>resolve(side(25,'Mars',55,'2026-01-02 12:00:00')));
  expect(screen.getByText(/容许度 3°/)).toBeTruthy();
 });
 it('输入变为无效时结束加载，旧请求完成后不显示过期结果',async()=>{
  let resolve!: (value:any)=>void;
  rpc.mockReturnValue(new Promise(r=>{resolve=r;}));
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  expect(screen.getByText(/正在计算返照时刻并排盘/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('返照地点时区'),{target:{value:'invalid'}});
  expect(screen.getByRole('alert').textContent).toMatch(/时区/);
  expect(screen.queryByText(/正在计算返照时刻并排盘/)).toBeNull();
  await act(async()=>resolve(side(20,'Mars',55,'2026-01-01 12:00:00')));
  expect(screen.queryByText('精确返照：')).toBeNull();
 });
 it.each(['solar','lunar'] as const)('%s 返照从各自响应绘制点位和内圈相位，随设置切换',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('对比盘');changeReturnView('对比盘');
  expect(document.querySelector('[data-chart="返照"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('55.000000');
  expect(document.querySelector('[data-chart="本命"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('44.000000');
  expect(document.querySelector('[data-inner-aspect="Sun:Mars:60"]')).toBeTruthy();
  expect(document.querySelectorAll('[data-point-position]')).toHaveLength(8);
  chooseSelectValue('双盘内外圈','natal');
  expect(document.querySelector('[data-inner-aspect="Sun:Moon:60"]')).toBeTruthy();
  act(()=>{localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Mars']));window.dispatchEvent(new Event('xuanyu:astro-visible-stars-changed'));});
  await waitFor(()=>expect(document.querySelectorAll('[data-body="Moon"]')).toHaveLength(0));
  expect(document.querySelectorAll('[data-inner-aspect]')).toHaveLength(0);
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,33554432]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  await waitFor(()=>expect(document.querySelectorAll('[data-point-position]')).toHaveLength(0));
  expect(document.querySelectorAll('[data-body="Sun"]')).toHaveLength(2);
 });
 it.each(['solar','lunar'] as const)('%s 对比盘响应共享宫头度数和四角线显示设置',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('对比盘');changeReturnView('对比盘');
  expect(document.querySelectorAll('[data-cusp-label]')).toHaveLength(12);
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,128,8192]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  await waitFor(()=>expect(document.querySelectorAll('[data-cusp-label]')).toHaveLength(0));
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,8192]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  await waitFor(()=>expect(document.querySelectorAll('[data-cusp-label]')).toHaveLength(12));
  expect(document.querySelectorAll('[data-angle-line]')).toHaveLength(0);
 });
 it('自选返照地点独立于出生地点，并以出生时刻作为年度搜索种子',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('对比盘');
  fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
  fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:'40n43'}});
  fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:'74w00'}});
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({lat:'30n00',lon:'120e00',returnLat:'40n43',returnLon:'74w00',targetTime:'12:00:00'})})));
 });
 it('切换出生地点后保留返照坐标，用新本命与时区重新请求',async()=>{
  const {rerender}=render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
  fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:'40n43'}});
  fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:'74w00'}});
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'40n43',returnLon:'74w00'})})));
  rpc.mockClear();
  const next={...chart,params:{...chart.params,lat:'39n54',lon:'116e24',zone:'+05:30'}};
  rerender(<AstroSolarLunarReturnOriginalPanel type="solar" chart={next}/>);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({lat:'39n54',lon:'116e24',returnLat:'40n43',returnLon:'74w00',returnZone:'+05:30'})})));
  expect(screen.getByRole('checkbox',{name:'返照地点不同于本命地'})).toBeChecked();
 });
 it('面板未卸载时换本命也重置返照目标日期，并且不请求旧日期',async()=>{
  const {rerender}=render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  const year=readReturnYear();
  setReturnYear(2031);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2031/01/01'})})));
  rpc.mockClear();
  const next={...chart,params:{...chart.params,date:'1991/02/03',time:'10:30:00'}};
  rerender(<AstroSolarLunarReturnOriginalPanel type="solar" chart={next}/>);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({date:'1991/02/03',targetDate:`${year}/02/03`,targetTime:'10:30:00'})})));
  expect(rpc.mock.calls.every(([,input])=>input.params.targetDate!== '2031/01/01')).toBe(true);
 });
 it('太阳返照的年度种子使用出生月日，非闰年的二月二十九日顺延',async()=>{
  const leap={...chart,params:{...chart.params,date:'2000/02/29'}};
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={leap}/>);
  await waitForReturnView('对比盘');
  fireEvent.change(screen.getByLabelText('返照目标年份'),{target:{value:'2027'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2027/03/01',targetTime:'12:00:00'})})));
 });
 it('初始目标年取本命时区的当前年份',()=>{
  vi.useFakeTimers();
  try{
   vi.setSystemTime(new Date('2027-01-01T03:00:00Z'));
   const west={...chart,params:{...chart.params,zone:'-05:00'}};
   render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={west}/>);
   expect((screen.getByLabelText('返照目标日期') as HTMLInputElement).value).toBe('2026-01-01');
  }finally{vi.useRealTimers();}
 });
 it.each(['solar','lunar'] as const)('%s 接受参考历史日期并显示公元前返照结果',async type=>{
  rpc.mockResolvedValue(side(20,'Mars',55,'-0044-03-18 05:44:42'));
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  const input=screen.getByLabelText('返照目标日期');
  for(const [date,expected] of [['1000-01-01','1000/01/01'],['1582-10-04','1582/10/04'],['2400-01-01','2400/01/01'],['-0044-03-15','-0044/03/15']]){
   fireEvent.change(input,{target:{value:date}});
   await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:expected})})));
  }
  expect((await screen.findAllByText(/-0044-03-18 05:44:42/)).length).toBeGreaterThan(0);
  rpc.mockClear();
  fireEvent.change(input,{target:{value:'1582-10-10'}});
  expect(rpc).not.toHaveBeenCalled();
 });
 it('扩展日期和时间使用统一选择控件并保留历法无效日',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.click(screen.getByText('更多返照设置'));
  fireEvent.click(screen.getByText('直接输入日期和时间'));
  fireEvent.change(screen.getByLabelText('返照目标日期'),{target:{value:'1582-10-04'}});
  const day=screen.getByRole('combobox',{name:'返照日期日'});
  expect(day).toHaveAttribute('data-slot','select-trigger');
  openSelect('返照日期日');
  const unavailable=screen.getAllByRole('option').filter(option=>option.getAttribute('aria-disabled')==='true').map(option=>option.getAttribute('data-value'));
  expect(unavailable).toEqual(['5','6','7','8','9','10','11','12','13','14']);
  chooseOpenOption('15');
  chooseSelectValue('返照小时','5');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'1582/10/15',targetTime:'05:00:00'})})));
 });
 it.each(['solar','lunar'] as const)('%s 分项日期支持纪元、年份草稿和时分秒',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.change(screen.getByLabelText('返照目标日期'),{target:{value:'2026-03-15'}});
  setReturnPart('纪元',-1);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'-2026/03/15'})})));
  rpc.mockClear();
  openReturnEditor();
  const yearInput=screen.getByLabelText('年份');
  fireEvent.change(yearInput,{target:{value:'44'}});
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.blur(yearInput);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'-0044/03/15'})})));
  closeReturnEditor();
  fireEvent.click(screen.getByText('更多返照设置'));
  fireEvent.click(screen.getByText('直接输入日期和时间'));
  chooseSelectValue('返照日期月份','4');
  chooseSelectValue('返照日期日','16');
  chooseSelectValue('返照小时','5');
  chooseSelectValue('返照分钟','6');
  chooseSelectValue('返照秒','7');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'-0044/04/16',targetTime:'05:06:07'})})));
  setReturnPart('纪元',1);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'0044/04/16'})})));
  rpc.mockClear();
  openReturnEditor();
  const correctedYear=screen.getByLabelText('年份');
  fireEvent.change(correctedYear,{target:{value:'0'}});fireEvent.blur(correctedYear);
  expect(rpc).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('年份须为');
  fireEvent.change(correctedYear,{target:{value:'1582'}});fireEvent.keyDown(correctedYear,{key:'Enter'});
  closeReturnEditor();
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'1582/04/16'})})));
  chooseSelectValue('返照日期月份','10');
  openSelect('返照日期日');
  const unavailable=screen.getAllByRole('option').filter(option=>option.getAttribute('aria-disabled')==='true').map(option=>option.getAttribute('data-value'));
  expect(unavailable).toEqual(['5','6','7','8','9','10','11','12','13','14']);
 });
 it('分项年份变更时将闰日夹到该月末',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.change(screen.getByLabelText('返照目标日期'),{target:{value:'2024-02-29'}});
  setReturnYear(2025);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2025/02/28'})})));
 });
 it.each(['solar','lunar'] as const)('%s 年月步进跨越历法改革和公元纪年',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  const date=screen.getByLabelText('返照目标日期');
  chooseSelectValue('返照步长',type==='lunar'?'1mo':'1y');
  const cases=type==='lunar'?[['1582-10-04','1582-11-04'],['-0001-12-31','0001-01-31']]:[['1582-10-04','1583-10-04'],['-0001-12-31','0001-12-31']];
  for(const [start,expected] of cases){
   fireEvent.change(date,{target:{value:start}});
   fireEvent.click(screen.getByLabelText('返照向后一步'));
   expect((date as HTMLInputElement).value).toBe(expected);
   await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:expected.replaceAll('-','/')})})));
  }
 });
 it.each(['solar','lunar'] as const)('%s 时区下拉包含参考端所有时区且更改后立即计算',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  openReturnEditor();openSelect('时区');
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map(o=>o.textContent)).toEqual(['+00:00','+01:00','+02:00','+03:00','+04:00','+04:30','+05:00','+05:30','+06:00','+07:00','+08:00','+09:00','+10:00','+11:00','+12:00','-01:00','-02:00','-03:00','-04:00','-04:30','-05:00','-05:30','-06:00','-07:00','-07:30','-08:00','-09:00','-10:00','-11:00']);
  rpc.mockClear();chooseOpenOption('-05:30');closeReturnEditor();
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnZone:'-05:30'})})));
  expect((screen.getByLabelText('返照地点时区') as HTMLInputElement).value).toBe('-05:30');
 });
 it.each(['solar','lunar'] as const)('%s 此刻按返照时区取钟面并应用待提交设置',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.click(screen.getByText('直接输入日期和时间'));
  setReturnPart('时区','-05:30');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnZone:'-05:30'})})));
  chooseSelectValue('返照相位容许度','3');
  vi.useFakeTimers();
  try{
   vi.setSystemTime(new Date('2027-01-01T03:15:10Z'));
   fireEvent.click(screen.getByRole('button',{name:'返照此刻'}));
   expect((screen.getByLabelText('返照目标日期') as HTMLInputElement).value).toBe('2026-12-31');
   expect((screen.getByLabelText('返照目标时间') as HTMLInputElement).value).toBe('21:45:10');
   expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:'2026/12/31',targetTime:'21:45:10',returnZone:'-05:30',asporb:3})}));
  }finally{vi.useRealTimers();}
 });
 it('返照交角直接显示后端结果，容许度选项按参考档位提交',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  const table=await screen.findByLabelText('真实返照本命相位');
  expect(table.textContent).toContain('谷神星');expect(table.textContent).toContain('婚神星');expect(table.textContent).toContain('0.125');
  openSelect('返照相位容许度');
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map(option=>option.getAttribute('data-value'))).toEqual(['-1','0.5','1','1.5','2','2.5','3','4','5']);
  chooseOpenOption('双星容许度相加除以2');
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:-1})})));
  chooseSelectValue('返照相位容许度','4');
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:4})})));
 });
 it.each(['solar','lunar'] as const)('%s 坐标清空保留原度数，上限固定为零分',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  const lat=screen.getByLabelText('返照纬度度数') as HTMLInputElement;
  const lon=screen.getByLabelText('返照经度度数') as HTMLInputElement;
  fireEvent.change(lat,{target:{value:''}});fireEvent.change(lon,{target:{value:''}});
  expect(lat.value).toBe('30');expect(lon.value).toBe('120');
  chooseSelectValue('返照纬度方向','s');
  chooseSelectValue('返照纬度分数','30');
  fireEvent.change(lat,{target:{value:'90'}});
  chooseSelectValue('返照经度方向','w');
  chooseSelectValue('返照经度分数','45');
  fireEvent.change(lon,{target:{value:'180'}});
  expect(screen.getByRole('combobox',{name:'返照纬度分数'}).getAttribute('data-value')).toBe('00');
  expect(screen.getByRole('combobox',{name:'返照经度分数'}).getAttribute('data-value')).toBe('00');
  fireEvent.click(screen.getByLabelText('提交返照设置'));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'90s00',returnLon:'180w00'})})));
 });
 it.each(['solar','lunar'] as const)('%s 返照相位分组使用行运与本命各自的后天宫信息',async type=>{
  const natal={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:[...chart.result.chart.objects,{id:'Juno',lon:50,house:'House4',ruleHouses:['House2','House7']}]}}};
  const first=side(20,'Mars',55,'2026-01-01 12:00:00');
  (first.chart as any).objects=[{id:'Ceres',lon:22,house:'House9',ruleHouses:['House5']}];
  rpc.mockResolvedValue({...first,secLuneReturn:side(30,'Moon',66,'2026-01-28 12:00:00')});
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal}/>);
  const group=await screen.findByLabelText('行运谷神星相位');
  expect(group.textContent).toContain('婚神星');
  expect(group.textContent).toContain('0.125');
  expect(group.textContent).not.toContain('9th');
  act(()=>writePlanetHouseInfo(true));
  await waitFor(()=>{
   const updated=screen.getByLabelText(group.getAttribute('aria-label')!);
   expect(updated.textContent).toContain('(9th; 5R)');
   expect(updated.textContent).toContain('(4th; 2R7R)');
  });
  expect(rpc).toHaveBeenCalledTimes(1);
  if(type==='lunar'){
   changeReturnView('第二返照对比盘');
   expect(screen.getByLabelText('行运谷神星相位').textContent).toContain('(9th; 5R)');
  }
 });
 it.each(['solar','lunar'] as const)('%s 分项输入返照坐标并在提交后使用',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  expect(screen.getByRole('combobox',{name:'返照纬度方向'}).getAttribute('data-value')).toBe('n');
  expect((screen.getByLabelText('返照经度度数') as HTMLInputElement).value).toBe('120');
  rpc.mockClear();
  chooseSelectValue('返照纬度方向','s');
  fireEvent.change(screen.getByLabelText('返照纬度度数'),{target:{value:'12'}});
  chooseSelectValue('返照纬度分数','34');
  chooseSelectValue('返照经度方向','w');
  fireEvent.change(screen.getByLabelText('返照经度度数'),{target:{value:'74'}});
  chooseSelectValue('返照经度分数','02');
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'12s34',returnLon:'74w02',returnZone:'+08:00'})})));
 });
 it.each(['solar','lunar'] as const)('%s 本命盘延迟载入后，坐标控件显示实际出生地点',async type=>{
  const {rerender}=render(<AstroSolarLunarReturnOriginalPanel type={type}/>);
  rerender(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  await waitFor(()=>{
   expect((screen.getByLabelText('返照纬度度数') as HTMLInputElement).value).toBe('30');
   expect((screen.getByLabelText('返照经度度数') as HTMLInputElement).value).toBe('120');
  });
  expect(screen.getByRole('checkbox',{name:'返照地点不同于本命地'})).not.toBeChecked();
 });
 it.each(['solar','lunar'] as const)('%s 恢复尚未载入本命盘的会话时使用真实出生坐标',async type=>{
  const savedSession={view:'singlechart',step:type==='solar'?'1y':'1mo',orb:1,useOtherLocation:false,returnLat:'',returnLon:'',locationSource:JSON.stringify(['','',''])} as const;
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart} savedSession={savedSession}/>);
  await waitForReturnView('返照盘');
  expect((screen.getByLabelText('返照纬度度数') as HTMLInputElement).value).toBe('30');
  expect((screen.getByLabelText('返照经度度数') as HTMLInputElement).value).toBe('120');
 });
 it('城市选择更新坐标但保留返照时区，提交后请求所选地点',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  rpc.mockClear();
  fireEvent.click(screen.getByRole('button',{name:'返照地点选择'}));
  const search=screen.getByLabelText('搜索城市地区');
  fireEvent.change(search,{target:{value:'东京'}});
  await waitFor(()=>expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toContain('东京'));
  fireEvent.click(within(screen.getByRole('listbox')).getAllByRole('option')[0]);
  expect(rpc).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog',{name:'经纬度查找'})).toBeTruthy();
  expect((screen.getByLabelText('返照纬度度数') as HTMLInputElement).value).toBe('30');
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  expect((screen.getByLabelText('返照地点时区') as HTMLInputElement).value).toBe('+08:00');
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'35n40',returnLon:'139e39',returnZone:'+08:00'})})));
 });
 it.each(['solar','lunar'] as const)('%s 地点选择取消丢弃草稿，直接确认保留原坐标',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  rpc.mockClear();
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  fireEvent.change(screen.getByLabelText('搜索城市地区'),{target:{value:'东京'}});
  await waitFor(()=>expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toContain('东京'));
  fireEvent.click(within(screen.getByRole('listbox')).getAllByRole('option')[0]);
  fireEvent.click(screen.getByRole('button',{name:'取消'}));
  expect((screen.getByLabelText('返照纬度度数') as HTMLInputElement).value).toBe('30');
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  expect((screen.getByLabelText('返照纬度度数') as HTMLInputElement).value).toBe('30');
  expect((screen.getByLabelText('返照经度度数') as HTMLInputElement).value).toBe('120');
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText('提交返照设置'));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'30n00',returnLon:'120e00'})})));
 });
 it.each(['solar','lunar'] as const)('%s 返照地点搜索覆盖参考完整城市库、拼音和繁体',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  const search=screen.getByLabelText('搜索城市地区');
  fireEvent.change(search,{target:{value:'臺北'}});
  expect(await screen.findByRole('option',{name:/台北/})).toBeTruthy();
  fireEvent.change(search,{target:{value:'瓦杜兹'}});
  expect(await screen.findByRole('option',{name:/瓦杜兹/})).toBeTruthy();
  fireEvent.change(search,{target:{value:'wadouzi'}});
  fireEvent.change(search,{target:{value:'waduzi'}});
  fireEvent.click(await screen.findByRole('option',{name:/瓦杜兹/}));
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  fireEvent.click(screen.getByLabelText('提交返照设置'));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'47n08',returnLon:'9e31'})})));
 });
 it('城市坐标按原始精度转换，避免四舍五入跨越整分',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  fireEvent.change(screen.getByLabelText('搜索城市地区'),{target:{value:'灵山县'}});
  fireEvent.click(await screen.findByText('灵山县'));
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  fireEvent.click(screen.getByLabelText('提交返照设置'));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'22n25',returnLon:'109e17'})})));
 });
 it.each(['solar','lunar'] as const)('%s 地点弹窗按参考端的表单 GPS 状态重新打开',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'-12.34'}});
  fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'-74.02'}});
  fireEvent.click(screen.getByRole('button',{name:'应用'}));
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  expect(screen.getByLabelText('手输纬度')).toHaveValue('30');
  expect(screen.getByLabelText('手输经度')).toHaveValue('120');
  fireEvent.click(screen.getByRole('button',{name:'取消'}));
  fireEvent.click(screen.getByLabelText('提交返照设置'));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'12s20',returnLon:'74w01'})})));
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  expect(screen.getByLabelText('手输纬度')).toHaveValue('30');
  expect(screen.getByLabelText('手输经度')).toHaveValue('120');
  fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'-12.34'}});
  fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'-74.02'}});
  fireEvent.click(screen.getByRole('button',{name:'应用'}));
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  chooseSelectValue('返照相位容许度','2');
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34');
  expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
  fireEvent.click(screen.getByRole('button',{name:'取消'}));
  fireEvent.change(screen.getByLabelText('返照纬度度数'),{target:{value:'25'}});
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34');
  expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
 });
 it.each(['solar','lunar'] as const)('%s 改容许度即时采用当前地点，提交可重试',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  rpc.mockClear();
  fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
  fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:'40n43'}});
  fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:'74w00'}});
  expect(rpc).not.toHaveBeenCalled();
  chooseSelectValue('返照相位容许度','3');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:3,returnLat:'40n43',returnLon:'74w00'})})));
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:3,returnLat:'40n43',returnLon:'74w00'})})));
  rpc.mockClear();
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(1));
 });
 it.each(['solar','lunar'] as const)('%s 地图选点后修改分数会保留选点并等待提交',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  fireEvent.change(screen.getByLabelText('手输纬度'),{target:{value:'-12.34'}});
  fireEvent.change(screen.getByLabelText('手输经度'),{target:{value:'-74.02'}});
  fireEvent.click(screen.getByRole('button',{name:'应用'}));
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  rpc.mockClear();
  chooseSelectValue('返照纬度分数','30');
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText('返照地点选择'));
  expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34');
  expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
  fireEvent.click(screen.getByRole('button',{name:'取消'}));
  fireEvent.click(screen.getByLabelText('提交返照设置'));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnLat:'12s30',returnLon:'74w01'})})));
 });
 it('调整目标时刻时一并应用待提交的地点与容许度',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  rpc.mockClear();
  chooseSelectValue('返照相位容许度','2');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:2})})));
  rpc.mockClear();
  fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
  fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:'40n43'}});
  fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:'74w00'}});
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText('返照向后一步'));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:2,returnLat:'40n43',returnLon:'74w00'})})));
 });
 it('请求失败后使用相同设置提交可恢复，旧请求不会覆盖新结果',async()=>{
  let resolveOld!:(v:any)=>void;
  rpc.mockReturnValueOnce(new Promise(resolve=>{resolveOld=resolve;}));
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  rpc.mockRejectedValueOnce(new Error('连接失败'));
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  expect((await screen.findByRole('alert')).textContent).toContain('连接失败');
  rpc.mockResolvedValueOnce(side(25,'Mars',55,'2026-01-02 12:00:00'));
  fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
  await screen.findByText('精确返照：');
  await act(async()=>resolveOld(side(20,'Mars',55,'2026-01-01 12:00:00')));
  expect(screen.getByText('精确返照：').parentElement).toHaveTextContent('2026-01-02 12:00:00');
 });
 it.each(['solar','lunar'] as const)('%s 按参考端提供的年月步进并请求所选时刻',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart}/>);
  await waitForReturnView('返照盘');
  const date=screen.getByLabelText('返照目标日期');
  const time=screen.getByLabelText('返照目标时间');
  const cases=type==='solar'?[['1y','2025-01-31','12:00:37']]:[
   ['1y','2025-01-31','12:00:37'],['1mo','2024-03-01','12:00:37']];
  for(const [unit,expectedDate,expectedTime] of cases){
   fireEvent.change(date,{target:{value:'2024-01-31'}});
   fireEvent.change(time,{target:{value:'12:00:37'}});
   chooseSelectValue('返照步长',unit);
   fireEvent.click(screen.getByLabelText('返照向后一步'));
   expect((date as HTMLInputElement).value).toBe(expectedDate);
   expect((time as HTMLInputElement).value).toBe(expectedTime);
   await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({targetDate:expectedDate.replaceAll('-','/'),targetTime:expectedTime})})));
  }
 });
 it('新打开的返照页面读取全局行运容许度',async()=>{
  setClassicalChartGlobal('transitOrb',3);
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('对比盘');
  expect(screen.getByRole('combobox',{name:'返照相位容许度'}).getAttribute('data-value')).toBe('3');
  expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:3})}));
 });
 it('全局容许度为 5 时保留初始请求，同时常规列表提供该档',async()=>{
  setClassicalChartGlobal('transitOrb',5);
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>);
  await waitForReturnView('返照盘');
  const select=screen.getByRole('combobox',{name:'返照相位容许度'});
  expect(select).toHaveAttribute('data-value','5');
  openSelect('返照相位容许度');
  expect(within(screen.getByRole('listbox')).getByRole('option',{name:'5度'})).toBeEnabled();
  fireEvent.keyDown(select,{key:'Escape'});
  expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:5})}));
  chooseSelectValue('返照相位容许度','4');
  openSelect('返照相位容许度');
  expect(within(screen.getByRole('listbox')).getByRole('option',{name:'5度'})).toBeEnabled();
  fireEvent.keyDown(select,{key:'Escape'});
 });
 it('随本命盘传递古典口径设置',async()=>{
  const configured={...chart,params:{...chart.params,options:{termsVariant:1,triplicity:'Ptolemaic',westNodeType:'true'}}};
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={configured}/>);
  await waitForReturnView('对比盘');
  expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({termsVariant:1,triplicity:'Ptolemaic',westNodeType:'true'})}));
 });
 it('第二次月返照双盘使用第二次返照自己的位置与相位',async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={chart}/>);
  await waitForReturnView('第二返照对比盘');changeReturnView('第二返照对比盘');
  expect(document.querySelector('[data-chart="返照"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('66.000000');
  expect(document.querySelector('[data-inner-aspect="Sun:Moon:60"]')).toBeTruthy();
 });
});
