import React from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {calculateChartNative} from '../src/platform/tauriBridge';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';
import {chartZoneCurrentCivil} from '../src/renderers/astroOriginalRadixParams';

vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,invokeUniversalBackendRpc:vi.fn(async()=>({})),calculateChartNative:vi.fn(),
}));
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));

it.each([
 ['太阳返照','太阳重返本命黄经返照盘','返照地点选择','solar_lunar_return'],
 ['月亮返照','月亮重返本命月运返照盘','返照地点选择','solar_lunar_return'],
 ['流年法','指定年份实时行运盘与本命','流年地点选择','transits'],
])('先打开%s时等待本命地点，避免确认空盘的零坐标',async(_name,title,pickerLabel,method)=>{
 localStorage.clear();
 rpc.mockReset();vi.mocked(calculateChartNative).mockReset();
 rpc.mockReturnValue(new Promise(()=>{}));
 const profile={...DEFAULT_PROFILES[0],zone:'+08:00',date:'1990-01-01',time:'12:00:00',latitude:30,longitude:120};
 const view=render(<AstroDirectBoard chart={null}/>);
 fireEvent.click(screen.getByTitle(title));
 expect(screen.queryByLabelText(pickerLabel)).toBeNull();
 expect(screen.getByText('正在计算本命盘…')).toBeInTheDocument();
 view.rerender(<AstroDirectBoard chart={{kind:'astrology',name:profile.name,params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude},result:{chart:{objects:[{id:'Sun',lon:10}],houses:[]}}}}/>);
 await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({method})));
 fireEvent.click(screen.getByLabelText(pickerLabel));
 expect((screen.getByLabelText('手输纬度') as HTMLInputElement).value).toBe('30');
 expect((screen.getByLabelText('手输经度') as HTMLInputElement).value).toBe('120');
});
