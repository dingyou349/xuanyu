import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {render,screen,waitFor} from '@testing-library/react';
import {buildVerifiedAstroRadix} from '../src/renderers/astroOriginalRadixParams';
import {AstroTermDistributionsPanel} from '../src/direction/AstroTermDistributionsPanel';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {distributionsV313 as oracle} from './fixtures/v313-fixtures';

const native=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:native}));
const birth={date:'1990/05/18',time:'10:00:00',zone:'+08:00',lat:'30n15',lon:'120e10',hsys:1,zodiacal:1};
const legacy=(extra:Record<string,any>={})=>({
 params:{...birth,...extra},
 result:{params:{zodiacal:1,siderealAyanamsa:'raman'},chart:{objects:[
  {id:'Asc',lon:102.64863236224981},{id:'Sun',lon:34.60624697611036},{id:'Moon',lon:307.77757225273507},
 ]}},
});
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();native.mockReset();
 native.mockImplementation(async(_endpoint,payload)=>({...oracle.cases[0].result,
  distSettings:{...oracle.cases[0].result.distSettings,...payload.params}}));
});
afterEach(()=>vi.restoreAllMocks());

describe('legacy natal ayanamsa source',()=>{
 it.each([
  ['source alias, canonical override',{ayanamsa:'raman'},{siderealAyanamsa:'lahiri'}],
  ['source alias, alias override',{ayanamsa:'raman'},{ayanamsa:'lahiri'}],
  ['nested source and override',{options:{ayanamsa:'raman'}},{options:{ayanamsa:'lahiri'}}],
  ['canonical source, alias override',{siderealAyanamsa:'raman'},{ayanamsa:'lahiri'}],
  ['omitted source defaults to Lahiri',{},{siderealAyanamsa:'raman'}],
 ])('rejects changed sidereal source: %s',(_name,source,override)=>{
  const out=buildVerifiedAstroRadix(legacy(source),override);
  expect(out.hasBirth).toBe(false);
  expect(out.reason).toContain('\u5c81\u5dee\u5236');
 });
 it('passes the saved alias through as the effective native setting',()=>{
  const out=buildVerifiedAstroRadix(legacy({ayanamsa:'raman'}));
  expect(out.hasBirth).toBe(true);
  expect(out.params.siderealAyanamsa).toBe('raman');
 });
 it('accepts equivalent names and respects canonical field precedence',()=>{
  const equivalent=buildVerifiedAstroRadix(legacy({ayanamsa:'chitrapaksha'}),{siderealAyanamsa:'lahiri'});
  expect(equivalent.hasBirth).toBe(true);
  const priority=buildVerifiedAstroRadix(legacy({ayanamsa:'raman',options:{siderealAyanamsa:'lahiri'}}));
  expect(priority.hasBirth).toBe(true);
  expect(priority.params.siderealAyanamsa).toBe('lahiri');
 });
 it('uses the legacy field when an explicitly empty canonical field masks its nested value',()=>{
  const chart=legacy({siderealAyanamsa:'',ayanamsa:'raman',options:{siderealAyanamsa:'lahiri'}});
  const out=buildVerifiedAstroRadix(chart);
  expect(out.hasBirth).toBe(true);
  expect(out.params.siderealAyanamsa).toBe('raman');
  expect(buildVerifiedAstroRadix(chart,{ayanamsa:'lahiri'}).hasBirth).toBe(false);
 });
 it('requires complete custom settings and rejects a nested custom-angle change',()=>{
  expect(buildVerifiedAstroRadix(legacy({ayanamsa:'user'})).hasBirth).toBe(false);
  const source={options:{ayanamsa:'user',userAyanT0:2451545,userAyanDeg:24.5}};
  const same=buildVerifiedAstroRadix(legacy(source));
  expect(same.hasBirth).toBe(true);
  expect(same.params).toMatchObject({siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:24.5});
  expect(buildVerifiedAstroRadix(legacy(source),{options:{userAyanDeg:25}}).hasBirth).toBe(false);
 });
 it('blocks an initially conflicting distribution request before calling the backend',()=>{
  const chart=legacy({ayanamsa:'raman'});
  render(<AstroTermDistributionsPanel chart={chart} chartParams={{siderealAyanamsa:'lahiri'}}/>);
  expect(native).not.toHaveBeenCalled();
  expect(screen.getByRole('status')).toHaveTextContent('\u672c\u547d\u5c81\u5dee\u5236');
 });
 it('compares result metadata with the native default when a null field masks nested settings',async()=>{
  const source=legacy({siderealAyanamsa:null,ayanamsa:'raman',options:{siderealAyanamsa:'raman'}});
  const chart={...source,result:{params:{zodiacal:1,siderealAyanamsa:'lahiri'},chart:{objects:[
   {id:'Asc',lon:101.20233103699796},{id:'Sun',lon:33.15994565085852},{id:'Moon',lon:306.3312709274832},
  ]}}};
  render(<AstroTermDistributionsPanel chart={chart}/>);
  await screen.findByRole('table',{name:'\u754c\u63a8\u8fd0\u5206\u914d\u8868'});
  expect(native).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   params:expect.objectContaining({siderealAyanamsa:'lahiri'})
  }));
 });
 it('a changed request never mixes old natal positions with a new ayanamsa or retains its snapshot',async()=>{
  const chart=legacy({ayanamsa:'raman'});
  const view=render(<AstroTermDistributionsPanel chart={chart}/>);
  await screen.findByRole('table',{name:'\u754c\u63a8\u8fd0\u5206\u914d\u8868'});
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('distributions',chart)?.content).toBeTruthy());
  expect(native).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({
   siderealAyanamsa:'raman',asc:102.64863236224981,
  })}));
  const count=native.mock.calls.length;
  view.rerender(<AstroTermDistributionsPanel chart={chart} chartParams={{siderealAyanamsa:'lahiri'}}/>);
  await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('\u672c\u547d\u5c81\u5dee\u5236'));
  expect(native).toHaveBeenCalledTimes(count);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('distributions',chart)).toBeNull());
 });
});
