import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {render,screen} from '@testing-library/react';
import {AstroLunationPhasePanel} from '../src/direction/AstroLunationPhasePanel';
import {buildLunationPhases} from '../src/ai/original/astro/lunationPhase';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot} from '../src/ai/techniqueSnapshots';

const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{objects:[{id:'Sun',lon:15},{id:'Moon',lon:90}]}}};
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();});
afterEach(()=>vi.useRealTimers());

describe('月相推运 v3.12',()=>{
 it('固定 90 年展示本命、当前月相、八相和高亮时间轴',()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date(2026,0,1,12,0,0));
  render(<AstroLunationPhasePanel chart={chart}/>);
  expect(screen.queryByLabelText('月相推运上限年龄')).toBeNull();
  expect(screen.getByTestId('lunation-natal').textContent).toContain('娥眉月');
  expect(screen.getByTestId('lunation-current').textContent).toContain('26.0 岁');
  expect(screen.getAllByTestId('lunation-phase')).toHaveLength(8);
  expect(screen.getAllByTestId('lunation-phase').filter(e=>e.className.includes('is-current'))).toHaveLength(1);
  const rows=screen.getAllByTestId('lunation-timeline');
  expect(rows[0].textContent).toContain('0.00 岁·本命');
  expect(rows[0].textContent).toContain('2000-01-01');
  expect(rows.filter(e=>e.className.includes('is-current'))).toHaveLength(1);
  expect(rows.at(-1)!.textContent).not.toContain('90.0 岁');
 });
 it('无日期仍展示本命与时间轴，有历史日期按民用历显示',()=>{
  const dateLess={params:{},chart:{objects:chart.result.chart.objects}};
  const view=render(<AstroLunationPhasePanel chart={dateLess}/>);
  expect(screen.getByTestId('lunation-natal').textContent).toContain('75.0°');
  expect(screen.queryByTestId('lunation-current')).toBeNull();
  expect(screen.getAllByTestId('lunation-timeline')[0].textContent).toContain('-');
  view.rerender(<AstroLunationPhasePanel chart={{...dateLess,params:{birth:'-0044-03-15 12:00:00'}}}/>);
  expect(screen.getAllByTestId('lunation-timeline')[0].textContent).toContain('-0044-03-15');
 });
 it('真实日月或座内度数可用，无效黄经不推定为零',()=>{
  const input={params:{},chart:{objects:[{id:'Sun',lon:'bad',sign:'Aries',signlon:15},{id:'Moon',sign:'Cancer',signlon:0}]}};
  const view=render(<AstroLunationPhasePanel chart={input}/>);
  expect(screen.getByTestId('lunation-natal').textContent).toContain('75.0°');
  view.rerender(<AstroLunationPhasePanel chart={{params:{},chart:{objects:[{id:'Sun',lon:''},{id:'Moon',lon:90}]}}}/>);
  expect(screen.queryByTestId('lunation-phase')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('缺日月黄经数据，无法推算。请确认本命盘已排出。');
 });
 it('AI 和 UI 使用相同日期运期，换盘及刷新快照使用新资料',()=>{
  const view=render(<AstroLunationPhasePanel chart={chart}/>);
  const next={params:{date:'2010-01-01',time:'12:00:00'},chart:{objects:[{id:'Sun',lon:10},{id:'Moon',lon:100}]}};
  view.rerender(<AstroLunationPhasePanel chart={next}/>);
  const detail:{module:string;snapshotText?:string}={module:'lunationphase'};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText).toContain('2010-01-01');
  expect(loadTechniqueSnapshot('lunationphase')?.content).toContain('上弦月');
  expect(screen.getAllByTestId('lunation-timeline')[0].textContent).toContain('2010-01-01');
  const history=buildLunationPhases({params:{birth:'-0044-03-15 12:00:00'},chart:{objects:next.chart.objects}},{});
  expect(history.timeline[0].date).toBe('-0044-03-15');
 });
});
