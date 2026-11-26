import React from 'react';
import {chooseSelectValue} from './helpers/select';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc,calculateChartNative:vi.fn(),isTauri:()=>false}));
vi.mock('../src/direction/AstroPrimaryDirectionTable',()=>({AstroPrimaryDirectionTable:()=>null}));
vi.mock('../src/direction/AstroPlanetaryArcNativePanel',()=>({AstroPlanetaryArcNativePanel:()=>null}));
const data={ingresses:[],stations:[],lunarPhases:[],eclipses:[],transitAspects:[],dailyPositions:[],riseSet:[],phenomena:[],heliacal:[],params:{limits:{}}};
const profile=DEFAULT_PROFILES[0];
const chart={kind:'astrology',name:profile.name,params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude,gender:profile.gender},result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const originalWidth=window.innerWidth;
beforeEach(()=>{localStorage.clear();sessionStorage.clear();rpc.mockReset().mockResolvedValue({ResultCode:0,Result:data})});
afterEach(()=>{vi.unstubAllGlobals();Object.defineProperty(window,'innerWidth',{configurable:true,value:originalWidth});window.dispatchEvent(new Event('resize'))});

it.each([1440,390])('%s 像素切换技法后保留星历区间、子页签与行运选项',async width=>{
 Object.defineProperty(window,'innerWidth',{configurable:true,value:width});
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:width<=Number(query.match(/max-width:\s*(\d+)px/)?.[1]||0),
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
 const view=render(<AstroDirectBoard chart={chart}/>);
 const open=async(name:string)=>{
  if(width<=599){
   fireEvent.click(screen.getByRole('button',{name:/^推运技法/}));
   const drawer=await screen.findByRole('dialog',{name:/全部星运推运技法/});
   fireEvent.click(within(drawer).getByText(name,{exact:true}));
   return;
  }
  const root=view.container.querySelector('.desktop-direction-tabs-sidebar')!;
  const button=[...root.querySelectorAll('button')].find(e=>e.textContent?.trim()===name);
  expect(button).toBeTruthy();fireEvent.click(button!);
 };
 await open('星历');
 if(width<=767)fireEvent.click(await screen.findByRole('button',{name:'星历参数'}));
 await screen.findByLabelText('星历开始日期');
 fireEvent.change(screen.getByLabelText('星历开始日期'),{target:{value:'2026-10-29'}});
 fireEvent.change(screen.getByLabelText('星历结束日期'),{target:{value:'2026-11-08'}});
 chooseSelectValue('行运触发本命','false');
 if(width<=767)fireEvent.click(within(screen.getByRole('dialog',{name:'星历参数'})).getByRole('button',{name:'关闭'}));
 fireEvent.click(await screen.findByRole('button',{name:'每日位置'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astroextra/ephemeris',expect.objectContaining({startDate:'2026-10-29',endDate:'2026-11-08',includeTransits:false})));
 await open('行星弧');await open('星历');
 if(width<=767)fireEvent.click(await screen.findByRole('button',{name:'星历参数'}));
 expect(await screen.findByRole('combobox',{name:'行运触发本命'})).toHaveAttribute('data-value','false');
 expect((screen.getByLabelText('星历开始日期') as HTMLInputElement).value).toBe('2026-10-29');
 expect((screen.getByLabelText('星历结束日期') as HTMLInputElement).value).toBe('2026-11-08');
 if(width<=767)fireEvent.click(within(screen.getByRole('dialog',{name:'星历参数'})).getByRole('button',{name:'关闭'}));
 expect((await screen.findByRole('button',{name:'每日位置'})).getAttribute('aria-pressed')).toBe('true');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astroextra/ephemeris',expect.objectContaining({startDate:'2026-10-29',endDate:'2026-11-08',includeTransits:false})));
});

it('手机星运重开目录时显示当前项，关闭后返回导航按钮', async () => {
 Object.defineProperty(window,'innerWidth',{configurable:true,value:390});
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:390<=Number(query.match(/max-width:\s*(\d+)px/)?.[1]||0),
  addEventListener:vi.fn(),removeEventListener:vi.fn()}));
 const original=HTMLElement.prototype.getBoundingClientRect;
 const geometry=vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
  if(this.classList.contains('tech-categories-scroll'))return DOMRect.fromRect({y:160,height:500});
  if(this.matches('.tech-grid-card[aria-current="page"]')&&this.textContent?.includes('时主轮转')){
   const scroll=this.closest<HTMLElement>('.tech-categories-scroll')?.scrollTop??0;
   return DOMRect.fromRect({y:840-scroll,height:48});
  }
  return original.call(this);
 });
 try {
  render(<AstroDirectBoard chart={chart}/>);
  const trigger=screen.getByRole('button',{name:/^推运技法/});
  fireEvent.click(trigger);
  const drawer=await screen.findByRole('dialog',{name:/全部星运推运技法/});
  fireEvent.click(within(drawer).getByText('时主轮转',{exact:true}));
  await waitFor(()=>expect(screen.queryByRole('dialog',{name:/全部星运推运技法/})).toBeNull());
  expect(trigger).toHaveFocus();
  fireEvent.click(trigger);
  const reopened=await screen.findByRole('dialog',{name:/全部星运推运技法/});
  await waitFor(()=>expect(reopened.querySelector('.tech-categories-scroll')?.scrollTop).toBe(228));
 } finally { geometry.mockRestore(); }
});
