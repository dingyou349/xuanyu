import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroPrenatalSyzygyOriginalPanel} from '../src/direction/AstroPredictiveOriginalPanels';
import {setDirectionCalculationCacheSource} from '../src/direction/directionCalculationCache';
import {__resetTechniqueSnapshots} from '../src/ai/techniqueSnapshots';

const backend=vi.hoisted(()=>({event:vi.fn(),chart:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:backend.event}));
vi.mock('../src/platform/tauriBridge',()=>({calculateChartNative:backend.chart}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=> <div>产前完整盘</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const source='prenatal-revisit';
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[{id:'Sun',lon:278.1,sign:'Capricorn',signlon:8.1},
 {id:'Moon',lon:278.2,sign:'Capricorn',signlon:8.2}];
const chart:any={calculationId:source,kind:'astrology',params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24'},
 result:{chart:{objects,houses}}};
const event=(date='1999-12-30')=>({type:'new',jd:2451543.1,datetime:`${date} 22:57:00`,date,time:'22:57:00',
 sunLon:278.1,moonLon:278.2,daysBeforeBirth:1.23,hylegBody:'Sun',hylegDegree:278.1,hylegSign:'Capricorn',hylegSignlon:8.1});
const full={result:{chart:{objects,houses}}};
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();setDirectionCalculationCacheSource(null);setDirectionCalculationCacheSource(source);
 backend.event.mockReset().mockResolvedValue(event());backend.chart.mockReset().mockResolvedValue(full);
});
afterEach(()=>setDirectionCalculationCacheSource(null));

it('产前朔望回访复用时刻和完整盘，更换本命盘时重新计算',async()=>{
 const first=render(<AstroPrenatalSyzygyOriginalPanel chart={chart}/>);
 await screen.findByText('产前完整盘');
 first.unmount();
 const second=render(<AstroPrenatalSyzygyOriginalPanel chart={chart}/>);
 await screen.findByText('产前完整盘');
 expect(backend.event).toHaveBeenCalledTimes(1);
 expect(backend.chart).toHaveBeenCalledTimes(1);
 const next={...chart,calculationId:'another-natal'};
 setDirectionCalculationCacheSource(next.calculationId);
 second.rerender(<AstroPrenatalSyzygyOriginalPanel chart={next}/>);
 await waitFor(()=>expect(backend.chart).toHaveBeenCalledTimes(2));
 expect(backend.event).toHaveBeenCalledTimes(2);
});

it('AI 刷新重新计算两步，回访展示刷新后的时刻',async()=>{
 const first=render(<AstroPrenatalSyzygyOriginalPanel chart={chart}/>);
 await screen.findByText('产前完整盘');
 backend.event.mockResolvedValue(event('1999-12-29'));
 const detail={module:'prenatalsyzygy',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 await waitFor(()=>expect(detail.snapshotText).toContain('1999-12-29'));
 expect(backend.event).toHaveBeenCalledTimes(2);
 expect(backend.chart).toHaveBeenCalledTimes(2);
 first.unmount();
 render(<AstroPrenatalSyzygyOriginalPanel chart={chart}/>);
 await screen.findByText('1999-12-29 22:57:00');
 await screen.findByText('产前完整盘');
 expect(backend.event).toHaveBeenCalledTimes(2);
 expect(backend.chart).toHaveBeenCalledTimes(2);
});

it('失败的朔望时刻不缓存，重试后得到完整盘',async()=>{
 backend.event.mockResolvedValueOnce({type:null}).mockResolvedValue(event());
 render(<AstroPrenatalSyzygyOriginalPanel chart={chart}/>);
 await screen.findByRole('alert');
 fireEvent.click(screen.getByRole('button',{name:'重试产前朔望'}));
 await screen.findByText('产前完整盘');
 expect(backend.event).toHaveBeenCalledTimes(2);
 expect(backend.chart).toHaveBeenCalledTimes(1);
});

it('不完整的衍生盘不复用，回访时重试完整盘',async()=>{
 backend.chart.mockResolvedValueOnce({result:{chart:{objects,houses:[]}}}).mockResolvedValue(full);
 const first=render(<AstroPrenatalSyzygyOriginalPanel chart={chart}/>);
 await screen.findByText('求得产前朔望后显示完整盘');
 first.unmount();
 render(<AstroPrenatalSyzygyOriginalPanel chart={chart}/>);
 await screen.findByText('产前完整盘');
 expect(backend.event).toHaveBeenCalledTimes(1);
 expect(backend.chart).toHaveBeenCalledTimes(2);
});
