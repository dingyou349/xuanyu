import React from 'react';
import {act,render,waitFor} from '@testing-library/react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {AstroPrenatalSyzygyOriginalPanel} from '../src/direction/AstroPredictiveOriginalPanels';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';

const backend=vi.hoisted(()=>({predict:vi.fn(),calculate:vi.fn()}));
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:backend.predict}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>false,calculateChartNative:backend.calculate}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=>null}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=>null}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const natal={kind:'astrology',params:{date:'1990/05/18',time:'10:00:00',zone:'+08:00',
 lat:'30n15',lon:'120e10',hsys:1,zodiacal:0},
 result:{chart:{objects:[{id:'Sun',lon:57},{id:'Moon',lon:180}],houses}}};
const syzygy={type:'new',jd:2448022,datetime:'1990-04-25 12:00:00',date:'1990-04-25',time:'12:00:00',
 sunLon:35,moonLon:35,daysBeforeBirth:23,hylegBody:'Sun',hylegDegree:35,hylegSign:'Taurus',hylegSignlon:5};
const result={date:'2026-05-18 10:00:00',pos:{lat:30.25,lon:120.166667},
 chart:{objects:[{id:'Sun',lon:57}],aspects:[]},dirParams:{zone:'+08:00'},
 dirChart:{chart:{objects:[{id:'Sun',lon:57}],houses},lots:[]}};

beforeEach(()=>{
 localStorage.clear();backend.predict.mockReset();backend.calculate.mockReset();
 backend.predict.mockImplementation(async(_endpoint,args)=>args.method==='prenatal_syzygy'?syzygy:result);
 backend.calculate.mockResolvedValue({result:{chart:{objects:[{id:'Sun',lon:35}],houses}}});
});

describe('星运旧档案古典设置来源',()=>{
 it.each(['solar','lunar','transits'] as const)('%s 顶层空交点覆盖嵌套真交点',async(method)=>{
  const source={...natal,params:{...natal.params,westNodeType:null,options:{westNodeType:'true'}}};
  const panel=method==='transits'?<AstroGivenYearOriginalPanel chart={source} chartParams={source.params}/>:
   <AstroSolarLunarReturnOriginalPanel type={method} chart={source} chartParams={source.params}/>;
  render(panel);
  await waitFor(()=>expect(backend.predict).toHaveBeenCalled());
  expect(backend.predict.mock.calls.at(-1)?.[1].params.westNodeType).toBeNull();
 });
 it.each(['solar','lunar','transits'] as const)('%s 无顶层交点时继承嵌套设置',async(method)=>{
  const source={...natal,params:{...natal.params,options:{westNodeType:'true'}}};
  const panel=method==='transits'?<AstroGivenYearOriginalPanel chart={source} chartParams={source.params}/>:
   <AstroSolarLunarReturnOriginalPanel type={method} chart={source} chartParams={source.params}/>;
  render(panel);
  await waitFor(()=>expect(backend.predict).toHaveBeenCalled());
  expect(backend.predict.mock.calls.at(-1)?.[1].params.westNodeType).toBe('true');
 });
 it('产前朔望完整盘与刷新快照继承顶层空交点的默认值',async()=>{
  const source={...natal,params:{...natal.params,westNodeType:null,options:{westNodeType:'true'}}};
  render(<AstroPrenatalSyzygyOriginalPanel chart={source}/>);
  await waitFor(()=>expect(backend.calculate).toHaveBeenCalledTimes(1));
  expect(backend.calculate.mock.calls[0][0].params).not.toHaveProperty('westNodeType');
  const detail:{module:string;snapshotText?:string}={module:'prenatalsyzygy'};
  act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
  await waitFor(()=>expect(backend.calculate).toHaveBeenCalledTimes(2));
  expect(backend.calculate.mock.calls[1][0].params).not.toHaveProperty('westNodeType');
 });
 it('产前朔望缺少顶层交点时继承嵌套设置',async()=>{
  const source={...natal,params:{...natal.params,options:{westNodeType:'true'}}};
  render(<AstroPrenatalSyzygyOriginalPanel chart={source}/>);
  await waitFor(()=>expect(backend.calculate).toHaveBeenCalled());
  expect(backend.calculate.mock.calls[0][0].params.westNodeType).toBe('true');
 });
});
