import React from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {AstroDecennialsOriginalPanel} from '../src/direction/AstroDecennialsOriginalPanel';
import {AstroPrenatalSyzygyOriginalPanel} from '../src/direction/AstroPredictiveOriginalPanels';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {writeWheelArt} from '../src/renderers/astroSettings/wheelArtStore';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';
import {chooseSelectValue} from './helpers/select';
import {waitForReturnView,changeReturnView} from './helpers/returnV3132';

const backend=vi.hoisted(()=>({predict:vi.fn(),chart:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:backend.predict}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>false,calculateChartNative:backend.chart,invokeUniversalBackendRpc:vi.fn()}));

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[['Sun',280],['Moon',100],['Mercury',25],['Venus',220],['Mars',65],['Jupiter',180],['Saturn',290],['Asc',0],['MC',270]]
 .map(([id,lon])=>({id,lon,lonspeed:1}));
const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0};
const wheel={objects,houses,isDiurnal:true};
const natal={kind:'astrology',params,result:{chart:wheel,lots:[]}};
const side={date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},
 chart:{objects,aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},
 dirChart:{params,chart:wheel,lots:[]}};
const syzygy={type:'full',jd:2460394.7919,datetime:'2024-03-25 07:00:20',date:'2024-03-25',time:'07:00:20',
 sunLon:5.12,moonLon:185.12,daysBeforeBirth:2.2,hylegBody:'Moon',hylegDegree:185.12,hylegSign:'Libra',hylegSignlon:5.12};

