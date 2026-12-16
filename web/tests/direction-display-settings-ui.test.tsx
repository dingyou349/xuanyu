import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {AstroDisplayStyleSection} from '../src/renderers/astroSettings/AstroDisplayStyleSection';
import {DEFAULT_ASTRO_SETTINGS} from '../src/renderers/astroSettings/astroSettingsConstants';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {referenceCenterExtras} from '../src/renderers/astro/referenceCenterExtras';
import {referenceAngularTriads} from '../src/renderers/astro/referenceAngularTriads';
import {AstroWheel} from '../src/renderers/astro/AstroWheel';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';
import {referenceSu28Text} from '../src/renderers/astro/referenceSu28';
import {referenceSingleWheelGeometry} from '../src/renderers/astro/astroWheelMath';
import {chooseSelectOption} from './helpers/select';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[{id:'Sun',lon:10},{id:'Moon',lon:70},{id:'Uranus',lon:120},{id:'Neptune',lon:210},{id:'Asc',lon:0},{id:'MC',lon:270}];
const aspects={normalAsp:{Sun:{Exact:[{id:'Moon',asp:60}],Separative:[],Applicative:[]},Uranus:{Exact:[{id:'Neptune',asp:90}],Separative:[],Applicative:[]}}};
const chart:any={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects,houses},aspects,lots:[]}};
const result={date:'2026-01-01 12:00:00',chart:{aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},dirChart:{chart:{objects,houses},aspects,lots:[]}};
const checked=(label:string)=>screen.getByRole('checkbox',{name:label}).getAttribute('aria-checked')==='true';
const toggle=(label:string)=>fireEvent.click(screen.getByRole('checkbox',{name:label}));
const flags=()=>JSON.parse(localStorage.getItem('xuanyu.astro.chartDisplay')||'[]') as number[];
const readyReturn=()=>screen.findByText('精确返照：');

beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();
 writeAstroWheelVisualStyle('classical');
 localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(objects.map(x=>x.id)));
 localStorage.setItem('aspects',JSON.stringify(['Asp60','Asp90']));
 rpc.mockReset().mockResolvedValue(result);
});

