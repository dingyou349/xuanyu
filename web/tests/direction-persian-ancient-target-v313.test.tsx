import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import fixtures from './fixtures/ai-minor-fixtures.json';
import {setTimedMoment} from './helpers/timedPredictive';

const api=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:api}));
const src=(fixtures as any).cases.balbillus.chartObj;
const chart={params:{...src.params,birth:'-300-04-09 10:00:00',date:'-0300/04/09',time:'10:00:00',ad:-1},result:{chart:src.chart}};
const response={ageYears:10,rateKey:'persian',direction:'direct',chart:{objects:[{id:'Sun',lon:36}],aspects:[]},natalChart:{chart:{objects:[{id:'Sun',lon:10}],houses:[]}}};
beforeEach(()=>{__resetTechniqueSnapshots();localStorage.clear();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-10-31T00:00:00Z'));api.mockReset().mockResolvedValue(response);});
afterEach(()=>vi.useRealTimers());

it.each([
 ['-1','290','4','9','12','0','-290-04-09 12:00'],
 ['-1','1','12','31','23','59','-1-12-31 23:59'],
 ['1','1','1','1','0','0','1-01-01 00:00'],
 ['1','300','4','9','12','0','300-04-09 12:00'],
 ['1','1000','4','9','12','0','1000-04-09 12:00'],
 ['1','2024','4','9','12','0','2024-04-09 12:00'],
 ])('目标年份 %s %s 与参考格式一致地请求和刷新快照',async(era,year,month,day,hour,minute,datetime)=>{
 render(<AstroPersianOriginalPanel chart={chart}/>);
 setTimedMoment('波斯向运',year,month,day,hour,minute,era);
 await waitFor(()=>expect(api).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime})})));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',chart)?.content).toContain(`按推运时间 ${datetime}:00`));
 const detail={module:'persiandirected',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 expect(detail.snapshotText).toContain(`按推运时间 ${datetime}:00`);
 expect(resolveTechniqueSnapshotForChart('persiandirected',chart)?.content).toBe(detail.snapshotText.trim());
});