beforeEach(()=>{
 localStorage.clear();backend.predict.mockReset();backend.chart.mockReset();
 writeAstroWheelVisualStyle('classical');
 backend.predict.mockImplementation(async(_command,args)=>args.method==='prenatal_syzygy'?syzygy:{...side,secLuneReturn:side});
 backend.chart.mockResolvedValue({params,result:{chart:wheel,lots:[]}});
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

describe('星运共享盘面美术',()=>{
 it.each([
  ['十年大运',()=> <AstroDecennialsOriginalPanel chart={natal}/>, '十年大运本命盘'],
  ['产前朔望',()=> <AstroPrenatalSyzygyOriginalPanel chart={natal}/>, '产前朔望完整星盘'],
  ['太阳返照',()=> <AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>, '真实返照星盘'],
  ['月亮返照',()=> <AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>, '真实返照星盘'],
  ['流年法',()=> <AstroGivenYearOriginalPanel chart={natal}/>, '天象盘'],
 ] as const)('%s 单盘响应共享设置而不重新计算',async(name,component,label)=>{
  act(()=>writeWheelArt('medieval'));
  render(component());
  if(name==='流年法'){
   await screen.findByLabelText('流年显示');chooseSelectValue('流年显示','singlechart');
  }
  await waitFor(()=>expect(document.querySelector(`.technique-sub-panel [aria-label="${label}"]`)).toBeTruthy());
  const container=document.querySelector(`.technique-sub-panel [aria-label="${label}"]`)!;
  await waitFor(()=>expect(container.querySelector('[data-art="medieval"].reference-wheelart')).toBeTruthy());
  const counts=[backend.predict.mock.calls.length,backend.chart.mock.calls.length];
  act(()=>writeWheelArt('southIndian'));
  expect(container.querySelector('[data-art="southIndian"].reference-wheelart')).toBeTruthy();
  expect([backend.predict.mock.calls.length,backend.chart.mock.calls.length]).toEqual(counts);
  act(()=>writeWheelArt('classic'));
  expect(container.querySelector('svg.pc-astro-svg')).toBeTruthy();
 });

 it.each(['solar','lunar'] as const)('%s 返照原命单盘跟随设置，对比盘保持圆盘',async type=>{
  act(()=>writeWheelArt('hellenistic'));
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal}/>);
  await waitForReturnView('原命盘');
  changeReturnView('原命盘');
  expect(screen.getByLabelText('真实原命星盘').querySelector('[data-art="hellenistic"]')).toBeTruthy();
  changeReturnView('对比盘');
  expect(document.querySelector('.direction-return-comparison svg')).toBeTruthy();
  expect(document.querySelector('.direction-return-comparison .reference-wheelart')).toBeNull();
  if(type==='lunar'){
   await waitForReturnView('第二返照盘');changeReturnView('第二返照盘');
   expect(screen.getByLabelText('第二次月返照真实星盘').querySelector('[data-art="hellenistic"]')).toBeTruthy();
   changeReturnView('第二返照对比盘');
   expect(document.querySelector('.direction-return-comparison svg')).toBeTruthy();
  }
 });

 it('方盘手机位置列表显示被圆盘开关隐藏的星体和完整度分',async()=>{
  vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([2,16,32,128,256]));
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Moon']));
  act(()=>writeWheelArt('northIndian'));
  render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(screen.getByLabelText('产前朔望完整星盘').querySelector('[data-art="northIndian"]')).toBeTruthy());
  fireEvent.click(await screen.findByRole('button',{name:'产前朔望资料'}));
  const list=within(screen.getByRole('dialog',{name:'产前朔望资料'})).getByLabelText('手机星体位置');fireEvent.click(within(list).getByText('查看星体位置'));
  expect(within(list).getAllByRole('listitem').map(e=>e.textContent)).toEqual(expect.arrayContaining([
   expect.stringMatching(/太阳.*º.*′/),expect.stringMatching(/月亮.*º.*′/),expect.stringMatching(/上升.*º.*′/),expect.stringMatching(/天顶.*º.*′/),
  ]));
 });

 it('方盘手机位置与缺少黄经但提供星座和度数的原始星体一致',async()=>{
  const sparse={...natal,result:{...natal.result,chart:{...wheel,objects:[...objects,{id:'Neptune',sign:'Aries',signlon:12.5,lonspeed:-1}]}}};
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Neptune']));
  act(()=>writeWheelArt('southIndian'));
  render(<AstroDecennialsOriginalPanel chart={sparse}/>);
  await waitFor(()=>expect(document.querySelector('[title="海王星 12°30′ 逆行"]')).toBeTruthy());
  const list=screen.getByLabelText('手机星体位置');fireEvent.click(within(list).getByText('查看星体位置'));
  expect(within(list).getAllByRole('listitem').map(e=>e.textContent)).toContain('海王星 白羊 12º 30′ 逆行');
 });

 it.each([
  ['太阳返照',()=> <AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>,false],
  ['月亮返照',()=> <AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>,false],
  ['第二次月返照',()=> <AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>,true],
  ['流年法',()=> <AstroGivenYearOriginalPanel chart={natal}/>,false],
 ] as const)('%s 对比盘和手机位置清单使用内外圈各自的原始星位',async(name,component,second)=>{
  const at=(lon:number)=>objects.map(p=>p.id==='Asc'?{...p,lon,sign:'Aries',signlon:lon}:p);
  const main={...side,chart:{objects:at(8.25),aspects:[]},dirChart:{...side.dirChart,chart:{...wheel,objects:at(7.25)}}};
  const secondSide={...side,chart:{objects:at(12.25),aspects:[]},dirChart:{...side.dirChart,chart:{...wheel,objects:at(11.25)}}};
  backend.predict.mockResolvedValue({...main,secLuneReturn:secondSide});
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Asc']));
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256]));
  if(name==='流年法') vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  render(component());
  const tab=second?'第二返照对比盘':'对比盘';
  if(name==='流年法'){
   fireEvent.click(await screen.findByRole('button',{name:'流年法参数'}));
   chooseSelectValue('流年显示','doublechart');
  }
  else {await waitForReturnView(tab);changeReturnView(tab);}
  const inverse=name==='流年法'?'流年双盘内外圈':'双盘内外圈';
  const target=name==='流年法'?'transit':'return';
  chooseSelectValue(inverse,target);
  const selected=()=>document.querySelector('.direction-return-comparison [data-chart="返照"][data-body="Asc"]');
  await waitFor(()=>expect(selected()).toHaveAttribute('data-longitude',second?'11.250000':'7.250000'));
  chooseSelectValue(inverse,'natal');
  await waitFor(()=>expect(selected()).toHaveAttribute('data-longitude',second?'12.250000':'8.250000'));
  if(name==='流年法') fireEvent.click(within(screen.getByRole('dialog',{name:'流年法参数'})).getByRole('button',{name:'关闭'}));
  const list=screen.getByLabelText('手机星体位置');fireEvent.click(within(list).getByText('查看星体位置'));
  const label=name==='流年法'?'天象盘（外圈）':second?'第二返照盘（外圈）':'返照盘（外圈）';
  expect(within(within(list).getByRole('region',{name:label})).getAllByRole('listitem').map(e=>e.textContent))
   .toContain(second?'上升 白羊 12º 15′':'上升 白羊 8º 15′');
 });
});
