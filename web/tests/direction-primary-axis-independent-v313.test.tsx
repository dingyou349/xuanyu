import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {readPdSessionApplied} from '../src/direction/pdSettingsSession';
import {clearDirectionCalculationCacheSource,setDirectionCalculationCacheSource} from '../src/direction/directionCalculationCache';

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>true,invokeUniversalBackendRpc:native.invoke}));
vi.mock('../src/direction/AstroPrimaryDirectedEventPanel',()=>({AstroPrimaryDirectedEventPanel:()=>null}));
const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30N15',lon:'120E10'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const rowsByYears=(years:number)=>years===200
 ? [[2,'N_Mars_0','N_Venus_0','Z','1992-01-01 12:00:00'],[5,'N_Jupiter_0','N_Saturn_0','Z','1995-01-01 12:00:00']]
 : years===50
 ? [[3,'N_Moon_0','N_Mercury_0','Z','1993-01-01 12:00:00']]
 : [[8,'N_Sun_0','N_Mercury_0','Z','1998-01-01 12:00:00']];
const tableRows=()=>document.querySelectorAll('.horosa-pd-pixel-table tbody tr');
const trackRows=()=>document.querySelectorAll('[data-event-lane]');
const calls=()=>native.invoke.mock.calls.filter(([,args])=>args?.method==='primary_direction').map(([,args])=>args.params.pdYears);
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();
 native.invoke.mockReset().mockImplementation(async (_method,args)=>({pdlist:rowsByYears(args?.params?.pdYears),projection:'ptolemy'}));
});
afterEach(()=>{cleanup();clearDirectionCalculationCacheSource();});

it('回切主限法时复用同本命的表格和独立时间轴，改过的年限重新计算',async()=>{
 const activeChart={...chart,calculationId:'axis-revisit'};
 setDirectionCalculationCacheSource(activeChart.calculationId);
 const open=()=>render(<AstroPrimaryDirectionTable chart={activeChart} chartParams={params}/>);
 localStorage.setItem('horosa.pdsphere.axisYears','200');
 open();
 await waitFor(()=>expect(trackRows()).toHaveLength(2));
 expect(calls()).toEqual([100,200]);
 cleanup();
 open();
 await waitFor(()=>expect(trackRows()).toHaveLength(2));
 expect(calls()).toEqual([100,200]);
 cleanup();
 localStorage.setItem('horosa.pdsphere.axisYears','50');
 open();
 await screen.findByRole('button',{name:'已同步'});
 await waitFor(()=>expect(trackRows()[0]?.textContent).toContain('1993-01-01'));
 expect(calls()).toEqual([100,200,50]);
});

it.each(['desktop','mobile'])('保存时间轴 200 时，%s 表格年数 13 与时间轴结果独立',async(view)=>{
 localStorage.setItem('horosa.pdsphere.axisYears','200');
 render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
 await waitFor(()=>expect(screen.getByRole('button',{name:'已同步'})).toBeTruthy());
 await waitFor(()=>expect(trackRows()).toHaveLength(2));
 expect(calls()).toContain(100);
 expect(readPdSessionApplied(params)?.options.pdYears).toBe(100);
 expect(tableRows()).toHaveLength(1);
 if(view==='desktop'){
  const input=screen.getByLabelText('主限年数') as HTMLInputElement;
  fireEvent.change(input,{target:{value:'13'}});
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
 }else{
  const ribbon=document.querySelector('.mobile-pd-compact-ribbon') as HTMLElement;
  fireEvent.click(within(ribbon).getByRole('button',{name:/参数/}));
  const drawer=within(screen.getByRole('dialog',{name:'主限法运算参数配置'}));
  fireEvent.change(drawer.getByLabelText('手机主限年数'),{target:{value:'13'}});
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
 }
 await waitFor(()=>expect(readPdSessionApplied(params)?.options.pdYears).toBe(13));
 await waitFor(()=>expect(trackRows()).toHaveLength(2));
 expect(calls()).toContain(13);
 expect(tableRows()).toHaveLength(1);
 expect(tableRows()[0].textContent).toContain('1998');
 expect(screen.getByRole('combobox',{name:'主限年龄轴真实计算上限'})).toHaveAttribute('data-value','200');
});

it('更改时间轴年限只更新时间轴，不改表格及其已应用的快照来源',async()=>{
 render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
 await screen.findByRole('button',{name:'已同步'});
 expect(readPdSessionApplied(params)?.options.pdYears).toBe(100);
 chooseSelectValue('主限年龄轴真实计算上限','200');
 await waitFor(()=>expect(trackRows()).toHaveLength(2));
 expect(calls()).toContain(200);
 expect(readPdSessionApplied(params)?.options.pdYears).toBe(100);
 expect(tableRows()).toHaveLength(1);
 expect(tableRows()[0].textContent).toContain('1998');
});

it('时间轴中与表格序号相同但内容不同的事件不会误选表格行',async()=>{
 localStorage.setItem('horosa.pdsphere.axisYears','200');
 render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
 await waitFor(()=>expect(trackRows()).toHaveLength(2));
 fireEvent.click(document.querySelector('[data-event-lane][data-seq="1"]')!);
 expect(tableRows()[0].getAttribute('aria-selected')).toBe('false');
 expect(document.querySelector('[data-event-lane][data-seq="1"]')?.getAttribute('aria-pressed')).toBe('true');
});


it('本命表重新计算期间，迟到的旧时间轴结果不会覆盖新结果',async()=>{
 localStorage.setItem('horosa.pdsphere.axisYears','200');
 const pending:Array<(value:any)=>void>=[];
 native.invoke.mockImplementation((_method,args)=>{
  if(args?.params?.pdYears===200)return new Promise(resolve=>pending.push(resolve));
  return Promise.resolve({pdlist:rowsByYears(args?.params?.pdYears),projection:'ptolemy'});
 });
 render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
 await waitFor(()=>expect(pending).toHaveLength(1));
 fireEvent.change(screen.getByLabelText('主限年数'),{target:{value:'13'}});
 fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
 await waitFor(()=>expect(pending).toHaveLength(2));
 await act(async()=>pending[1]({pdlist:rowsByYears(50),projection:'ptolemy'}));
 await waitFor(()=>expect(trackRows()).toHaveLength(1));
 expect(document.querySelector('[data-event-lane]')?.textContent).toContain('1993-01-01');
 await act(async()=>pending[0]({pdlist:rowsByYears(200),projection:'ptolemy'}));
 expect(trackRows()).toHaveLength(1);
 expect(document.querySelector('[data-event-lane]')?.textContent).toContain('1993-01-01');
 expect(readPdSessionApplied(params)?.options.pdYears).toBe(13);
});

it('时间轴请求失败可独立重试，表格和已应用年数仍有效',async()=>{
 localStorage.setItem('horosa.pdsphere.axisYears','200');
 let failed=false;
 native.invoke.mockImplementation(async (_method,args)=>{
  if(args?.params?.pdYears===200&&!failed){failed=true;throw Error('timeline offline');}
  return {pdlist:rowsByYears(args?.params?.pdYears),projection:'ptolemy'};
 });
 render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
 await screen.findByText(/时间轴计算失败/);
 expect(tableRows()).toHaveLength(1);
 expect(readPdSessionApplied(params)?.options.pdYears).toBe(100);
 fireEvent.click(screen.getByRole('button',{name:'重试时间轴'}));
 await waitFor(()=>expect(trackRows()).toHaveLength(2));
 expect(readPdSessionApplied(params)?.options.pdYears).toBe(100);
 expect(screen.queryByText(/时间轴计算失败/)).toBeNull();
});