describe('星运共享盘面设置的实际入口',()=>{
 it('切换抽屉内选项会立即改变返照单盘，且符号盘与度数选项独立保存',async()=>{
  render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/><AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/></>);
  await readyReturn();chooseSelectOption('返照显示','原命盘');
  fireEvent.click(screen.getByTitle('切换显示与样式'));
  const count=(selector:string)=>document.querySelectorAll(selector).length;
  expect(count('[data-natal-point="Sun"]')).toBe(1);
  toggle('行星');expect(count('[data-natal-point="Sun"]')).toBe(0);
  toggle('行星');expect(count('[data-natal-point="Sun"]')).toBe(1);
  toggle('显示宫头度数');expect(count('[data-cusp-degree]')).toBe(0);
  toggle('显示四角点连线');expect(count('[data-reference-angle-line]')).toBe(0);
  toggle('外刻度线');toggle('内刻度线');
  expect(count('[data-degree-tick="outer"]')).toBe(360);
  expect(count('[data-degree-tick="inner"]')).toBe(360);
  toggle('行星');expect(count('[data-degree-tick="outer"]')).toBe(360);expect(count('[data-degree-tick="inner"]')).toBe(0);toggle('行星');
  toggle('界限环');expect(count('[data-single-term-sign]')).toBe(60);
  const glyph=()=>document.querySelector('[data-natal-point="Sun"] [data-natal-glyph]')!;
  expect(glyph().getAttribute('fill')).toBe('#ff6f58');
  toggle('行星与落座同色');expect(glyph().getAttribute('fill')).toBe('var(--theme-deg-text, #EDE6DA)');
  toggle('行星文本正向');expect(glyph().getAttribute('transform')).toContain('rotate(');
  expect(count('[data-natal-point="Sun"] [data-natal-planet-degree]')).toBe(1);
  toggle('符号盘(隐度数)');expect(count('[data-natal-point="Sun"] [data-natal-planet-degree]')).toBe(0);
  expect(checked('行星度数')).toBe(true);expect(flags()).toContain(8192);
  toggle('符号盘(隐度数)');expect(count('[data-natal-point="Sun"] [data-natal-planet-degree]')).toBe(1);
  toggle('行星度数');expect(count('[data-natal-point="Sun"] [data-natal-planet-degree]')).toBe(0);
  expect(count('[data-single-aspect="Uranus:Neptune:90"]')).toBe(0);
  toggle('三王星间相位线');expect(count('[data-single-aspect="Uranus:Neptune:90"]')).toBe(1);
  toggle('相位线');expect(count('[data-single-aspect]')).toBe(0);
 });

 it('双盘星座主星和三分主星可从抽屉操作并持久化',async()=>{
  const view=render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/><AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/></>);
  await readyReturn();chooseSelectOption('返照显示','对比盘');
  fireEvent.click(screen.getByTitle('切换显示与样式'));
  const labels=()=>document.querySelectorAll('[data-reference-zodiac="Aries"] [data-zodiac-sign], [data-reference-zodiac="Aries"] [data-planet-id], [data-reference-zodiac="Aries"] text').length;
  expect(labels()).toBe(1);
  toggle('星座入垣擢升星（仅经典）');expect(labels()).toBe(3);
  toggle('三分主星（仅经典）');expect(labels()).toBe(7);
  view.unmount();
  render(<AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/>);
  fireEvent.click(screen.getByTitle('切换显示与样式'));
  expect(checked('星座入垣擢升星（仅经典）')).toBe(true);
  expect(checked('三分主星（仅经典）')).toBe(true);
 });

 it('快捷按钮、抽屉和外部更新读取同一状态',()=>{
  const update=vi.fn();
  render(<AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={update}/>);
  fireEvent.click(screen.getByTitle('切换星体显示'));
  expect(flags()).not.toContain(1);expect(update).toHaveBeenCalledWith('showPlanets',false);
  fireEvent.click(screen.getByRole('checkbox',{name:'界限'}));
  expect(flags()).toContain(1024);expect(update).toHaveBeenCalledWith('showBounds',true);
  fireEvent.click(screen.getByTitle('切换显示与样式'));
  expect(checked('行星')).toBe(false);expect(checked('界限环')).toBe(true);
  act(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,8192]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));});
  expect(checked('行星')).toBe(true);expect(checked('界限环')).toBe(false);
 });

 it('返照盘挂载期间切换显示项不会丢失更新',async()=>{
  function DuringMount(){
   React.useLayoutEffect(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,8192,256]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));},[]);
   return <AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/>;
  }
  render(<DuringMount/>);
  await readyReturn();
  chooseSelectOption('返照显示','原命盘');
  expect(document.querySelector('[data-natal-point="Sun"]')).toBeNull();
 });

 it('星运工作台可直接打开共享设置并改变当前返照盘',async()=>{
  render(<AstroDirectBoard chart={chart}/>);
  fireEvent.click(screen.getByTitle('太阳重返本命黄经返照盘'));
  await readyReturn();chooseSelectOption('返照显示','原命盘');
  expect(document.querySelector('[data-natal-point="Sun"]')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
  fireEvent.click(screen.getByRole('button',{name:'显示与样式'}));
  toggle('行星');
  expect(document.querySelector('[data-natal-point="Sun"]')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));
  fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
  fireEvent.click(screen.getByRole('button',{name:'显示与样式'}));
  expect(checked('行星')).toBe(false);
 });

 it('返照单盘按各自真实数据显示行星时、日主和赤经上升，双盘不画盘心增强',async()=>{
  const withRa=(ra:number)=>houses.map(h=>h.id==='House10'?{...h,ra}:h);
  const natal={...chart,params:{...chart.params,zodiacal:0},result:{...chart.result,chart:{...chart.result.chart,timerStar:'Mars',dayerStar:'Sun'}}};
  const first={...result,dirChart:{...result.dirChart,chart:{objects,houses:withRa(359.999),timerStar:'Jupiter',dayerStar:'Venus'}}};
  const second={...result,date:'2026-01-28 12:00:00',dirChart:{...result.dirChart,chart:{objects,houses:withRa(42.5),timerStar:'Moon',dayerStar:'Saturn'}}};
  rpc.mockResolvedValue({...first,secLuneReturn:second});
  render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/><AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/></>);
  await readyReturn();
  fireEvent.click(screen.getByTitle('切换显示与样式'));
  toggle('盘心行星时·日主星');toggle('盘心赤经上升(RAMC)');
  fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));
  const extra=(key:string)=>document.querySelector(`[data-center-extra="${key}"]`)?.textContent;
  expect(extra('hours')).toBe('时主 木星 · 日主 金星');expect(extra('ramc')).toBe('RAMC 0˚00′');
  chooseSelectOption('返照显示','原命盘');
  expect(extra('hours')).toBe('时主 火星 · 日主 太阳');expect(extra('ramc')).toBe('RAMC 270˚00′');
  chooseSelectOption('返照显示','第二返照盘');
  expect(extra('hours')).toBe('时主 月亮 · 日主 土星');expect(extra('ramc')).toBe('RAMC 42˚30′');
  chooseSelectOption('返照显示','对比盘');
  expect(document.querySelector('[data-center-extra]')).toBeNull();
 });

 it('恒星黄道不显示伪赤经；资料缺失时不补造盘心信息',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,8192,8388608,16777216]));
  const sidereal={...chart,params:{...chart.params,zodiacal:1},result:{...chart.result,chart:{...chart.result.chart,houses:houses.map(h=>h.id==='House10'?{...h,ra:123}:h)}}};
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={sidereal}/>);
  await readyReturn();chooseSelectOption('返照显示','原命盘');
  expect(document.querySelector('[data-center-extra]')).toBeNull();
 });
 it('赤经数据缺失时从实际 MC 回退，缺失或恒星黄道不造值',()=>{
  expect(referenceCenterExtras({houses:[{id:'House10',ra:null}],objects:[{id:'MC',lon:90}]},{zodiacal:'Tropical'},false,true)).toEqual([{key:'ramc',text:'RAMC 90˚00′'}]);
  expect(referenceCenterExtras({houses:[{id:'House10',ra:null}],objects:[]},{zodiacal:0},false,true)).toEqual([]);
  expect(referenceCenterExtras({houses:[{id:'House10',ra:42}],objects:[{id:'MC',lon:90}]},{zodiacal:'Sidereal'},false,true)).toEqual([]);
 });

 it('角宫三元组使用真实宫头及昼夜三分体系，只在足够大的单盘显示',async()=>{
  const rect=vi.spyOn(Element.prototype,'getBoundingClientRect').mockReturnValue({width:600,height:600,left:0,top:0,right:600,bottom:600,x:0,y:0,toJSON(){}} as DOMRect);
  try{
   const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
   const shuffled=houses.map((h,i)=>({...h,sign:signs[i]})).reverse();
   const natal={...chart,params:{...chart.params,triplicity:'Dorothean'},result:{...chart.result,chart:{...chart.result.chart,houses:shuffled,isDiurnal:true}}};
   render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/><AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/></>);
   await readyReturn();chooseSelectOption('返照显示','原命盘');
   fireEvent.click(screen.getByTitle('切换显示与样式'));toggle('角宫三元组');
   const rulers=(house:string)=>document.querySelector(`[data-angular-triad="${house}"]`)?.getAttribute('data-rulers');
   expect(rulers('House1')).toBe('Sun,Jupiter,Saturn');
   expect(rulers('House10')).toBe('Venus,Moon,Mars');
   expect(rulers('House7')).toBe('Saturn,Mercury,Jupiter');
   expect(rulers('House4')).toBe('Venus,Mars,Moon');
   fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));
   chooseSelectOption('返照显示','对比盘');
   expect(document.querySelector('[data-angular-triad]')).toBeNull();
  }finally{rect.mockRestore();}
 });

 it('角宫三元组随昼夜与三分制变化，缺少宫头资料不造值',()=>{
  const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const source=houses.map((h,i)=>({...h,sign:signs[i]})).reverse();
  const read=(system:string,day:boolean)=>Object.fromEntries(referenceAngularTriads(source,{triplicity:system},day).map(t=>[t.house,t.rulers]));
  expect(read('Dorothean',false)).toEqual({House1:['Jupiter','Sun','Saturn'],House10:['Moon','Venus','Mars'],House7:['Mercury','Saturn','Jupiter'],House4:['Mars','Venus','Moon']});
  expect(read('Ptolemaic',true).House4).toEqual(['Mars']);
  expect(read('Ptolemaic',false).House1).toEqual(['Jupiter','Sun']);
  expect(read('PtolemaicWaterVariant',true).House4).toEqual(['Mars','Venus']);
  expect(read('PtolemaicWaterVariant',false).House4).toEqual(['Mars','Moon']);
  expect(referenceAngularTriads(source.slice(1),{},true)).toEqual([]);
  const missing=source.map(h=>h.id==='House1'?{...h,lon:null}:h.id==='House4'?{...h,sign:null}:h);
  expect(referenceAngularTriads(missing,{},true).map(t=>t.house)).toEqual(['House10','House7']);
 });

 it('原命、返照和第二月返的角宫徽记各自使用本盘参数',async()=>{
  const rect=vi.spyOn(Element.prototype,'getBoundingClientRect').mockReturnValue({width:600,height:600,left:0,top:0,right:600,bottom:600,x:0,y:0,toJSON(){}} as DOMRect);
  const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const ownHouses=houses.map((h,i)=>({...h,sign:signs[i]}));
  const natal={...chart,params:{...chart.params,triplicity:'Dorothean'},result:{...chart.result,chart:{...chart.result.chart,houses:ownHouses,isDiurnal:true}}};
  const first={...result,dirChart:{...result.dirChart,params:{triplicity:'PtolemaicWaterVariant'},chart:{objects,houses:ownHouses,isDiurnal:false}}};
  const second={...result,date:'2026-01-28 12:00:00',dirChart:{...result.dirChart,params:{triplicity:'Ptolemaic'},chart:{objects,houses:ownHouses,isDiurnal:true}}};
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,8192,4194304]));
  rpc.mockResolvedValue({...first,secLuneReturn:second});
  try{
   render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
   await readyReturn();
   const rulers=()=>document.querySelector('[data-angular-triad="House4"]')?.getAttribute('data-rulers');
   await waitFor(()=>expect(rulers()).toBe('Mars,Moon'));
   chooseSelectOption('返照显示','原命盘');expect(rulers()).toBe('Venus,Mars,Moon');
   chooseSelectOption('返照显示','第二返照盘');expect(rulers()).toBe('Mars');
  }finally{rect.mockRestore();}
 });

 it('角宫三元组按实际尺寸响应容器变化，边界内不绘制',()=>{
  let size=569,resize=()=>{};
  const rect=vi.spyOn(Element.prototype,'getBoundingClientRect').mockImplementation(()=>({width:size,height:size,left:0,top:0,right:size,bottom:size,x:0,y:0,toJSON(){}} as DOMRect));
  const original=globalThis.ResizeObserver;
  vi.stubGlobal('ResizeObserver',class {constructor(callback:()=>void){resize=callback;}observe(){}disconnect(){}});
  const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const natal={...chart,result:{...chart.result,chart:{...chart.result.chart,houses:houses.map((h,i)=>({...h,sign:signs[i]})),isDiurnal:true}}};
  try{
   render(<AstroWheel chartData={natal} settings={{showAngularTriad:true,referenceAspects:{enabled:[],includeOuter:false}}}/>);
   expect(document.querySelectorAll('[data-angular-triad]')).toHaveLength(0);
   size=570;act(()=>resize());expect(document.querySelectorAll('[data-angular-triad]')).toHaveLength(4);
   size=400;act(()=>resize());expect(document.querySelectorAll('[data-angular-triad]')).toHaveLength(0);
  }finally{rect.mockRestore();vi.stubGlobal('ResizeObserver',original);}
 });

 it('角宫三元组在水平轴浮点边界上沿参考方向排布',()=>{
  const rect=vi.spyOn(Element.prototype,'getBoundingClientRect').mockReturnValue({width:584,height:584,left:0,top:0,right:584,bottom:584,x:0,y:0,toJSON(){}} as DOMRect);
  const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const source=houses.map((h,i)=>({...h,sign:signs[i],lon:i===0?177.40519274872372:i===6?357.4051927487237:(177.40519274872372+i*30)%360}));
  const natal={...chart,result:{...chart.result,chart:{...chart.result.chart,houses:source,isDiurnal:false}}};
  try{
   render(<AstroWheel chartData={natal} settings={{showAngularTriad:true,referenceAspects:{enabled:[],includeOuter:false}}}/>);
   const transform=document.querySelector('[data-angular-triad="House7"]')?.getAttribute('transform')||'';
   const angle=Number(/rotate\(([-\d.e]+)\)/.exec(transform)?.[1]);
   expect(((angle+180)%360+360)%360-180).toBeCloseTo(-90,3);
  }finally{rect.mockRestore();}
 });

 it('行星二十八宿度数使用当前单盘真实赤经，切换视图和符号盘时保留',async()=>{
  const p=[{id:'Sun',lon:10,ra:15.9999,su28:'角',lonspeed:1},{id:'Moon',lon:70,ra:3.25,su28:'亢',lonspeed:-1},{id:'Asc',lon:0}];
  const fixedStarSu28=[{name:'角',ra:10},{name:'亢',ra:358}];
  const natal={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:p,fixedStarSu28}}};
  const returned={...result,dirChart:{...result.dirChart,chart:{objects:p,houses,fixedStarSu28:[{name:'角',ra:14},{name:'亢',ra:1}]}}};
  rpc.mockResolvedValue(returned);
  render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={vi.fn()}/><AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/></>);
  await readyReturn();
  fireEvent.click(screen.getByTitle('切换显示与样式'));toggle('行星二十八宿度数');
  const text=(id:string)=>Array.from(document.querySelectorAll(`[data-natal-point="${id}"] [data-su28]`)).map(e=>e.textContent).join(' ');
  expect(text('Sun')).toBe("2º 角 0'");expect(text('Moon')).toBe("2º 亢 15'");
  expect(document.querySelector('[aria-label="手机星体位置"]')?.textContent).toContain("角 2º0'");
  fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));chooseSelectOption('返照显示','原命盘');
  expect(text('Sun')).toBe("6º 角 0'");expect(text('Moon')).toBe("5º 亢 15'");
  expect(text('Asc')).toBe('');
  fireEvent.click(screen.getByTitle('切换显示与样式'));toggle('符号盘(隐度数)');expect(text('Sun')).toBe("6º 角 0'");
  fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));chooseSelectOption('返照显示','对比盘');
  expect(document.querySelector('[data-su28]')).toBeNull();
 });

 it('二十八宿缺少赤经或距星时不造值，圈层按度数字列扩展',()=>{
  expect(referenceSu28Text({su28:'角',ra:3.25},[{name:'角',ra:358}])).toEqual({degree:'5º',name:'角',minute:"15'"});
  expect(referenceSu28Text({su28:'角',ra:null},[{name:'角',ra:358}])).toBeNull();
  expect(referenceSu28Text({su28:'角',ra:5},[{name:'角',ra:null}])).toBeNull();
  expect(referenceSu28Text({su28:'角',ra:5},[{name:'亢',ra:1}])).toBeNull();
  const plain=referenceSingleWheelGeometry(666,true,false)!;
  const expanded=referenceSingleWheelGeometry(666,true,false,true,true)!;
  const glyphOnly=referenceSingleWheelGeometry(666,true,false,true,false)!;
  expect(expanded.houseOuter).toBeCloseTo(90*800/666);
  expect(expanded.houseOuter).toBeLessThan(plain.houseOuter);
  expect(glyphOnly.houseOuter).toBe(plain.houseOuter);
 });

 it('第二次月返独立使用自己的二十八宿距星',async()=>{
  const p=[{id:'Sun',lon:10,ra:15,su28:'角',lonspeed:1},{id:'Asc',lon:0}];
  const first={...result,dirChart:{...result.dirChart,chart:{objects:p,houses,fixedStarSu28:[{name:'角',ra:10}]}}};
  const second={...result,date:'2026-01-28 12:00:00',dirChart:{...result.dirChart,chart:{objects:p,houses,fixedStarSu28:[{name:'角',ra:14}]}}};
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,8192,32768]));
  rpc.mockResolvedValue({...first,secLuneReturn:second});
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={chart}/>);
  await readyReturn();
  const text=()=>Array.from(document.querySelectorAll('[data-natal-point="Sun"] [data-su28]')).map(e=>e.textContent).join(' ');
  await waitFor(()=>expect(text()).toBe("5º 角 0'"));
  chooseSelectOption('返照显示','第二返照盘');expect(text()).toBe("1º 角 0'");
 });
});
