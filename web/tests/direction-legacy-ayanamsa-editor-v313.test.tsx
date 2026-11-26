import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {NativeDirectionBoard as AstroDirectBoard} from './support/nativeDirectionHarness';
import {TestDirectionBoard} from './support/directionRadixFixture';
import {calculateChartNative,isTauri,invokeUniversalBackendRpc} from '../src/platform/tauriBridge';
import {primaryNatalKey,readPrimaryEvent,writePrimaryEvent} from '../src/direction/primaryEventSelection';
import {__resetReturnSettingsSession} from '../src/renderers/astroSettings/returnSettingsSession';

vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:vi.fn(()=>true),invokeUniversalBackendRpc:vi.fn(async()=>({})),calculateChartNative:vi.fn(),
}));
vi.mock('../src/direction/AstroSolarLunarReturnOriginalPanel',()=>({
 AstroSolarLunarReturnOriginalPanel:({chartParams}:any)=>
  React.createElement('div',{'data-testid':'return-probe','data-ayanamsa':chartParams?.ayanamsa||''},'return'),
}));
const base={date:'1990/05/18',time:'10:00:00',zone:'+08:00',lat:'30n15',lon:'120e10',gender:'male',hsys:1,zodiacal:1};
const chart=(extra:Record<string,any>)=>({kind:'astrology',name:'legacy chart',params:{...base,...extra},
 result:{chart:{objects:[{id:'Sun',lon:34.60624697611036},{id:'Moon',lon:307.77757225273507}]}}});
async function open(){
 fireEvent.click(screen.getByRole('button',{name:'\u661f\u8fd0\u5de5\u5177\uff08\u684c\u9762\uff09'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:/\u8bbe\u5b9a\u672c\u547d\u57fa\u51c6/})).toBeEnabled());
 fireEvent.click(screen.getByRole('button',{name:/\u8bbe\u5b9a\u672c\u547d\u57fa\u51c6/}));
}
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();__resetReturnSettingsSession();
 vi.mocked(isTauri).mockReturnValue(true);vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({});
 vi.mocked(calculateChartNative).mockReset();
});
afterEach(()=>{cleanup();vi.clearAllMocks();sessionStorage.clear();});

describe('legacy ayanamsa editor and event identity',()=>{
 it.each([
  [{ayanamsa:'raman'},'raman'],
  [{options:{ayanamsa:'kp'}},'krishnamurti'],
 ] as const)('opens and saves the actual saved setting %#',async(extra,expected)=>{
  const saved=chart(extra);vi.mocked(calculateChartNative).mockResolvedValue(saved);
  render(<AstroDirectBoard chart={saved}/>);await open();
  vi.mocked(calculateChartNative).mockClear();
  expect(screen.getByRole('combobox',{name:'星运岁差制'})).toHaveTextContent(expected);
  fireEvent.click(screen.getByRole('button',{name:'\u91cd\u6392\u5e76\u4fdd\u5b58\u57fa\u51c6\u76d8'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({zodiacal:1,siderealAyanamsa:expected})
  })));
 });
 it('does not reuse an event or panel across different legacy ayanamsas',async()=>{
  const raman=chart({ayanamsa:'raman'}),lahiri=chart({ayanamsa:'lahiri'});
  expect(primaryNatalKey(raman.params)).not.toBe(primaryNatalKey(lahiri.params));
  expect(primaryNatalKey(lahiri.params)).toBe(primaryNatalKey({...base,options:{ayanamsa:'chitrapaksha'}}));
  writePrimaryEvent({degree:12.5,date:'2002-08-20 08:00:00',promittorId:'N_Sun_0',significatorId:'N_MC_0',
   natalKey:primaryNatalKey(raman.params),frame:'alcabitius',projection:'ptolemy',timeKey:'Ptolemy'});
  expect(readPrimaryEvent(raman.params)).not.toBeNull();
  expect(readPrimaryEvent(lahiri.params)).toBeNull();
  const view=render(<TestDirectionBoard chart={raman}/>);
  fireEvent.click(screen.getAllByTitle('\u592a\u9633\u91cd\u8fd4\u672c\u547d\u9ec4\u7ecf\u8fd4\u7167\u76d8')[0]);
  const first=await screen.findByTestId('return-probe');
  view.rerender(<TestDirectionBoard chart={lahiri}/>);
  await waitFor(()=>expect(screen.getByTestId('return-probe')).not.toBe(first));
  const second=screen.getByTestId('return-probe');
  expect(second).not.toBe(first);
  expect(second).toHaveAttribute('data-ayanamsa','lahiri');
 });
});
