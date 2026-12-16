import {chooseSelectValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {PrimaryDirChartPanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {readPdSession,writePdSession} from '../src/direction/pdSettingsSession';
import {PD_SYNC_REV} from '../src/ai/original/astro/primaryDirectionSync';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/original/astro/primaryDirChartPersist',()=>({savePrimaryDirChartSnapshotFor:vi.fn()}));
const objects=[{id:'Asc',lon:10},{id:'Sun',lon:90}];
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},chart:{objects,houses},predictives:{primaryDirection:[]}};
function response(arc=10){return {arc,date:'1990-01-02 12:00:00',chart:{objects:objects.map(p=>({...p,lon:p.lon+arc})),houses}};}
const statusTable=()=>within(screen.getByRole('table',{name:'主限法盘当前状态'}));
const statusRow=(name:string)=>statusTable().getByRole('row',{name:new RegExp(`^${name} `)});
beforeEach(()=>{sessionStorage.clear();localStorage.removeItem('xuanyu.astro.visibleStars');localStorage.removeItem('xuanyu.astro.visibleLots');localStorage.removeItem('xuanyu.astro.chartDisplay');localStorage.removeItem('aspects');writeAstroWheelVisualStyle('classical');rpc.mockReset().mockResolvedValue(response());});
describe('主限法盘日期推演',()=>{
 it('桌面使用参考盘面和年月日、时分秒选择器，改动即计算',async()=>{
  render(<PrimaryDirChartPanel chart={chart}/>);
  await waitFor(()=>expect(document.querySelector('[data-reference-zodiac]')).toBeTruthy());
  fireEvent.click(screen.getByText('更多日期字段'));
  expect(screen.getByLabelText('主限盘纪元')).toBeTruthy();
  expect(screen.getByLabelText('主限盘目标年份')).toBeTruthy();
  chooseSelectValue('主限盘目标月','3');
  chooseSelectValue('主限盘目标日','4');
  chooseSelectValue('主限盘目标时区','+08:00');
  chooseSelectValue('主限盘目标秒','17');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({datetime:'1990-03-04 12:00:17',dirZone:'+08:00'})})));
 });
 it('3.13 弧算法、经典口径与盘面宫制独立选择并传给年表',async()=>{
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?{pd:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}:response());
  render(<PrimaryDirChartPanel chart={chart}/>);
  const projection=await screen.findByLabelText('主限盘弧算法');
  const frame=screen.getByLabelText('主限盘宫制');
  chooseSelectElementValue(projection,'regiomontanus|classic');
  chooseSelectElementValue(frame,'wholesign');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({pdMethod:'core_alchabitius',pdProjection:'regiomontanus',pdFrame:'wholesign',pdGeometry:'classic'})})));
  fireEvent.click(screen.getByRole('button',{name:'计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdMethod:'core_alchabitius',pdProjection:'regiomontanus',pdFrame:'wholesign',pdGeometry:'classic'})})));
  await waitFor(()=>expect(readOriginalPdSettings(chart,{})).toMatchObject({pdMethod:'core_alchabitius',pdProjection:'regiomontanus',pdFrame:'wholesign',pdGeometry:'classic'}));
  expect(screen.getByRole('button',{name:'已同步'})).toBeDisabled();
 });
 it('打开独立投影组合并更换弧算法时保留原方法与盘面宫制',async()=>{
  writePdSession(chart.params,{pdMethod:'core_alchabitius',pdProjection:'placidus',pdFrame:'placidus'});
  render(<PrimaryDirChartPanel chart={chart}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({pdMethod:'core_alchabitius',pdProjection:'placidus',pdFrame:'placidus'})})));
  expect(screen.getByRole('combobox',{name:'主限盘弧算法'})).toHaveAttribute('data-value','placidus');
  chooseSelectValue('主限盘弧算法','topocentric');
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({pdMethod:'core_alchabitius',pdProjection:'topocentric',pdFrame:'placidus'})})));
 });
 it('挂载期间改变共享显示设置不会丢失主限盘状态',async()=>{
  function DuringMount(){
   React.useLayoutEffect(()=>{localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2]));window.dispatchEvent(new Event('xuanyu:astro-chart-display-changed'));},[]);
   return <PrimaryDirChartPanel chart={chart}/>;
  }
  render(<DuringMount/>);
  await waitFor(()=>expect(document.querySelector('[data-chart="主限"][data-body="Sun"]')).toBeTruthy());
  expect(document.querySelectorAll('[data-point-position]')).toHaveLength(0);
  fireEvent.click(screen.getByText('盘面显示'));
  expect(screen.getByRole('checkbox',{name:'行星度数'})).not.toBeChecked();
 });
 it('自动请求出生次日，按日期、方法、钥匙与顺逆刷新真实外圈',async()=>{
  render(<PrimaryDirChartPanel chart={chart}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'primary_directed_chart',params:expect.objectContaining({datetime:'1990-01-02 12:00:00',dirZone:'+00:00',direction:'direct'})})));
  expect(document.querySelector('[data-chart="主限"]')).toBeTruthy();
  chooseSelectValue('主限盘弧算法','placidus');
  chooseSelectValue('主限盘宫制','placidus');
  chooseSelectValue('度数换算','Naibod');
  chooseSelectValue('向运方向','converse');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdProjection:'placidus',pdFrame:'placidus',pdTimeKey:'Naibod',direction:'converse'})})));
  fireEvent.change(screen.getByLabelText('主限盘日期'),{target:{value:'2026-10-29'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'2026-10-29 12:00:00'})})));
 });
 it('旧请求晚回不得覆盖新时刻',async()=>{
  const pending:Array<(x:any)=>void>=[];rpc.mockImplementation(()=>new Promise(resolve=>pending.push(resolve)));
  render(<PrimaryDirChartPanel chart={chart}/>);
  await waitFor(()=>expect(pending.length).toBe(1));
  fireEvent.change(screen.getByLabelText('主限盘日期'),{target:{value:'2026-10-29'}});
  await waitFor(()=>expect(pending.length).toBe(2));
  pending[1](response(20));await waitFor(()=>expect(document.querySelector('[data-chart="主限"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('110.000000'));
  pending[0](response(10));await waitFor(()=>expect(document.querySelector('[data-chart="主限"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('110.000000'));
 });
 it('计算成功后将弧算法、宫制和钥匙提供给同一命盘的主限表',async()=>{
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?{pd:[]}:response());
  render(<PrimaryDirChartPanel chart={chart}/>);
  await screen.findByLabelText('主限盘弧算法');
  chooseSelectValue('主限盘弧算法','placidus');
  chooseSelectValue('主限盘宫制','placidus');
  chooseSelectValue('度数换算','User');
  fireEvent.change(screen.getByLabelText('自定义每年度数'),{target:{value:'2.5'}});
  fireEvent.click(screen.getByRole('button',{name:'计算'}));
  await waitFor(()=>expect(readOriginalPdSettings(chart,{})).toMatchObject({pdMethod:'core_alchabitius',pdProjection:'placidus',pdFrame:'placidus',pdTimeKey:'User',pdTimeKeyCustom:2.5}));
  expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'primary_direction',params:expect.objectContaining({pdProjection:'placidus',pdFrame:'placidus',pdTimeKey:'User',pdTimeKeyCustom:2.5})}));
 });
 it('有结果的表格计算在离开后仍标记同步，更改共享设置或切换命盘不能沿用旧结果',async()=>{
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?{pd:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}:response());
  const view=render(<PrimaryDirChartPanel chart={chart}/>);
  chooseSelectValue('主限盘弧算法','placidus|classic');
  chooseSelectValue('主限盘宫制','koch');
  chooseSelectValue('度数换算','Naibod');
  fireEvent.click(screen.getByRole('button',{name:'计算'}));
  await screen.findByRole('button',{name:'已同步'});
  view.unmount();
  const again=render(<PrimaryDirChartPanel chart={chart}/>);
  expect(await screen.findByRole('button',{name:'已同步'})).toBeDisabled();
  again.unmount();
  writePdSession(chart.params,{...readPdSession(chart.params),pdYearDays:1});
  const changed=render(<PrimaryDirChartPanel chart={chart}/>);
  expect(await screen.findByRole('button',{name:'重新计算'})).toBeEnabled();
  changed.unmount();
  render(<PrimaryDirChartPanel chart={{...chart,params:{...chart.params,date:'1991/01/01'}}}/>);
  expect(await screen.findByRole('button',{name:'计算'})).toBeEnabled();
 });
 it('主限表清空自定义速率后进入日期法盘，默认一度的结果保持同步',async()=>{
  const settings={...readOriginalPdSettings(chart,{},false),pdTimeKey:'User',pdTimeKeyCustom:null};
  writePdSession(chart.params,settings,1);
  render(<PrimaryDirChartPanel chart={chart}/>);
  expect((await screen.findByLabelText('自定义每年度数') as HTMLInputElement).value).toBe('1.00');
  expect(await screen.findByRole('button',{name:'已同步'})).toBeDisabled();
 });
 it('会话空结果及过期版本不会被旧命盘结果错误标记为同步',async()=>{
  const synced={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdtype:0,pdSyncRev:PD_SYNC_REV},predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}};
  const settings=readOriginalPdSettings(synced,{},false);
  writePdSession(chart.params,settings,0);
  const view=render(<PrimaryDirChartPanel chart={synced}/>);
  expect(await screen.findByRole('button',{name:'重新计算'})).toBeEnabled();
  view.unmount();
  writePdSession(chart.params,settings,2);
  const raw=JSON.parse(sessionStorage.getItem('xuanyu.primary.settings.session.v1')!);raw.applied.revision='old';sessionStorage.setItem('xuanyu.primary.settings.session.v1',JSON.stringify(raw));
  const other={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdtype:0,pdSyncRev:'old'},predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}};
  render(<PrimaryDirChartPanel chart={other}/>);
  expect(await screen.findByRole('button',{name:'计算'})).toBeEnabled();
 });
 it('自动选取首条受支持的主限事件，但不得覆盖用户已经修改的时间',async()=>{
  let resolveRows:(value:any)=>void=()=>{};
  rpc.mockImplementation((_endpoint,args)=>args.method==='primary_direction'?new Promise(resolve=>{resolveRows=resolve}):Promise.resolve(response()));
  const bare={...chart,predictives:undefined};
  render(<PrimaryDirChartPanel chart={bare}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'primary_direction'})));
  fireEvent.change(screen.getByLabelText('主限盘日期'),{target:{value:'2026-10-29'}});
  resolveRows({pd:[[0.2,'S_Pluto_90','N_North Node_0','Z','1990-03-21 22:20:48']]});
  await waitFor(()=>expect((screen.getByLabelText('主限盘日期') as HTMLInputElement).value).toBe('2026-10-29'));
 });
 it('同盘黄纬设置变化后重新获取首条事件，不使用旧缓存表',async()=>{
  const cached={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdTimeKey:'Ptolemy',pdtype:0,
   pdPromAspectLat:0,pdSyncRev:PD_SYNC_REV},predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}};
  writePdSession(chart.params,{pdPromAspectLat:2});
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?
   {pd:[[2,'N_Moon_0','N_Sun_0','Z','1993-03-04 05:06:07']]}:response());
  render(<PrimaryDirChartPanel chart={cached}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdPromAspectLat:2})})));
  await waitFor(()=>expect((screen.getByLabelText('主限盘日期') as HTMLInputElement).value).toBe('1993-03-04'));
  expect(screen.queryByRole('button',{name:'已同步'})).toBeNull();
 });
 it('自定义钥匙无效时不发送回退值',async()=>{
  render(<PrimaryDirChartPanel chart={chart}/>);
  await screen.findByLabelText('度数换算');
  chooseSelectValue('度数换算','User');
  fireEvent.change(screen.getByLabelText('自定义每年度数'),{target:{value:'0'}});
  expect(screen.getByText('自定义每年度数需在 0.001 至 30 之间。')).toBeTruthy();
  expect((screen.getByRole('button',{name:'计算'}) as HTMLButtonElement).disabled).toBe(true);
 });
 it.each([['0','0.001'],['-1','0.001'],['0.0001','0.001'],['31','30.00'],['','1.00']])(
  '自定义速率输入 %s 失焦后规范为 %s，再按确定发送',async(raw,expected)=>{
   render(<PrimaryDirChartPanel chart={chart}/>);
   chooseSelectValue('度数换算','User');
   const input=await screen.findByLabelText('自定义每年度数') as HTMLInputElement;
   await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdTimeKey:'User'})})));
   const count=rpc.mock.calls.length;
   fireEvent.change(input,{target:{value:raw}});fireEvent.blur(input);
   expect(input.value).toBe(expected);expect(rpc).toHaveBeenCalledTimes(count);
   fireEvent.click(screen.getByRole('button',{name:'确定'}));
   await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdTimeKeyCustom:Number(expected)})})));
  });
 it('自定义速率及弧算法修改保留当前外圈，确定后按最新速率重算',async()=>{
  rpc.mockImplementation(async(_endpoint,args)=>response(args.params.pdTimeKey==='User'?Number(args.params.pdTimeKeyCustom):10));
  render(<PrimaryDirChartPanel chart={chart}/>);
  await waitFor(()=>expect(statusRow('主限法年龄')).toHaveTextContent('10度0分'));
  chooseSelectValue('度数换算','User');
  await waitFor(()=>expect(statusRow('主限法年龄')).toHaveTextContent('1度0分'));
  const count=rpc.mock.calls.length;
  fireEvent.change(screen.getByLabelText('自定义每年度数'),{target:{value:'2.5'}});
  chooseSelectValue('主限盘弧算法','placidus|classic');
  expect(rpc.mock.calls).toHaveLength(count);
  expect(statusRow('主限法年龄')).toHaveTextContent('1度0分');
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({pdTimeKey:'User',pdTimeKeyCustom:2.5,pdProjection:'placidus',pdGeometry:'classic'})})));
  await waitFor(()=>expect(statusRow('主限法年龄')).toHaveTextContent('2度30分'));
 });
 it('提供原版五档步进、此刻和确定，按所选时区取此刻',async()=>{
  vi.useFakeTimers({shouldAdvanceTime:true});vi.setSystemTime(new Date('2026-10-29T03:30:20Z'));
  try{
   render(<PrimaryDirChartPanel chart={chart}/>);
   await screen.findByLabelText('主限盘步长');
   fireEvent.click(screen.getByRole('combobox',{name:'主限盘步长'}));
   expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(['1y','1mo','1d','1h','4m']);
   fireEvent.click(screen.getByRole('combobox',{name:'主限盘步长'}));
   fireEvent.change(screen.getByLabelText('主限盘时区'),{target:{value:'+05:30'}});
   fireEvent.click(screen.getByRole('button',{name:'此刻'}));
   expect((screen.getByLabelText('主限盘日期') as HTMLInputElement).value).toBe('2026-10-29');
   expect((screen.getByLabelText('主限盘时间') as HTMLInputElement).value).toBe('09:00:20');
   expect(screen.getByRole('button',{name:'确定'})).toBeTruthy();
  }finally{vi.useRealTimers()}
 });
 it('月底及闰日按参考端步进至目标月之后的第一天',async()=>{
  render(<PrimaryDirChartPanel chart={chart}/>);
  await screen.findByLabelText('主限盘步长');
  const date=screen.getByLabelText('主限盘日期') as HTMLInputElement;
  fireEvent.change(date,{target:{value:'2024-01-31'}});
  fireEvent.change(screen.getByLabelText('主限盘时间'),{target:{value:'23:59:37'}});
  chooseSelectValue('主限盘步长','1mo');
  fireEvent.click(screen.getByRole('button',{name:'主限盘向后一步'}));
  expect(date.value).toBe('2024-03-01');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'2024-03-01 23:59:37'})})));
  fireEvent.change(date,{target:{value:'2024-02-29'}});
  chooseSelectValue('主限盘步长','1y');
  fireEvent.click(screen.getByRole('button',{name:'主限盘向前一步'}));
  expect(date.value).toBe('2023-03-01');
 });
 it('向前步进可到出生瞬间但不能越过，按出生及目标时区比较',async()=>{
  render(<PrimaryDirChartPanel chart={chart}/>);
  await screen.findByLabelText('主限盘步长');
  const date=screen.getByLabelText('主限盘日期') as HTMLInputElement;
  const time=screen.getByLabelText('主限盘时间') as HTMLInputElement;
  fireEvent.change(date,{target:{value:'1990-01-01'}});
  fireEvent.change(time,{target:{value:'04:04:00'}});
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'1990-01-01 04:04:00',dirZone:'+00:00'})})));
  fireEvent.click(screen.getByRole('button',{name:'主限盘向前一步'}));
  expect(time.value).toBe('04:00:00');
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'1990-01-01 04:00:00'})})));
  const count=rpc.mock.calls.length;
  fireEvent.click(screen.getByRole('button',{name:'主限盘向前一步'}));
  expect(date.value).toBe('1990-01-01');expect(time.value).toBe('04:00:00');expect(rpc).toHaveBeenCalledTimes(count);
 });
 it('退一年进入 1582 年改历缺日时与参考端一样落在改历后',async()=>{
  const historical={...chart,params:{...chart.params,date:'1500/01/01'}};
  render(<PrimaryDirChartPanel chart={historical}/>);
  const date=await screen.findByLabelText('主限盘日期') as HTMLInputElement;
  fireEvent.change(date,{target:{value:'1583-10-10'}});
  chooseSelectValue('主限盘步长','1y');
  fireEvent.click(screen.getByRole('button',{name:'主限盘向前一步'}));
  expect(date.value).toBe('1582-10-20');
 });
 it('确定当前时间可重新请求并从失败状态恢复',async()=>{
  rpc.mockRejectedValueOnce(new Error('网络失败')).mockResolvedValue(response());
  render(<PrimaryDirChartPanel chart={chart}/>);
  await screen.findByText('网络失败');
  fireEvent.click(screen.getByRole('button',{name:'确定'}));
  await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
  await waitFor(()=>expect(document.querySelector('[data-chart="主限"]')).toBeTruthy());
  expect(screen.queryByText('网络失败')).toBeNull();
 });
 it('主限表为空或同步版本缺失时应允许计算，空结果不能显示已同步',async()=>{
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?{pd:[]}:response());
  render(<PrimaryDirChartPanel chart={chart}/>);
  const button=await screen.findByRole('button',{name:'计算'});
  expect((button as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(button);
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'primary_direction'})));
  await waitFor(()=>expect((screen.getByRole('button',{name:'重新计算'}) as HTMLButtonElement).disabled).toBe(false));
 });
 it('同步版本、参数和非空主限表齐全时显示已同步',async()=>{
  const synced={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdTimeKey:'Ptolemy',pdtype:0,pdSyncRev:PD_SYNC_REV},predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}};
  render(<PrimaryDirChartPanel chart={synced}/>);
  expect((await screen.findByRole('button',{name:'已同步'}) as HTMLButtonElement).disabled).toBe(true);
 });
 it('世俗几何升级后不把旧版持久化主限表当作已同步',async()=>{
  const old={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdTimeKey:'Ptolemy',pdtype:1,pdSyncRev:'pd_method_sync_v26'},predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','M','1991-01-01 12:00:00']]}};
  render(<PrimaryDirChartPanel chart={old}/>);
  expect((await screen.findByRole('button',{name:'计算'}) as HTMLButtonElement).disabled).toBe(false);
  expect(screen.queryByRole('button',{name:'已同步'})).toBeNull();
 });
 it('释放框架修正后重新读取旧版缓存的首个事件，而非标记同步',async()=>{
  const old={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdProjection:'topocentric',pdFrame:'alcabitius',pdFramework:'release',pdTimeKey:'Ptolemy',pdtype:4,pdSyncRev:'pd_method_sync_v33'},predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','M','1991-01-01 12:00:00']]}};
  const settings=readOriginalPdSettings(old,{},false);
  writePdSession(chart.params,settings,1);
  const session=JSON.parse(sessionStorage.getItem('xuanyu.primary.settings.session.v1')!);
  session.applied.revision='pd_method_sync_v33';
  sessionStorage.setItem('xuanyu.primary.settings.session.v1',JSON.stringify(session));
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?
   {pd:[[2,'N_Moon_0','N_Sun_0','Z','1993-03-04 05:06:07']]}:response());
  render(<PrimaryDirChartPanel chart={old}/>);
  expect(await screen.findByRole('button',{name:'计算'})).toBeEnabled();
  expect(screen.queryByRole('button',{name:'已同步'})).toBeNull();
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdFramework:'release',pdProjection:'topocentric',pdtype:4})})));
  await waitFor(()=>expect((screen.getByLabelText('主限盘日期') as HTMLInputElement).value).toBe('1993-03-04'));
 });
 it('旧版空主限表升级后也重新读取首个事件',async()=>{
  const old={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdProjection:'topocentric',pdFrame:'alcabitius',pdFramework:'release',pdTimeKey:'Ptolemy',pdtype:4,pdSyncRev:'pd_method_sync_v33'}};
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?
   {pd:[[2,'N_Moon_0','N_Sun_0','Z','1993-03-04 05:06:07']]}:response());
  render(<PrimaryDirChartPanel chart={old}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'primary_direction'})));
  await waitFor(()=>expect((screen.getByLabelText('主限盘日期') as HTMLInputElement).value).toBe('1993-03-04'));
 });
 it('当前版空结果在共享设置变化后重新读取事件',async()=>{
  const empty={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdtype:0,pdPromAspectLat:0,pdSyncRev:PD_SYNC_REV}};
  writePdSession(chart.params,{pdPromAspectLat:2});
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?
   {pd:[[2,'N_Moon_0','N_Sun_0','Z','1993-03-04 05:06:07']]}:response());
  render(<PrimaryDirChartPanel chart={empty}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_direction',params:expect.objectContaining({pdPromAspectLat:2})})));
  await waitFor(()=>expect((screen.getByLabelText('主限盘日期') as HTMLInputElement).value).toBe('1993-03-04'));
 });
 it('修改弧算法后还原原选项，保持同一组合的同步状态',async()=>{
  const synced={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdProjection:'placidus',pdFrame:'placidus',pdTimeKey:'Ptolemy',pdtype:0,pdSyncRev:PD_SYNC_REV},predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}};
  render(<PrimaryDirChartPanel chart={synced}/>);
  expect((await screen.findByRole('button',{name:'已同步'}) as HTMLButtonElement).disabled).toBe(true);
  chooseSelectValue('主限盘弧算法','topocentric');
  expect((screen.getByRole('button',{name:'重新计算'}) as HTMLButtonElement).disabled).toBe(false);
  chooseSelectValue('主限盘弧算法','placidus');
  expect((screen.getByRole('button',{name:'已同步'}) as HTMLButtonElement).disabled).toBe(true);
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   method:'primary_directed_chart',params:expect.objectContaining({pdMethod:'core_alchabitius',pdProjection:'placidus',pdFrame:'placidus'})})));
 });
 it('状态显示选用方法、钥匙、方向以及角度分度',async()=>{
  render(<PrimaryDirChartPanel chart={chart}/>);
  await waitFor(()=>expect(statusRow('主限法年龄')).toHaveTextContent('10度0分'));
  expect(statusRow('弧算法')).toBeTruthy();
  expect(statusRow('盘面宫制')).toBeTruthy();
  expect(statusRow('盘面度数换算')).toBeTruthy();
  chooseSelectValue('向运方向','converse');
  expect(statusRow('向运方向')).toHaveTextContent('逆向 Converse');
  expect(statusRow('外圈时间')).toHaveTextContent('1990-01-02 12:00:00');
 });
 it('修改草稿时显示年表已应用的配置，重算后更新提示',async()=>{
  rpc.mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'?{pd:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}:response());
  const synced={...chart,params:{...chart.params,pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdtype:0,pdSyncRev:PD_SYNC_REV},predictives:{primaryDirection:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}};
  render(<PrimaryDirChartPanel chart={synced}/>);
  expect(await screen.findByRole('button',{name:'已同步'})).toBeTruthy();
  expect(statusTable().queryByRole('row',{name:/^主限法表格已应用 /})).toBeNull();
  chooseSelectValue('主限盘宫制','koch');
  expect(statusRow('主限法表格已应用')).toHaveTextContent('Ptolemy（半弧） · Alcabitius / Ptolemy');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'已同步'})).toBeTruthy());
  expect(statusTable().queryByRole('row',{name:/^主限法表格已应用 /})).toBeNull();
  chooseSelectValue('度数换算','Naibod');
  expect(statusRow('主限法表格已应用')).toHaveTextContent('Ptolemy（半弧） · Koch / Ptolemy');
 });
 it('主限双盘采用原版默认星曜，并在星曜选择为空时仍保留盘面',async()=>{
  const points=[{id:'Asc',lon:10},{id:'Sun',lon:95.25},{id:'Uranus',lon:180}];
  const sample={...chart,chart:{objects:points,houses}};
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects:points,houses}});
  const view=render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(document.querySelector('[data-chart="主限"][data-body="Sun"]')).toBeTruthy());
  expect(document.querySelector('[data-chart="主限"][data-body="Uranus"]')).toBeNull();
  expect(document.querySelector('[data-chart="主限"][data-body="Sun"] [data-point-position]')?.textContent).toContain('5º');
  expect(document.querySelector('[data-chart="主限"][data-body="Sun"] [data-point-position]')?.getAttribute('data-point-position')).toBe('5° ♋ 15′');
  // 参考盘面以第一宫宫头为基准，黄经 95.25° 落在左下侧。
  const sunGlyph=document.querySelector('[data-chart="主限"][data-body="Sun"] [data-point-glyph]')!;
  expect(Number(sunGlyph.getAttribute('data-glyph-y')??sunGlyph.getAttribute('y'))).toBeGreaterThan(240);
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Uranus']));
  fireEvent(window,new Event('xuanyu:astro-visible-stars-changed'));
  await waitFor(()=>expect(document.querySelectorAll('[data-body="Uranus"]')).toHaveLength(2));
  expect(document.querySelector('[data-body="Sun"]')).toBeNull();
  localStorage.setItem('xuanyu.astro.visibleStars','[]');view.unmount();
  render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(screen.getByRole('img',{name:'主限法双盘：内圈本命，外圈主限'})).toBeTruthy());
  expect(document.querySelectorAll('[data-body]')).toHaveLength(0);
  expect(document.querySelectorAll('[data-house]')).toHaveLength(12);
 });
 it('所选星曜同时筛选两圈，包括默认隐藏的现代星体',async()=>{
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Uranus']));
  const points=[{id:'Asc',lon:10},{id:'Sun',lon:90},{id:'Uranus',lon:180}];
  const sample={...chart,chart:{objects:points,houses}};
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects:points,houses}});
  render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(document.querySelectorAll('[data-body="Uranus"]')).toHaveLength(2));
  expect(document.querySelector('[data-body="Sun"]')).toBeNull();
  const firstHouse=document.querySelector('[data-house="House1"] line');
  expect(Number(firstHouse?.getAttribute('x1'))).toBeLessThan(240);
  expect(Number(firstHouse?.getAttribute('y1'))).toBeCloseTo(240,6);
 });
 it('开启界限环时标出主限上升点所在的界段和实际度数',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,256,1024,8192]));
  const points=[{id:'Asc',lon:10},{id:'Sun',lon:95.25}];
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects:points,houses}});
  render(<PrimaryDirChartPanel chart={{...chart,chart:{objects:points,houses}}}/>);
  await waitFor(()=>expect(document.querySelector('[data-highlight-marker="Asc"]')).toBeTruthy());
  const segment=document.querySelector('[data-highlight-marker="Asc"]')!;
  expect(segment.getAttribute('data-term-sign')).toBe('Aries');
  expect(segment.getAttribute('data-term-owner')).toBe('Venus');
  expect(segment.querySelector('[data-term-marker]')?.getAttribute('data-term-marker')).toBe('10');
 });
 it('接口未返回界系时使用参考端的埃及界，不能误用本命盘设置',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,256,1024,8192]));
  const points=[{id:'Asc',lon:10},{id:'Sun',lon:95.25}];
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects:points,houses}});
  render(<PrimaryDirChartPanel chart={{...chart,params:{...chart.params,termsVariant:1},chart:{objects:points,houses}}}/>);
  await waitFor(()=>expect(document.querySelector('[data-highlight-marker="Asc"]')).toBeTruthy());
  const segment=document.querySelector('[data-highlight-marker="Asc"]')!;
  expect(statusRow('当前上升所在界')).toHaveTextContent('金星界（白羊 6度0分 - 12度0分）');
  expect(segment.getAttribute('data-term-start')).toBe('6');
  expect(segment.getAttribute('data-term-end')).toBe('12');
 });
 it('接口返回界系时状态使用返回值，并在盘面界环标记实际上升度',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,16,32,128,256,1024,8192]));
  const points=[{id:'Asc',lon:13},{id:'Sun',lon:95.25}];
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',params:{termsVariant:1},chart:{objects:points,houses}});
  render(<PrimaryDirChartPanel chart={{...chart,params:{...chart.params,termsVariant:0},chart:{objects:points,houses}}}/>);
  await waitFor(()=>expect(document.querySelector('[data-highlight-marker="Asc"]')).toBeTruthy());
  const segment=document.querySelector('[data-highlight-marker="Asc"]')!;
  expect(statusRow('当前上升所在界')).toHaveTextContent('金星界（白羊 6度0分 - 14度0分）');
  expect(segment.getAttribute('data-term-owner')).toBe('Mercury');
  expect(segment.getAttribute('data-highlight-owner')).toBe('Venus');
  expect(segment.querySelector('[data-term-marker]')?.getAttribute('data-term-marker')).toBe('13');
 });
 it('仅绘制本命返回的可见星曜相位，筛选星曜后同步隐藏相位',async()=>{
  const points=[{id:'Asc',lon:10},{id:'Sun',lon:90},{id:'Moon',lon:180},{id:'Mars',lon:220}];
  const sample={...chart,chart:{objects:points,houses},aspects:{normalAsp:{Sun:{Exact:[],Separative:[],Applicative:[{id:'Moon',asp:90}]}}}};
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects:points,houses}});
  render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(1));
  expect(document.querySelector('[data-natal-aspect]')?.getAttribute('data-natal-aspect')).toBe('Sun:Moon:90');
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(['Sun']));
  fireEvent(window,new Event('xuanyu:astro-visible-stars-changed'));
  await waitFor(()=>expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(0));
 });
 it('相位显示设置为空或未返回原生相位时不画线',async()=>{
  localStorage.setItem('aspects','[]');
  const points=[{id:'Asc',lon:10},{id:'Sun',lon:90},{id:'Moon',lon:180}];
  const sample={...chart,chart:{objects:points,houses},aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:90}]}}}};
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects:points,houses}});
  const view=render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(document.querySelector('[data-body="Sun"]')).toBeTruthy());
  expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(0);
  view.unmount();localStorage.removeItem('aspects');
  render(<PrimaryDirChartPanel chart={{...sample,aspects:undefined}}/>);
  await waitFor(()=>expect(document.querySelector('[data-body="Sun"]')).toBeTruthy());
  expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(0);
 });
 it('星曜和希腊点独立选择，双圈使用各自返回的真实位置并可恢复选择',async()=>{
  const natalPoints=[...objects,{id:'Ceres',lon:77}];
  const sample={...chart,chart:{objects:natalPoints,houses},lots:[{id:'Pars Spirit',lon:40},{id:'Pars Victory',lon:50}]};
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects:natalPoints.map(p=>({...p,lon:p.lon+1})),houses},lots:[{id:'Pars Spirit',lon:81},{id:'Pars Victory',lon:91}]});
  const view=render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(document.querySelector('[data-chart="主限"][data-body="Sun"]')).toBeTruthy());
  expect(document.querySelector('[data-body="Ceres"]')).toBeNull();
  expect(document.querySelector('[data-body="Pars Spirit"]')).toBeNull();
  fireEvent.click(screen.getByText('显示星体与希腊点'));
  fireEvent.click(screen.getByRole('checkbox',{name:'谷神星'}));
  expect(document.querySelectorAll('[data-body="Ceres"]')).toHaveLength(2);
  fireEvent.click(screen.getByRole('tab',{name:'希腊点'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'灵点'}));
  expect(document.querySelector('[data-chart="本命"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('40.000000');
  expect(document.querySelector('[data-chart="主限"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('81.000000');
  expect(document.querySelector('[data-body="Pars Victory"]')).toBeNull();
  expect(JSON.parse(localStorage.getItem('xuanyu.astro.visibleLots')||'null')).toEqual(['Pars Spirit']);
  expect(JSON.parse(localStorage.getItem('xuanyu.astro.visibleStars')||'null')).toContain('Ceres');
  view.unmount();render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(document.querySelectorAll('[data-body="Pars Spirit"]')).toHaveLength(2));
  expect(document.querySelectorAll('[data-body="Ceres"]')).toHaveLength(2);
 });
 it('只在其他盘可用的九个星曜明确禁选',async()=>{
  render(<PrimaryDirChartPanel chart={chart}/>);
  fireEvent.click(await screen.findByText('显示星体与希腊点'));
  // Unavailable points remain exposed as disabled choices.
  expect(screen.getByRole('checkbox',{name:'七政命度点'})).toHaveAttribute('aria-disabled','true');
  expect(screen.getByRole('checkbox',{name:'丘比特'})).toHaveAttribute('aria-disabled','true');
 });
 it('盘面显示选项分别控制两圈度数和本命相位，切换后恢复保存的状态',async()=>{
  const pts=[...objects,{id:'Uranus',lon:120},{id:'Neptune',lon:180}];
  localStorage.setItem('xuanyu.astro.visibleStars',JSON.stringify(pts.map(p=>p.id)));
  const sample={...chart,chart:{objects:pts,houses},aspects:{normalAsp:{Sun:{Exact:[{id:'Uranus',asp:90}],Separative:[],Applicative:[]},Uranus:{Exact:[{id:'Neptune',asp:60}],Separative:[],Applicative:[]}}}};
  rpc.mockResolvedValue({arc:1,date:'1990-01-02 12:00:00',chart:{objects:pts,houses}});
  const view=render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(document.querySelectorAll('[data-point-position]')).toHaveLength(8));
  expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(1);
  fireEvent.click(screen.getByText('盘面显示'));
  fireEvent.click(screen.getByRole('checkbox',{name:'三王星间相位线'}));
  expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(2);
  fireEvent.click(screen.getByRole('checkbox',{name:'相位线'}));
  expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(0);
  fireEvent.click(screen.getByRole('checkbox',{name:'符号盘(隐度数)'}));
  expect(document.querySelectorAll('[data-point-position]')).toHaveLength(0);
  expect(document.querySelectorAll('[data-body]')).toHaveLength(8);
  expect((screen.getByRole('img',{name:'主限法双盘：内圈本命，外圈主限'}) as HTMLElement).style.maxWidth).toBe('100%');
  expect(document.querySelector('[data-chart="本命"][data-body="Sun"] [data-planet-id="Sun"]')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox',{name:'符号盘(隐度数)'}));
  expect(document.querySelectorAll('[data-point-position]')).toHaveLength(8);
  fireEvent.click(screen.getByRole('checkbox',{name:'行星度数'}));
  expect(document.querySelectorAll('[data-point-position]')).toHaveLength(0);
  view.unmount();render(<PrimaryDirChartPanel chart={sample}/>);
  await waitFor(()=>expect(document.querySelectorAll('[data-body]')).toHaveLength(8));
  expect(document.querySelectorAll('[data-point-position]')).toHaveLength(0);
  expect(document.querySelectorAll('[data-natal-aspect]')).toHaveLength(0);
 });
});
