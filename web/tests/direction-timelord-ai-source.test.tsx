import React from 'react';
import {beforeEach,describe,expect,it} from 'vitest';
import {render,waitFor} from '@testing-library/react';
import {year129V313 as oracle} from './fixtures/v313-fixtures';
import {AstroYearSystem129OriginalPanel} from '../src/direction/AstroYearSystem129OriginalPanel';
import {AstroBalbillusOriginalPanel} from '../src/direction/AstroBalbillusOriginalPanel';
import {AstroLunationPhasePanel} from '../src/direction/AstroLunationPhasePanel';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart,saveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {extractChartTechniqueContext} from '../src/aiTechniqueContext';

beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();});

describe('3.13 时主运期的 AI 快照来源',()=>{
 it.each([
  ['yearsystem129',AstroYearSystem129OriginalPanel],
  ['balbillus',AstroBalbillusOriginalPanel],
  ['lunationphase',AstroLunationPhasePanel],
 ] as const)('%s 仅把当前命盘的真实运期挂载到 AI',async(key,Panel)=>{
  const chart={...oracle.charts[0],kind:'astrology'};
  const other={...chart,params:{...chart.params,lon:121}};
  saveTechniqueSnapshot(key,'旧版无来源记录');
  expect(extractChartTechniqueContext(chart,[key]).fullText).not.toContain('旧版无来源记录');
  const view=render(<Panel chart={chart}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart(key,chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
  const record=resolveTechniqueSnapshotForChart(key,chart)!;
  expect(extractChartTechniqueContext(chart,[key]).fullText).toContain(record.content);
  expect(resolveTechniqueSnapshotForChart(key,other)).toBeNull();
  expect(extractChartTechniqueContext(other,[key]).fullText).not.toContain(record.content);
  view.rerender(<Panel chart={{...other,chart:{objects:[]}}}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot(key)?.invalidated).toBe(true));
  expect(resolveTechniqueSnapshotForChart(key,other)).toBeNull();
  view.rerender(<Panel chart={other}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart(key,other)?.meta?.sourceSignature).toBe(sourceSignature(other)));
  expect(resolveTechniqueSnapshotForChart(key,chart)).toBeNull();
 });
});
