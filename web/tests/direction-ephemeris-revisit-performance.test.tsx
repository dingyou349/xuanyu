import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroEphemerisOriginalPanel} from '../src/direction/AstroEphemerisOriginalPanel';
import {setDirectionCalculationCacheSource} from '../src/direction/directionCalculationCache';
import {__resetTechniqueSnapshots} from '../src/ai/techniqueSnapshots';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const sourceId='ephemeris-revisit';
const chart={calculationId:sourceId,kind:'astrology',params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const view={start:'2026-03-01',end:'2026-03-05',tab:'事件' as const};
const response=(datetime:string)=>({ResultCode:0,Result:{params:{limits:{}},
 ingresses:[{datetime,body:'Sun',toSign:'Cancer',lon:90}],stations:[],lunarPhases:[],eclipses:[],
 transitAspects:[],dailyPositions:[],riseSet:[],phenomena:[],heliacal:[]}});
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();
 setDirectionCalculationCacheSource(null);setDirectionCalculationCacheSource(sourceId);
 rpc.mockReset().mockResolvedValue(response('2026-03-02 10:00:00'));
});
afterEach(()=>{setDirectionCalculationCacheSource(null);__resetTechniqueSnapshots();});

it('星历重进时复用完整结果，手动刷新时重新计算',async()=>{
 const first=render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-02 10:00:00');
 first.unmount();
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-02 10:00:00');
 expect(rpc).toHaveBeenCalledTimes(1);
 rpc.mockResolvedValue(response('2026-03-03 10:00:00'));
 fireEvent.click(screen.getByRole('button',{name:'刷新星历'}));
 await screen.findByText('2026-03-03 10:00:00');
 expect(rpc).toHaveBeenCalledTimes(2);
});

it('星历 AI 刷新后重新进入使用新结果',async()=>{
 const first=render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-02 10:00:00');
 rpc.mockResolvedValue(response('2026-03-03 10:00:00'));
 const detail={module:'ephemeris',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 await waitFor(()=>expect(detail.snapshotText).toContain('2026-03-03'));
 first.unmount();
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('2026-03-03 10:00:00');
 expect(rpc).toHaveBeenCalledTimes(2);
});
