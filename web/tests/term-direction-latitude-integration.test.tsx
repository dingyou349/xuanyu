import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render,screen,waitFor} from '@testing-library/react';
import {calculateChartNative} from '../src/platform/tauriBridge';
import {AstroTermDistributionsPanel} from '../src/direction/AstroTermDistributionsPanel';

const native=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:native}));
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});

it('uses the coordinates actually calculated by the native chart for term distributions',async()=>{
 const input={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'31.2345',lon:'121.4567',latitude:31.2345,longitude:121.4567,hsys:0,zodiacal:0,options:{lat:'31.2345',lon:'121.4567',custom:'kept'}};
 const original=structuredClone(input);
 const result={params:{birth:'1990/01/01 12:00:00',zone:'+08:00',lat:31+14/60,lon:121+27/60,hsys:0,zodiacal:'Tropical'},chart:{objects:[{id:'Sun',lon:12},{id:'Asc',lon:25}]}};
 const fetchMock=vi.fn(async(_input:RequestInfo | URL,_init?:RequestInit)=>({ok:true,json:async()=>({response:{ResultCode:0,Result:result}})}));
 vi.stubGlobal('fetch',fetchMock);
 native.mockResolvedValue({dist:[],distSettings:{}});
 const chart=await calculateChartNative<any>({kind:'astrology',name:'test',params:input,fullAstrology:true});
 expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).params).toMatchObject({lat:'31n14',lon:'121e27'});
 expect(chart.params).toMatchObject({lat:'31n14',lon:'121e27',latitude:31+14/60,longitude:121+27/60,options:{lat:'31n14',lon:'121e27',custom:'kept'}});
 expect(input).toEqual(original);
 render(<AstroTermDistributionsPanel chart={chart} chartParams={chart.params}/>);
 await waitFor(()=>expect(native).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method:'term_distributions',params:expect.objectContaining({lat:'31n14',lon:'121e27'})})));
 expect(screen.queryByText(/本命出生纬度与当前星盘不一致/)).toBeNull();
});

it('still rejects an actual coordinate change',async()=>{
 const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'31n14',lon:'121e27'},result:{params:{lat:31+14/60,lon:121+27/60},chart:{objects:[{id:'Asc',lon:25}]}}};
 render(<AstroTermDistributionsPanel chart={chart} chartParams={{lat:'31n15'}}/>);
 expect(await screen.findByRole('status')).toHaveTextContent('本命出生纬度与当前星盘不一致，需重新排盘');
 expect(native).not.toHaveBeenCalled();
});

it('preserves explicit DMS seconds and southern and western signs',async()=>{
 const input={date:'1990/01/01',time:'12:00:00',zone:'+00:00',lat:'33s52:12.5',lon:'151w13:30',zodiacal:0};
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({response:{ResultCode:0,Result:{params:{zodiacal:'Tropical'},chart:{objects:[{id:'Sun',lon:12}]}}}})})));
 const chart=await calculateChartNative<any>({kind:'astrology',name:'test',params:input,fullAstrology:true});
 expect(chart.params).toMatchObject({lat:input.lat,lon:input.lon,latitude:-(33+52/60+12.5/3600),longitude:-(151+13/60+30/3600)});
});

it.each([
 [{options:{lat:'31.2345',lon:'121.4567'}}, {lat:'31.2345',lon:'121.4567'}],
 [{latitude:32,longitude:122,options:{lat:'31.2345',lon:'121.4567'}}, {lat:'31.2345',lon:'121.4567'}],
])('records the effective flattened coordinate aliases before rounding',async(extra,expected)=>{
 const input={date:'1990/01/01',time:'12:00:00',zone:'+00:00',zodiacal:0,...extra};
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({response:{ResultCode:0,Result:{params:{zodiacal:'Tropical'},chart:{objects:[{id:'Sun',lon:12}]}}}})})));
 const chart=await calculateChartNative<any>({kind:'astrology',name:'test',params:input,fullAstrology:true});
 expect(chart.sourceCoordinates).toEqual(expected);
 expect(chart.params).toMatchObject({lat:'31n14',lon:'121e27'});
});
