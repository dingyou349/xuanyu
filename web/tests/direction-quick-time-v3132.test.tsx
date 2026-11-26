import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';
import {AstroSolarArcOriginalPanel} from '../src/direction/AstroSolarArcOriginalPanel';
import {AstroPlanetaryArcNativePanel} from '../src/direction/AstroPlanetaryArcNativePanel';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {AstroDirectedFiguresPanel} from '../src/direction/AstroDirectedFiguresPanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=> <div>wheel</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>comparison</div>,returnComparisonSource:()=>({objects:[]})}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const natal={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+05:30',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]}}};
const result={date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},chart:{objects:[{id:'Sun',lon:281}],aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+05:30'},dirChart:{chart:{objects:[{id:'Sun',lon:281}],houses:[]},lots:[]}};
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockResolvedValue(result);});
afterEach(()=>cleanup());

describe('3.13.2 星运快捷时间',()=>{
 it('流年双击输入完整时间，保留地点时区并以同一时刻重算',async()=>{
  render(<AstroGivenYearOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  fireEvent.doubleClick(screen.getByRole('button',{name:'流年时间选择'}));
  fireEvent.change(screen.getByLabelText('流年快捷时间'),{target:{value:'２０２４-０２-２９ ０９:０８:０７'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'transits',params:expect.objectContaining({datetime:'2024-02-29 09:08:07',dirZone:'+05:30'})})));
  expect(screen.queryByLabelText('流年快捷时间')).toBeNull();
 });
 it('拒绝无效日期而不重算，取消不改变原时间，短输入补齐',async()=>{
  render(<AstroGivenYearOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  rpc.mockClear();
  fireEvent.doubleClick(screen.getByRole('button',{name:'流年时间选择'}));
  fireEvent.change(screen.getByLabelText('流年快捷时间'),{target:{value:'15821010010203'}});
  expect(screen.getByRole('alert')).toHaveTextContent('快捷时间无效');
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByLabelText('流年快捷时间'),{key:'Escape'});
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.doubleClick(screen.getByRole('button',{name:'流年时间选择'}));
  fireEvent.change(screen.getByLabelText('流年快捷时间'),{target:{value:'2006'}});
  fireEvent.keyDown(screen.getByLabelText('流年快捷时间'),{key:'Enter'});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'transits',params:expect.objectContaining({datetime:'2006-01-01 00:00:00',dirZone:'+05:30'})})));
 });
 it.each(['solar','lunar'] as const)('%s 返照将快捷输入的日期与时刻一起传给求根',async type=>{
  render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  const prefix=type==='solar'?'太阳返照':'月亮返照';
  fireEvent.doubleClick(screen.getByRole('button',{name:`${prefix}时间选择`}));
  fireEvent.change(screen.getByLabelText(`${prefix}快捷时间`),{target:{value:'20271231235959'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'solar_lunar_return',params:expect.objectContaining({returnType:type,targetDate:'2027/12/31',targetTime:'23:59:59',returnZone:'+05:30'})})));
 });
 it.each([
  ['小限','profection',AstroProfectionOriginalPanel],
  ['太阳弧','solar_arc',AstroSolarArcOriginalPanel],
  ['行星弧','planetary_arc',AstroPlanetaryArcNativePanel],
 ] as const)('%s 快输一次性应用日期和秒数',async(name,method,Panel)=>{
  render(<Panel chart={natal}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  rpc.mockClear();
  fireEvent.doubleClick(screen.getByRole('button',{name:`${name}时间选择`}));
  fireEvent.change(screen.getByLabelText(`${name}快捷时间`),{target:{value:'20271231235959'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method,params:expect.objectContaining({datetime:'2027-12-31 23:59:59',dirZone:'+05:30',ad:1})})));
  expect(rpc).toHaveBeenCalledTimes(1);
 });
 it('主限盘快输不被首次请求的延迟结果覆盖',async()=>{
  const pending:Array<(value:any)=>void>=[];
  rpc.mockImplementation(()=>new Promise(resolve=>pending.push(resolve)));
  const chart={...natal.params,unused:undefined};
  render(<PrimaryDateChartPanel chart={{params:chart,chart:natal.result.chart}}/>);
  await waitFor(()=>expect(pending.length).toBeGreaterThan(0));
  const oldRequests=pending.slice();
  fireEvent.doubleClick(screen.getByRole('button',{name:'主限盘时间选择'}));
  fireEvent.change(screen.getByLabelText('主限盘快捷时间'),{target:{value:'20271231235959'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'primary_directed_chart',params:expect.objectContaining({datetime:'2027-12-31 23:59:59'})})));
  expect(pending.length).toBeGreaterThan(oldRequests.length);
  oldRequests.forEach(resolve=>resolve({...result,arc:1}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'主限盘时间选择'})).toHaveTextContent('2027-12-31 23:59:59'));
 });
 it('波斯向运快输遵循参考端分钟精度与本命时区',async()=>{
  render(<AstroPersianOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  rpc.mockClear();
  fireEvent.doubleClick(screen.getByRole('button',{name:'波斯向运时间选择'}));
  fireEvent.change(screen.getByLabelText('波斯向运快捷时间'),{target:{value:'20271231235959'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'persianchart',params:expect.objectContaining({datetime:'2027-12-31 23:59',dirZone:'+05:30'})})));
 });
 it.each([['neroman','演进推运'],['bezzafigure','推运图'],['jayprofection','周日小限']] as const)('%s 快输保持本命时区及秒数',async(method,name)=>{
  render(<AstroDirectedFiguresPanel method={method} chart={natal}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  rpc.mockClear();
  fireEvent.doubleClick(screen.getByRole('button',{name:`${name}时间选择`}));
  fireEvent.change(screen.getByLabelText(`${name}快捷时间`),{target:{value:'20271231235959'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method,params:expect.objectContaining({targetDate:'2027/12/31',targetTime:'23:59:59',zone:'+05:30'})})));
  expect(rpc).toHaveBeenCalledTimes(1);
 });
});
