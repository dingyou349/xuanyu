import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {NativeDirectionBoard as AstroDirectBoard} from './support/nativeDirectionHarness';
import {calculateChartNative} from '../src/platform/tauriBridge';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';
import {chartZoneCurrentCivil} from '../src/renderers/astroOriginalRadixParams';

vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,invokeUniversalBackendRpc:vi.fn(async()=>({})),calculateChartNative:vi.fn(),
}));
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));

it.each([
 ['波斯向运','中世纪波斯阿拉伯向运法','persianchart',1],
 ['行星弧','各大行星象征度数弧推进','planetary_arc',1],
 ['小限','希腊化一年一宫十二命限','profection',0],
 ['太阳弧','太阳每日赤经弧统领群星','solar_arc',0],
])('先打开%s再等待本命排盘时，以真实本命时区初始化目标时刻',async(name,title,method,days)=>{
 localStorage.clear();
 rpc.mockReset();vi.mocked(calculateChartNative).mockReset();
 let finish!:(chart:any)=>void;
 vi.mocked(calculateChartNative).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 rpc.mockReturnValue(new Promise(()=>{}));
 const profile={...DEFAULT_PROFILES[0],zone:'+08:00',date:'1990-01-01',time:'12:00:00',latitude:30,longitude:120};
 render(<AstroDirectBoard chart={null} activeProfile={profile}/>);
 await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
 fireEvent.click(screen.getByTitle(title));
 expect(screen.queryByLabelText(`${name}目标小时`)).toBeNull();
 await act(async()=>finish({kind:'astrology',name:profile.name,params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude},result:{chart:{objects:[{id:'Sun',lon:10}],houses:[]}}}));
 await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method})));
 const params=rpc.mock.calls.filter(call=>call[1].method===method).at(-1)?.[1].params;
 expect(params.dirZone).toBe('+08:00');
 const expected=chartZoneCurrentCivil(new Date(Date.now()+days*86400000),'+08:00');
 const target=Date.parse(`${params.datetime.replace(' ','T')}:00Z`);
 const current=Date.parse(`${expected.date}T${expected.time}Z`);
 expect(Math.abs(target-current)).toBeLessThan(120000);
 if(name!=='波斯向运'){
  fireEvent.click(screen.getByRole('button',{name:`${name}时间选择`}));
  const editor=screen.getByRole('dialog',{name:`${name}时间编辑器`});
  expect(within(editor).getByRole('combobox',{name:'时区'})).toHaveAttribute('data-value','+08:00');
 }
});

it.each([
 ['太阳返照','太阳重返本命黄经返照盘','返照地点选择','solar_lunar_return'],
 ['月亮返照','月亮重返本命月运返照盘','返照地点选择','solar_lunar_return'],
 ['流年法','指定年份实时行运盘与本命','流年地点选择','transits'],
])('先打开%s时等待本命地点，避免确认空盘的零坐标',async(_name,title,pickerLabel,method)=>{
 localStorage.clear();
 rpc.mockReset();vi.mocked(calculateChartNative).mockReset();
 let finish!:(chart:any)=>void;
 vi.mocked(calculateChartNative).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 rpc.mockReturnValue(new Promise(()=>{}));
 const profile={...DEFAULT_PROFILES[0],zone:'+08:00',date:'1990-01-01',time:'12:00:00',latitude:30,longitude:120};
 render(<AstroDirectBoard chart={null} activeProfile={profile}/>);
 await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
 fireEvent.click(screen.getByTitle(title));
 expect(screen.queryByLabelText(pickerLabel)).toBeNull();
 expect(screen.getByText('正在计算本命盘…')).toBeInTheDocument();
 await act(async()=>finish({kind:'astrology',name:profile.name,params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude},result:{chart:{objects:[{id:'Sun',lon:10}],houses:[]}}}));
 await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method})));
 fireEvent.click(screen.getByLabelText(pickerLabel));
 expect((screen.getByLabelText('手输纬度') as HTMLInputElement).value).toBe('30');
 expect((screen.getByLabelText('手输经度') as HTMLInputElement).value).toBe('120');
});
