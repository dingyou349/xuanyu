import {chooseSelectValue} from './helpers/select';
import {waitForReturnView,changeReturnView} from './helpers/returnV3132';
import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';

const backend=vi.hoisted(()=>({predict:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:backend.predict}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>false,calculateChartNative:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[['Sun',280],['Moon',100],['Mercury',25],['Venus',220],['Mars',65],['Jupiter',180],['Saturn',290],['Asc',0],['MC',270]]
 .map(([id,lon])=>({id,lon,lonspeed:1}));
const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0};
const wheel={objects,houses,isDiurnal:true};
const natal={kind:'astrology',params,result:{chart:wheel,lots:[]}};
const side={date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},
 chart:{objects,aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},
 dirChart:{params,chart:wheel,lots:[]}};
const at=(lon:number)=>objects.map(p=>p.id==='Asc'?{...p,lon,sign:'Aries',signlon:lon}:p);
const main={...side,chart:{objects:at(8.25),aspects:[]},dirChart:{...side.dirChart,chart:{...wheel,objects:at(7.25)}}};
const secondSide={...side,chart:{objects:at(12.25),aspects:[]},dirChart:{...side.dirChart,chart:{...wheel,objects:at(11.25)}}};

beforeEach(()=>{
 localStorage.clear();backend.predict.mockReset();
 localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun','Asc']));
 localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256]));
 backend.predict.mockResolvedValue({...main,secLuneReturn:secondSide});
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

describe('返照和流年双盘各圈的数据来源',()=>{
 it.each([
  ['太阳返照',()=> <AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>,false],
  ['月亮返照',()=> <AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>,false],
  ['第二次月返照',()=> <AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>,true],
  ['流年法',()=> <AstroGivenYearOriginalPanel chart={natal}/>,false],
 ] as const)('%s 双盘和手机清单分别使用真实内圈与外圈星位',async(name,component,second)=>{
  const givenYear=name==='流年法';
  if(givenYear) vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  render(component());
  const openSettings=()=>fireEvent.click(screen.getByRole('button',{name:'流年法参数'}));
  const closeSettings=()=>fireEvent.click(within(screen.getByRole('dialog',{name:'流年法参数'})).getByRole('button',{name:'关闭'}));
  const tab=second?'第二返照对比盘':'对比盘';
  if(givenYear) {
   openSettings();chooseSelectValue('流年显示','doublechart');
  } else {
   await waitForReturnView(tab);changeReturnView(tab);
  }
  const inverse=name==='流年法'?'流年双盘内外圈':'双盘内外圈';
  chooseSelectValue(inverse,name==='流年法'?'transit':'return');
  const selected=()=>document.querySelector('.direction-return-comparison [data-chart="返照"][data-body="Asc"]');
  await waitFor(()=>expect(selected()).toBeTruthy());
  const inner=selected()?.getAttribute('data-longitude');
  if(givenYear) closeSettings();
  const list=screen.getByLabelText('手机星体位置');fireEvent.click(within(list).getByText('查看星体位置'));
  const nameInList=name==='流年法'?'天象盘':second?'第二返照盘':'返照盘';
  const listText=(ring:string)=>within(list).getByRole('region',{name:`${nameInList}（${ring}）`}).textContent;
  const innerText=listText('内圈');
  if(givenYear) openSettings();
  chooseSelectValue(inverse,'natal');
  if(givenYear) closeSettings();
  const outer=selected()?.getAttribute('data-longitude'),outerText=listText('外圈');
  expect({inner,innerText,outer,outerText}).toEqual({
   inner:second?'11.250000':'7.250000',
   innerText:expect.stringContaining(second?'上升 白羊 11º 15′':'上升 白羊 7º 15′'),
   outer:second?'12.250000':'8.250000',
   outerText:expect.stringContaining(second?'上升 白羊 12º 15′':'上升 白羊 8º 15′'),
  });
 });

 it('缺少外圈原始星位时继续使用完整返照盘',async()=>{
  backend.predict.mockResolvedValue({...main,chart:undefined});
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
  await waitForReturnView('对比盘');changeReturnView('对比盘');
  chooseSelectValue('双盘内外圈','natal');
  await waitFor(()=>expect(document.querySelector('.direction-return-comparison [data-chart="返照"][data-body="Asc"]'))
   .toHaveAttribute('data-longitude','7.250000'));
  const list=screen.getByLabelText('手机星体位置');fireEvent.click(within(list).getByText('查看星体位置'));
  expect(within(list).getByRole('region',{name:'返照盘（外圈）'}).textContent).toContain('上升 白羊 7º 15′');
 });
});
