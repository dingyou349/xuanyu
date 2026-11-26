import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,render,waitFor} from '@testing-library/react';
import {NativeDirectionBoard as AstroDirectBoard} from './support/nativeDirectionHarness';
import {calculateChartNative} from '../src/platform/tauriBridge';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';
import {natalChatObjFrom} from '../src/ai/original/predictive/panelAdapters';
import {buildPredictiveBirthHeaderLines} from '../src/ai/original/astro/astroAiSnapshot';

vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:vi.fn(()=>false),invokeUniversalBackendRpc:vi.fn(async()=>({})),
 calculateChartNative:vi.fn(async(body:any)=>({kind:'astrology',name:body.name,params:body.params,
  result:{params:{birth:`${String(body.params.date).replace(/\//g,'-')} ${body.params.time}`},
   chart:{objects:[{id:'Sun',lon:280}],houses:[]}}})),
}));

describe('automatic natal historical years',()=>{
 beforeEach(()=>{localStorage.clear();vi.mocked(calculateChartNative).mockClear();});
 afterEach(()=>{cleanup();localStorage.clear();});
 it.each([
  ['-0300-07-05','-300-07-05'],
  ['0001-01-05','1-01-05'],
  ['1990-05-18','1990-05-18'],
 ])('uses reference year %s as %s in the request and predictive snapshot',async(date,referenceDate)=>{
  const onChart=vi.fn();
  const profile={...DEFAULT_PROFILES[0],date,time:'12:00:00'};
  render(<AstroDirectBoard chart={null} activeProfile={profile} onEffectiveChartChange={onChart}/>);
  await waitFor(()=>expect(onChart.mock.calls.some(([chart])=>chart?.result?.chart?.objects?.length)).toBe(true));
  const chart=onChart.mock.calls.find(([value])=>value?.result?.chart?.objects?.length)?.[0];
  expect(buildPredictiveBirthHeaderLines(natalChatObjFrom(chart))).toContain(`出生时间：${referenceDate} 12:00:00`);
  expect(chart.params.date).toBe(referenceDate);
  expect(chart.params.birth).toBe(`${referenceDate} 12:00:00`);
  expect(chart.params.options).toMatchObject({date:referenceDate,birth:`${referenceDate} 12:00:00`});
 });
});
