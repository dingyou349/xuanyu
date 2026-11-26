import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,render,screen,waitFor} from '@testing-library/react';
import {agepointV313 as oracle} from './fixtures/v313-fixtures';
import {buildAgePointSnapshotText} from '../src/ai/original/predictive/agePointSnapshot';
import {AstroAgePointOriginalPanel} from '../src/direction/AstroAgePointOriginalPanel';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart,setDirectionSnapshotSource} from '../src/ai/techniqueSnapshots';
import {chooseOpenValue,chooseSelectValue,openSelect} from './helpers/select';

const native=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:native}));
const sample=oracle.cases[0];
const split=sample.chart.chart.objects;
const chart={params:sample.chart.params,result:{chart:{
 objects:split.filter(x=>!['Asc','MC','Desc','IC'].includes(x.id)),
 angles:split.filter(x=>['Asc','MC','Desc','IC'].includes(x.id)),
}}};
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();native.mockReset();
 native.mockImplementation(async (_endpoint,payload)=>({...sample.agepoint,settings:{
  apMethod:payload.params.apMethod,apEvents:payload.params.apEvents,
  apYear:payload.params.apYear,apMaxAge:payload.params.apMaxAge,
 }}));
});
afterEach(()=>vi.useRealTimers());

describe('年龄推进点 3.13',()=>{
 it('完整快照等于安装版源码在各口径和历史日期下的输出',()=>{
  for(const c of oracle.cases){
   vi.useFakeTimers();vi.setSystemTime(new Date(c.frozenNow));
   expect(buildAgePointSnapshotText(c.chart,c.agepoint,c.opts),c.profile).toBe(c.expected);
   vi.useRealTimers();
  }
 });

 it('四项设置请求、显示相位与日期、持久化并进入 AI 快照',async()=>{
  const view=render(<AstroAgePointOriginalPanel chart={chart}/>);
  await screen.findByRole('table');
  const controls=[
   ['年龄推进点推进方式',['koch','equal5'],'equal5'],
   ['年龄推进点事件',['full','conj'],'conj'],
   ['年龄推进点年长',['tropical','sidereal'],'sidereal'],
   ['年龄推进点年限',['72','100','120','144'],'120'],
  ] as const;
  for(const [label,expected,value] of controls){
   openSelect(label);
   expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(expected);
   chooseOpenValue(value);
   await waitFor(()=>expect(screen.getByRole('combobox',{name:label})).toHaveAttribute('data-value',value));
  }
  await waitFor(()=>expect(native).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({
   apMethod:'equal5',apEvents:'conj',apYear:'sidereal',apMaxAge:120,
   natalObjects:expect.arrayContaining([{id:'Asc',lon:expect.any(Number)},{id:'IC',lon:expect.any(Number)}]),
  })})));
  expect(screen.getByRole('columnheader',{name:'日期'})).toBeInTheDocument();
  expect(screen.getByRole('columnheader',{name:'事件（穿越岁数）'})).toBeInTheDocument();
  expect(screen.getByText(/关键岁数（合 \/ 冲/)).toBeInTheDocument();
  await waitFor(()=>expect(loadTechniqueSnapshot('agepoint')?.content).toContain('推进方式=等速'));
  expect(resolveTechniqueSnapshotForChart('agepoint',chart)?.content).toContain('推进方式=等速');
  expect(resolveTechniqueSnapshotForChart('agepoint',{...chart,params:{...chart.params,lon:'121e00'}})).toBeNull();
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({
   apMethod:'equal5',apEvents:'conj',apYear:'sidereal',apMaxAge:120,
  });
  view.unmount();render(<AstroAgePointOriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'年龄推进点推进方式'})).toHaveAttribute('data-value','equal5');
  expect(screen.getByRole('combobox',{name:'年龄推进点年限'})).toHaveAttribute('data-value','120');
 });

 it('刷新事件返回未裁剪的原始快照，存储仍保留规范化文本',async()=>{
  render(<AstroAgePointOriginalPanel chart={chart}/>);
  await screen.findByRole('table');
  await waitFor(()=>expect(loadTechniqueSnapshot('agepoint')?.content).toBeTruthy());
  const detail={module:'agepoint',snapshotText:''};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText.endsWith('\n')).toBe(true);
  expect(loadTechniqueSnapshot('agepoint')?.content).toBe(detail.snapshotText.trim());
 });

 it('来源门禁改变后刷新不返回旧年龄点快照',async()=>{
  const old={...chart,calculationId:'old'},next={...chart,calculationId:'next'};
  setDirectionSnapshotSource(old);
  render(<AstroAgePointOriginalPanel chart={old}/>);
  await screen.findByRole('table');
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('agepoint',old)).not.toBeNull());
  const detail={module:'agepoint',snapshotText:''};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  expect(detail.snapshotText.trim()).toBe(loadTechniqueSnapshot('agepoint')?.content);
  expect(detail.snapshotText).not.toBe('');
  act(()=>setDirectionSnapshotSource(next));
  detail.snapshotText='';
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  expect(detail.snapshotText).toBe('');
 });

 it('在窄屏可完整显示较长的推进方式，并随选择切换',async()=>{
  const view=render(<AstroAgePointOriginalPanel chart={chart}/>);
  await screen.findByRole('table');
  const description=()=>view.container.querySelector('.direction-agepoint-choice-description');
  expect(description()).toHaveTextContent('Koch 宫（每宫 6 年，宫内匀速）');
  chooseSelectValue('年龄推进点推进方式','equal5');
  expect(description()).toBeNull();
  chooseSelectValue('年龄推进点推进方式','koch');
  expect(description()).toHaveTextContent('Koch 宫（每宫 6 年，宫内匀速）');
 });

 it('新请求先返回时，旧请求不会覆盖结果或 AI 快照',async()=>{
  const pending:Array<(value:any)=>void>=[];
  native.mockImplementation(()=>new Promise(resolve=>pending.push(resolve)));
  render(<AstroAgePointOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(pending).toHaveLength(1));
  chooseSelectValue('年龄推进点推进方式','equal5');
  await waitFor(()=>expect(pending).toHaveLength(2));
  pending[1]({...sample.agepoint,settings:{...sample.opts,apMethod:'equal5'}});
  await screen.findByRole('table');
  await waitFor(()=>expect(loadTechniqueSnapshot('agepoint')?.content).toContain('推进方式=等速'));
  pending[0](sample.agepoint);
  await waitFor(()=>expect(loadTechniqueSnapshot('agepoint')?.content).toContain('推进方式=等速'));
 });
});
