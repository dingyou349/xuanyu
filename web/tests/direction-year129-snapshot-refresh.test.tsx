import React from 'react';
import {act,render} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {year129V313 as oracle} from './fixtures/v313-fixtures';
import {AstroYearSystem129OriginalPanel} from '../src/direction/AstroYearSystem129OriginalPanel';
import {buildYearSystem129SnapshotText} from '../src/ai/original/astro/yearSystem129';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot} from '../src/ai/techniqueSnapshots';

beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-10-29T08:15:00Z'));});
afterEach(()=>{vi.useRealTimers();__resetTechniqueSnapshots();});

it('刷新事件返回参考端原始快照，持久化内容仍按参考端去除首尾空白',()=>{
 const chart=oracle.charts[0];
 render(<AstroYearSystem129OriginalPanel chart={chart}/>);
 const expected=buildYearSystem129SnapshotText(chart,{});
 expect(expected.endsWith('\n')).toBe(true);
 const detail:{module:string;snapshotText?:string}={module:'yearsystem129'};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 expect(detail.snapshotText).toBe(expected);
 expect(loadTechniqueSnapshot('yearsystem129')?.content).toBe(expected.trim());
});
