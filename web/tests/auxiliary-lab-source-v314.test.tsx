import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { auxiliaryLabCalculationParams } from "../src/renderers/auxiliary/labCalculationSettings";
import { useLabSource } from "../src/renderers/auxiliary/useLabSource";
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import { resetTransformSettings } from "../src/renderers/auxiliary/transform/transformSettings";
import { resetZodiacSettings } from "../src/renderers/auxiliary/zodiac/zodiacSettings";

beforeEach(()=>{localStorage.clear();__resetClassicalGlobalsCacheForTest();resetTransformSettings();resetZodiacSettings();});
afterEach(cleanup);
const params={date:"1990/01/01",time:"12:00:00",zone:"+08:00",lat:30,lon:120,hsys:1};

it("keeps BCE, zero coordinates, sub-minute GPS and explicit classical choices in one request",()=>{
  const raw={date:"0044/03/15",ad:-1,time:"12:00",zone:"+00:00",lat:"0n00:30.5",lon:"0e00:12.5",hsys:0,
    zodiacal:1,siderealAyanamsa:"user",userAyanT0:2451545,userAyanDeg:0,options:{lotReversal:0,topocentricMoon:1,orbScale:0.5}};
  const request=auxiliaryLabCalculationParams(raw);
  expect(request).toMatchObject({ad:-1,time:"12:00:00",hsys:0,zodiacal:1,userAyanDeg:0,lotReversal:0,topocentricMoon:1,orbScale:0.5,tradition:false,predictive:false});
  expect(request.lat).toBeCloseTo(30.5/3600,12);expect(request.lon).toBeCloseTo(12.5/3600,12);
  expect(raw.options).toEqual({lotReversal:0,topocentricMoon:1,orbScale:0.5});
  expect(auxiliaryLabCalculationParams({...params,lat:0,lon:0})).toMatchObject({lat:0,lon:0});
});

it("rejects unknown zodiac/era and invalid custom terms before native computation",()=>{
  expect(()=>auxiliaryLabCalculationParams({...params,zodiacal:"invented"})).toThrow(/黄道/);
  expect(()=>auxiliaryLabCalculationParams({...params,ad:0})).toThrow(/纪元/);
  expect(()=>auxiliaryLabCalculationParams({...params,termsVariant:4})).toThrow(/界表/);
  expect(()=>auxiliaryLabCalculationParams({...params,termsVariant:99})).toThrow(/口径/);
  expect(()=>auxiliaryLabCalculationParams({...params,zone:"+14:30"})).toThrow(/时间|时区/);
});

it("propagates a wheel setting change to both root and nested source parameters",async()=>{
  const source={kind:"astrology",params:{...params,termsVariant:1},result:{chart:{objects:[]}},calculationId:"lab-source-controls"};
  const recalculate=vi.fn();const {result}=renderHook(()=>useLabSource(source,source.params,source,"transformchart",recalculate));
  expect(result.current.params.termsVariant).toBe(1);
  act(()=>setClassicalChartGlobal("termsVariant",2));
  await waitFor(()=>expect(result.current.params.termsVariant).toBe(2));
  expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({termsVariant:2,options:expect.objectContaining({termsVariant:2})}));
});
