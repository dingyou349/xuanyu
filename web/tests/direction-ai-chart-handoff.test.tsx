import React from 'react';
import {act,render,waitFor} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {NativeDirectionBoard as AstroDirectBoard} from './support/nativeDirectionHarness';
import {calculateChartNative} from '../src/platform/tauriBridge';
import {DEFAULT_PROFILES,type UserProfile} from '../src/profile/profileManager';

vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,invokeUniversalBackendRpc:vi.fn(async()=>({})),calculateChartNative:vi.fn(),
}));

it('把已确认的星运基准盘交给上层，换档案时先清空再交付新盘',async()=>{
 const pending=new Map<string,(value:any)=>void>();
 vi.mocked(calculateChartNative).mockImplementation((body:any)=>new Promise(resolve=>pending.set(body.name,resolve)));
 const first=DEFAULT_PROFILES[0],second=DEFAULT_PROFILES[1],notify=vi.fn();
 const result=(profile:UserProfile,lon:number)=>({kind:'astrology',name:profile.name,
  params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude},
  result:{chart:{objects:[{id:'Sun',lon}]}}});
 const props=(profile:UserProfile)=>({chart:null,activeProfile:profile,onEffectiveChartChange:notify} as any);
 const view=render(<AstroDirectBoard {...props(first)}/>);
 await waitFor(()=>expect(pending.has(first.name)).toBe(true));
 expect(notify).toHaveBeenLastCalledWith(null);
 const firstChart=result(first,100);
 await act(async()=>pending.get(first.name)!(firstChart));
 await waitFor(()=>expect(notify).toHaveBeenLastCalledWith(expect.objectContaining({
  ...firstChart,calculationId:expect.any(String),
 })));
 view.rerender(<AstroDirectBoard {...props(second)}/>);
 expect(notify).toHaveBeenLastCalledWith(null);
 await waitFor(()=>expect(pending.has(second.name)).toBe(true));
 const secondChart=result(second,200);
 await act(async()=>pending.get(second.name)!(secondChart));
 await waitFor(()=>expect(notify).toHaveBeenLastCalledWith(expect.objectContaining({
  ...secondChart,calculationId:expect.any(String),
 })));
});
