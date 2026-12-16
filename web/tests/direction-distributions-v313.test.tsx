import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {distributionsV313 as oracle} from './fixtures/v313-fixtures';
import {buildDistributionsSnapshotText,distributionRowAt} from '../src/ai/original/predictive/distributionsSnapshot';
import {AstroTermDistributionsPanel} from '../src/direction/AstroTermDistributionsPanel';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart,setDirectionSnapshotSource} from '../src/ai/techniqueSnapshots';
import {chooseOpenValue,chooseSelectValue,openSelect} from './helpers/select';

const native=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:native}));
const sample=oracle.cases[0];
const chart={params:sample.chart.params,result:{chart:{objects:sample.chart.chart.objects}}};
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();native.mockReset();
 native.mockImplementation(async(_endpoint,payload)=>({...sample.result,distSettings:{...sample.result.distSettings,...payload.params}}));});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();});

describe('界推运 3.13',()=>{
 it('南半球读法沿用已排本命来源，并拒绝用相反选项复用旧经度',async()=>{
  const southern={...chart,params:{...chart.params,lat:'33s52',lon:'151e12',southchart:1}};
  const view=render(<AstroTermDistributionsPanel chart={southern} chartParams={{options:{southchart:1}}}/>);
  await screen.findByRole('table',{name:'界推运分配表'});
  expect(native).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   params:expect.objectContaining({southchart:1})
  }));
  view.unmount();native.mockClear();
  render(<AstroTermDistributionsPanel chart={southern} chartParams={{southchart:0}}/>);
  expect(await screen.findByRole('status')).toHaveTextContent('本命南半球读法与当前星盘不一致，需重新排盘');
  expect(native).not.toHaveBeenCalled();
 });
 it('完整快照与参考源码在不同设置和历史日期下逐字一致',()=>{
  for(const c of oracle.cases){
   vi.useFakeTimers();vi.setSystemTime(new Date(c.frozenNow));
   expect(buildDistributionsSnapshotText(c.chart,c.result,c.opts),c.profile).toBe(c.expected);
   vi.useRealTimers();
  }
 });
 it('四项选择、分配星与伙伴星期、保存设置和 AI 快照',async()=>{
  const view=render(<AstroTermDistributionsPanel chart={chart}/>);
  await screen.findByRole('table',{name:'界推运分配表'});
  expect(screen.getByRole('table',{name:'界推运伙伴星期'})).toBeInTheDocument();
  const controls=[
   ['界推运发放点',19,'Moon'],['界推运时间算法',3,'exact'],
   ['界推运年长',3,'julian'],['界推运年限',5,'120'],
  ] as const;
  for(const [label,length,value] of controls){
   openSelect(label);
   expect(screen.getAllByRole('option')).toHaveLength(length);
   chooseOpenValue(value);
  }
  await waitFor(()=>expect(native).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({
   distReleaser:'Moon',distMethod:'exact',distYear:'julian',distYears:120,
  })})));
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('distributions',chart)?.content).toContain('发放点=月亮'));
  expect(resolveTechniqueSnapshotForChart('distributions',{...chart,params:{...chart.params,lon:'121e00'}})).toBeNull();
  view.unmount();render(<AstroTermDistributionsPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'界推运发放点'})).toHaveAttribute('data-value','Moon');
  expect(screen.getByRole('combobox',{name:'界推运年限'})).toHaveAttribute('data-value','120');
 });
 it('两张时期表标出当前时期，结束边界不再算入上一期',async()=>{
  vi.spyOn(Date,'now').mockReturnValue(new Date(sample.frozenNow).getTime());
  render(<AstroTermDistributionsPanel chart={chart}/>);
  const dist=await screen.findByRole('table',{name:'界推运分配表'});
  const partner=screen.getByRole('table',{name:'界推运伙伴星期'});
  const currentDist=dist.querySelectorAll('tbody tr[data-current="true"]');
  const currentPartner=partner.querySelectorAll('tbody tr[data-current="true"]');
  expect(currentDist).toHaveLength(1);
  expect(currentDist[0]).toHaveTextContent('2020-01-07 18:38:51');
  expect(currentPartner).toHaveLength(1);
  expect(currentPartner[0]).toHaveTextContent('2020-01-31 22:37:22');
  expect(screen.getByText(/底色行 = 今日所在期/)).toBeInTheDocument();
  const boundary=new Date(2028,1,12,16,19,33).getTime();
  const before=distributionRowAt(sample.result.dist,boundary-1);
  const after=distributionRowAt(sample.result.dist,boundary);
  expect(before?.endDate).toBe('2028-02-12 16:19:33');
  expect(after?.startDate).toBe(before?.endDate);
 });
 it('刷新事件返回原始完整快照，持久化保留规范化文本',async()=>{
  render(<AstroTermDistributionsPanel chart={chart}/>);
  await screen.findByRole('table',{name:'界推运分配表'});
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('distributions',chart)?.content).toBeTruthy());
  const detail={module:'distributions',snapshotText:''};
  window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText.endsWith('\n')).toBe(true);
  expect(resolveTechniqueSnapshotForChart('distributions',chart)?.content).toBe(detail.snapshotText.trim());
 });
 it('来源门禁改变后刷新不返回旧界推运快照',async()=>{
  const old={...chart,calculationId:'old'},next={...chart,calculationId:'next'};
  setDirectionSnapshotSource(old);
  render(<AstroTermDistributionsPanel chart={old}/>);
  await screen.findByRole('table',{name:'界推运分配表'});
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('distributions',old)).not.toBeNull());
  const detail={module:'distributions',snapshotText:''};
  act(()=>window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot',{detail})));
  expect(detail.snapshotText.trim()).toBe(resolveTechniqueSnapshotForChart('distributions',old)?.content);
  expect(detail.snapshotText).not.toBe('');
  act(()=>setDirectionSnapshotSource(next));
  detail.snapshotText='';
  act(()=>window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot',{detail})));
  expect(detail.snapshotText).toBe('');
 });
 it('界系设置可展开并切换，分配星及星座保留可访问名称',async()=>{
  render(<AstroTermDistributionsPanel chart={chart}/>);
  const table=await screen.findByRole('table',{name:'界推运分配表'});
  expect(table.querySelector('[aria-label="木星"]')).toBeInTheDocument();
  expect(table.querySelector('[aria-label="狮子"]')).toBeInTheDocument();
  fireEvent.click(screen.getByText('界系：埃及界'));
  fireEvent.click(screen.getByRole('radio',{name:'托勒密界·校勘本'}));
  await waitFor(()=>expect(native).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({termsVariant:1})})));
  expect(screen.getByText('界系：托勒密界·校勘本')).toBeInTheDocument();
 });
 it.each([
  ['出生日期',{date:'2000/05/18'}],
  ['出生时间',{birth:'1990-05-18 11:00:00'}],
  ['出生纬度',{lat:'31n15'}],
  ['出生经度',{lon:'121e10'}],
  ['分宫制',{options:{hsys:2}}],
 ])('拒绝本命与返回盘的%s冲突',async(label,params)=>{
  const mixed={...chart,result:{...chart.result,params}};
  render(<AstroTermDistributionsPanel chart={mixed}/>);
  expect(await screen.findByRole('status')).toHaveTextContent(`本命${label}与当前星盘不一致，需重新排盘`);
  expect(native).not.toHaveBeenCalled();
  expect(resolveTechniqueSnapshotForChart('distributions',mixed)).toBeNull();
 });
 it('接受本命与返回盘等值的不同格式',async()=>{
  const equivalent={...chart,result:{...chart.result,params:{
   birth:'1990-05-18 10:00:00',zone:'+0800',lat:30.25,lon:120+10/60,hsys:'0',
  }}};
  render(<AstroTermDistributionsPanel chart={equivalent}/>);
  await screen.findByRole('table',{name:'界推运分配表'});
  expect(native).toHaveBeenCalled();
 });
 it.each([
  ['lahiri','chitrapaksha'],['krishnamurti','kp'],
  ['krishnamurti_vp291','senthilathiban'],['true_citra','true_chitra'],
  ['true_revati','true-revati'],['fagan_bradley','fagan-bradley'],
  ['lahiri_icrc','icrc'],['true_pushya','pushya_paksha'],
  ['true_mula','chandrahari'],['true_sheoran','sheoran'],
  ['jn_bhasin','bhasin'],['galcent_mula_wilhelm','galactic'],
  ['galcent_0sag','galactic_center'],
 ])('恒星岁差别名 %s 和 %s 按同一计算口径处理',async(canonical,alias)=>{
  const equivalent={...chart,params:{...chart.params,zodiacal:1,siderealAyanamsa:canonical},
   result:{...chart.result,params:{zodiacal:1,siderealAyanamsa:alias}}};
  render(<AstroTermDistributionsPanel chart={equivalent} chartParams={{siderealAyanamsa:alias}}/>);
  await screen.findByRole('table',{name:'界推运分配表'});
  expect(native).toHaveBeenCalled();
 });
 it('本命缺省回归黄道时拒绝恒星黄道返回盘',async()=>{
  const mixed={...chart,result:{...chart.result,params:{zodiacal:1}}};
  render(<AstroTermDistributionsPanel chart={mixed}/>);
  expect(await screen.findByRole('status')).toHaveTextContent('本命黄道模式与当前星盘不一致，需重新排盘');
  expect(native).not.toHaveBeenCalled();
 });
 it('本命缺省整宫制时拒绝其他宫制返回盘',async()=>{
  const {hsys,...params}=chart.params;
  const mixed={...chart,params,result:{...chart.result,params:{hsys:2}}};
  render(<AstroTermDistributionsPanel chart={mixed}/>);
  expect(await screen.findByRole('status')).toHaveTextContent('本命分宫制与当前星盘不一致，需重新排盘');
  expect(native).not.toHaveBeenCalled();
 });
 it('本命缺省 Lahiri 岁差时拒绝其他恒星岁差返回盘',async()=>{
  const mixed={...chart,params:{...chart.params,zodiacal:1},result:{...chart.result,params:{zodiacal:1,siderealAyanamsa:'fagan_bradley'}}};
  render(<AstroTermDistributionsPanel chart={mixed}/>);
  expect(await screen.findByRole('status')).toHaveTextContent('本命岁差制与当前星盘不一致，需重新排盘');
  expect(native).not.toHaveBeenCalled();
 });
 it('换盘和新设置不允许旧请求写入快照，失败可重试',async()=>{
  const pending:Array<{resolve:(v:any)=>void;reject:(e:Error)=>void}>=[];
  native.mockImplementation(()=>new Promise((resolve,reject)=>pending.push({resolve,reject})));
  const view=render(<AstroTermDistributionsPanel chart={chart}/>);
  await waitFor(()=>expect(pending).toHaveLength(1));
  chooseSelectValue('界推运时间算法','qisma');
  await waitFor(()=>expect(pending).toHaveLength(2));
  pending[1].resolve({...sample.result,distSettings:{...sample.result.distSettings,distMethod:'qisma'}});
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('distributions',chart)?.content).toContain('Qisma'));
  pending[0].resolve(sample.result);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('distributions',chart)?.content).toContain('Qisma'));
  const next={...chart,params:{...chart.params,date:'1991/05/18'}};
  view.rerender(<AstroTermDistributionsPanel chart={next}/>);
  await waitFor(()=>expect(pending).toHaveLength(3));
  expect(resolveTechniqueSnapshotForChart('distributions',chart)).toBeNull();
  pending[2].reject(Error('网络故障'));
  expect(await screen.findByRole('alert')).toHaveTextContent('网络故障');
  fireEvent.click(screen.getByRole('button',{name:'重试'}));
  await waitFor(()=>expect(pending).toHaveLength(4));
 });
});
