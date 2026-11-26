import {afterEach,describe,expect,it,vi} from 'vitest';
import React from 'react';
import {render,screen,within} from '@testing-library/react';
import oracle from './fixtures/lunation-v313-oracle.json';
import {buildLunationPhases,buildLunationPhaseSnapshotText,birthJdUtOfChart,progressedElongAtAge,phaseAtAge} from '../src/ai/original/astro/lunationPhase';
import {AstroLunationPhasePanel} from '../src/direction/AstroLunationPhasePanel';

afterEach(()=>vi.useRealTimers());

describe('月相推运 3.13 原版源码与独立星历对照',()=>{
 it.each(oracle.cases)('$name：儒略日、全部边界、年龄与相位',expected=>{
  const chart=oracle.charts.find(item=>item.name===expected.name)!;
  const jd=birthJdUtOfChart(chart);
  if(expected.jd===null)expect(jd).toBeNull();else expect(jd).toBeCloseTo(expected.jd,8);
  const actual=buildLunationPhases(chart,{maxAge:90});
  expect(actual.exact).toBe(expected.result.exact);
  expect(actual.natalElong).toBeCloseTo(expected.result.natalElong!,9);
  expect(actual.natalPhase).toEqual(expected.result.natalPhase);
  expect(actual.timeline).toHaveLength(expected.result.timeline.length);
  actual.timeline.forEach((row:any,i:number)=>{
   const reference=expected.result.timeline[i];
   expect(row.age).toBeCloseTo(reference.age,7);
   expect(row.date).toBe(reference.date);
   expect(row.elong).toBeCloseTo(reference.elong,8);
   expect(row.phase).toEqual(reference.phase);
  });
  expected.ages.forEach(({age,elong,phase})=>{
   expect(progressedElongAtAge(chart,age)).toBeCloseTo(elong,7);
   expect(phaseAtAge(chart,age)).toEqual(phase);
  });
 });
 it('1990 样本每个边界与 Swiss Ephemeris 独立值相差小于 0.002 年',()=>{
  const swiss=[3.22741,6.40773,9.64278,13.25742,17.26097,21.37578,25.3817,29.11646,32.49922,35.70456,39.06759,42.8385,46.92078,50.97466,54.80805,58.37762,61.72677,65.03767,68.57748,72.50097,76.60255,80.51349,84.13697,87.57942];
  const actual=buildLunationPhases(oracle.charts[0],{maxAge:90});
  expect(actual.timeline.slice(1)).toHaveLength(swiss.length);
  actual.timeline.slice(1).forEach((row:any,i:number)=>expect(Math.abs(row.age-swiss[i])).toBeLessThan(0.002));
 });
 it('界面与 AI 使用精算结果；出生时刻不可用时注明平均速率',()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-10-30T12:00:00Z'));
  const ref=oracle.charts[0];
  render(<AstroLunationPhasePanel chart={{params:ref.params,result:{chart:ref.chart}}}/>);
  expect(screen.getByText(/星历逐日精算/)).toBeTruthy();
  expect(within(screen.getByTestId('lunation-current')).getByText(/推运日月差/)).toBeTruthy();
  expect(screen.getAllByTestId('lunation-timeline')[1].textContent).toContain('3.23 岁');
  const exact=buildLunationPhaseSnapshotText(ref,{});
  expect(exact).toContain('按星历逐日精算');
  expect(exact).toContain('3.23 岁');
  const fallback=buildLunationPhaseSnapshotText(oracle.charts[6],{});
  expect(fallback).toContain('出生时刻读不出,按平均速率');
 });
});
