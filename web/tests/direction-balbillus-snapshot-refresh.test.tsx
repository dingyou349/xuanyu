import React from 'react';
import {act,render} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {balbillusV313 as oracle} from './fixtures/v313-fixtures';
import {AstroBalbillusOriginalPanel} from '../src/direction/AstroBalbillusOriginalPanel';
import {buildMinorSnapshotText} from '../src/ai/original/astro/minorSnapshotPersist';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,setDirectionSnapshotSource} from '../src/ai/techniqueSnapshots';

beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-10-29T08:15:00Z'));});
afterEach(()=>{vi.useRealTimers();__resetTechniqueSnapshots();});

it('刷新事件返回参考端原始快照，持久化内容仍按参考端去除首尾空白',()=>{
 const chart=oracle.charts[0];
 render(<AstroBalbillusOriginalPanel chart={chart}/>);
 const expected=buildMinorSnapshotText('balbillus',{params:chart.params,result:{chart:chart.chart}});
 expect(expected.endsWith('\n')).toBe(true);
 const detail:{module:string;snapshotText?:string}={module:'balbillus'};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 expect(detail.snapshotText).toBe(expected);
 expect(loadTechniqueSnapshot('balbillus')?.content).toBe(expected.trim());
});

it('旧来源不向刷新请求返回已被门禁拒绝的快照',()=>{
 const old={...oracle.charts[0],calculationId:'old'};
 const current={...oracle.charts[0],calculationId:'current'};
 setDirectionSnapshotSource(current);
 render(<AstroBalbillusOriginalPanel chart={old}/>);
 const detail:{module:string;snapshotText?:string}={module:'balbillus'};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 expect(detail.snapshotText||'').toBe('');
 expect(loadTechniqueSnapshot('balbillus')).toBeNull();
});
