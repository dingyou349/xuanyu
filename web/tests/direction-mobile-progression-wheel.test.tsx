import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {SwissProgressionPanel} from '../src/direction/AstroSwissOriginalPanels';
import {writeChartDisplay} from '../src/renderers/astroSettings/chartDisplayStore';
import {chooseSelectOption} from './helpers/select';

const native=vi.hoisted(()=>({invoke:vi.fn(),chart:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
  isTauri:()=>true,invokeUniversalBackendRpc:native.invoke,calculateChartNative:native.chart
}));
const natal={params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',
 hsys:1,zodiacal:1,siderealAyanamsa:'raman'},
 result:{chart:{objects:[{id:'Sun',lon:100}]}}};
const methods=['secondary','tertiary','minor'].map((method,i)=>({method,
 progressedDate:{date:`2000-02-0${i+1}`,time:'10:00',timeFull:'10:00:30'},
 positions:[{id:'Sun',lon:200+i,sign:'Libra',signlon:20+i,speed:1}],aspectsToNatal:[]}));
const response={ageDays:100,methods};
const wheel=(lon:number)=>({result:{chart:{objects:[{id:'Sun',lon}]}}});
beforeEach(()=>{
 native.invoke.mockReset().mockResolvedValue(response);
 native.chart.mockReset().mockResolvedValue(wheel(200));
 localStorage.removeItem('horosa.astro.chartDisplay');
});
describe('手机普通推运双盘',()=>{
 it('等待对应方法的完整真实推运盘，保留本命黄道并显示两圈和手机位置',async()=>{
  let resolve!:(v:any)=>void;
  native.chart.mockImplementation(()=>new Promise(r=>{resolve=r}));
  render(<SwissProgressionPanel chart={natal} chartParams={natal.params} initialTargetMode="date"/>);
  await screen.findByRole('table',{name:'瑞士星历推进行星表'});
  await waitFor(()=>expect(native.chart).toHaveBeenCalledTimes(1));
  expect(native.chart).toHaveBeenCalledWith(expect.objectContaining({kind:'astrology',fullAstrology:true,
   params:expect.objectContaining({date:'2000/02/01',time:'10:00:30',zodiacal:1,siderealAyanamsa:'raman'})}));
  expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
  await act(async()=>resolve(wheel(200)));
  const svg=await screen.findByRole('img',{name:/推运双盘/});
  expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude','100.000000');
  expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude','200.000000');
  expect(screen.getByLabelText('手机星体位置')).toBeTruthy();
 });
 it('流派切换立即隐藏旧盘，较晚返回的旧盘不能覆盖新盘',async()=>{
  const pending:Array<{request:any;resolve:(v:any)=>void}>=[];
  native.chart.mockImplementation((request:any)=>new Promise(resolve=>pending.push({request,resolve})));
  render(<SwissProgressionPanel chart={natal} chartParams={natal.params}/>);
  await waitFor(()=>expect(pending).toHaveLength(1));
  chooseSelectOption('推运方法','三限：27.321661天一年');
  await waitFor(()=>expect(pending).toHaveLength(2));
  expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
  await act(async()=>pending[1].resolve(wheel(210)));
  const svg=await screen.findByRole('img',{name:/推运双盘/});
  await act(async()=>pending[0].resolve(wheel(200)));
  expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude','210.000000');
 });
 it('换出生资料时立即隐藏旧表和旧盘，迟到结果不能写到新命主',async()=>{
  const pending:Array<{resolve:(v:any)=>void}>=[];
  native.invoke.mockImplementation(()=>new Promise(resolve=>pending.push({resolve})));
  const view=render(<SwissProgressionPanel chart={natal} chartParams={natal.params}/>);
  await waitFor(()=>expect(pending).toHaveLength(1));
  await act(async()=>pending[0].resolve(response));
  expect(await screen.findByRole('img',{name:/推运双盘/})).toBeTruthy();
  const next={...natal,params:{...natal.params,date:'2001/01/01',lat:'39n54',lon:'116e24'},
   result:{chart:{objects:[{id:'Sun',lon:110}]}}};
  view.rerender(<SwissProgressionPanel chart={next} chartParams={next.params}/>);
  expect(screen.queryByRole('table',{name:'瑞士星历推进行星表'})).toBeNull();
  expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
  await waitFor(()=>expect(pending).toHaveLength(2));
  const last={...next,params:{...next.params,date:'2002/01/01'},
   result:{chart:{objects:[{id:'Sun',lon:120}]}}};
  view.rerender(<SwissProgressionPanel chart={last} chartParams={last.params}/>);
  await waitFor(()=>expect(pending).toHaveLength(3));
  await act(async()=>pending[2].resolve({...response,methods:methods.map(m=>({...m,
   progressedDate:{...m.progressedDate,date:'2002-02-01'}}))}));
  const svg=await screen.findByRole('img',{name:/推运双盘/});
  expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude','120.000000');
  await act(async()=>pending[1].resolve({...response,methods:methods.map(m=>({...m,
   progressedDate:{...m.progressedDate,date:'2001-02-01'}}))}));
  expect(screen.queryByText(/2001-02-01/)).toBeNull();
  expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude','120.000000');
 });
 it('推运盘失败允许重试，显示设置切换不重新取盘',async()=>{
  native.chart.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(wheel(200));
  render(<SwissProgressionPanel chart={natal} chartParams={natal.params}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent(/推运盘计算失败/);
  fireEvent.click(screen.getByRole('button',{name:'重试推运盘'}));
  const svg=await screen.findByRole('img',{name:/推运双盘/});
  expect(svg.querySelectorAll('[data-point-position]').length).toBeGreaterThan(0);
  const count=native.chart.mock.calls.length;
  act(()=>writeChartDisplay([1,2,16,32,128,256]));
  expect(svg.querySelectorAll('[data-point-position]')).toHaveLength(0);
  expect(native.chart).toHaveBeenCalledTimes(count);
  act(()=>writeChartDisplay([1,2,16,32,128,8192,256]));
 });
});
