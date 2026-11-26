import {chooseSelectValue,openSelect} from './helpers/select';
import {readReturnYear,setReturnYear} from './helpers/returnTimeV3132';
import {returnViewValue,waitForReturnView,changeReturnView} from './helpers/returnV3132';
import React from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {__resetReturnSettingsSession} from '../src/renderers/astroSettings/returnSettingsSession';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const natal=(date='1990/01/01',overrides:Record<string,string>={})=>({kind:'astrology',params:{date,time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',...overrides},result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]}}});
const returnResult={date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},chart:{objects:[{id:'Sun',lon:280}],aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},dirChart:{chart:{objects:[{id:'Sun',lon:280}],houses:[]},lots:[]}};
beforeEach(()=>{localStorage.clear();__resetReturnSettingsSession();rpc.mockReset().mockResolvedValue(returnResult);});

it.each([
 ['太阳','太阳重返本命黄经返照盘','solar','35n00','139e00','3'],
 ['月亮','月亮重返本命月运返照盘','lunar','40s00','74w00','4'],
])('%s返照切换技法后按参考保留地点、容许度、视图与目标年份',async(_label,title,kind,lat,lon,orb)=>{
 render(<AstroDirectBoard chart={natal()}/>);
 const open=()=>fireEvent.click(screen.getByTitle(title));
 open();await waitForReturnView('返照盘');
 const orbTrigger=openSelect('返照相位容许度');
 expect(screen.getByRole('option',{name:'5度'})).toBeInTheDocument();
 fireEvent.keyDown(orbTrigger,{key:'Escape'});
 setReturnYear(2031);
 if(kind==='lunar')chooseSelectValue('返照步长','1y');
 chooseSelectValue('返照相位容许度',orb);
 fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
 fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:lat}});
 fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:lon}});
 fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnType:kind,asporb:Number(orb),returnLat:lat,returnLon:lon})})));
 changeReturnView('对比盘');
 fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));
 await screen.findByLabelText('行星弧向运');
 rpc.mockClear();
 open();await waitForReturnView('对比盘');
 expect(readReturnYear()).toBe('2031');
 expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',returnViewValue('对比盘'));
 if(kind==='lunar')expect(screen.getByRole('combobox',{name:'返照步长'})).toHaveAttribute('data-value','1y');
 expect(screen.getByRole('combobox',{name:'返照相位容许度'})).toHaveAttribute('data-value',orb);
 expect(screen.getByLabelText('返照地点纬度')).toHaveValue(lat);
 expect(screen.getByLabelText('返照地点经度')).toHaveValue(lon);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnType:kind,targetDate:expect.stringMatching(/^2031\//),asporb:Number(orb),returnLat:lat,returnLon:lon})})));
});

it.each([
 ['太阳','太阳重返本命黄经返照盘','solar',true],
 ['月亮','月亮重返本命月运返照盘','lunar',false],
])('%s返照换出生地与时区时保留返照坐标，并用新本命重新请求',async(_label,title,kind,custom)=>{
 const board=render(<AstroDirectBoard chart={natal()}/>);
 fireEvent.click(screen.getByTitle(title));await waitForReturnView('返照盘');
 if(custom){
  fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
  fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:'35n00'}});
  fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:'139e00'}});
 }
 chooseSelectValue('返照相位容许度','3');
 fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
 changeReturnView('对比盘');
 const lat=custom?'35n00':'30n00',lon=custom?'139e00':'120e00';
 board.rerender(<AstroDirectBoard chart={natal('1991/01/01',{lat:'39n54',lon:'116e24',zone:'+05:30'})}/>);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({date:'1991/01/01',lat:'39n54',lon:'116e24',returnType:kind,asporb:3,returnLat:lat,returnLon:lon,returnZone:'+05:30'})})));
 expect(screen.getByRole('checkbox',{name:'返照地点不同于本命地'})).toBeChecked();
 expect(screen.getByLabelText('返照地点纬度')).toHaveValue(lat);
 expect(screen.getByLabelText('返照地点经度')).toHaveValue(lon);
 expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',returnViewValue('对比盘'));
});

it.each([
 ['太阳','太阳重返本命黄经返照盘','solar'],
 ['月亮','月亮重返本命月运返照盘','lunar'],
])('%s返照换本命后保留地点、容许度和视图，但结果从新本命重算',async(_label,title,kind)=>{
 const board=render(<AstroDirectBoard chart={natal()}/>);
 fireEvent.click(screen.getByTitle(title));await waitForReturnView('返照盘');
 const originalYear=readReturnYear();
 setReturnYear(2031);
 chooseSelectValue('返照相位容许度','3');
 fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
 fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:'35n00'}});
 fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:'139e00'}});
 fireEvent.click(screen.getByRole('button',{name:'提交返照设置'}));
 changeReturnView('对比盘');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({returnType:kind,asporb:3,returnLat:'35n00',returnLon:'139e00'})})));
 board.rerender(<AstroDirectBoard chart={natal('1991/01/01')}/>);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({date:'1991/01/01',returnType:kind,asporb:3,returnLat:'35n00',returnLon:'139e00'})})));
 expect(readReturnYear()).toBe(originalYear);
 expect(screen.getByRole('combobox',{name:'返照相位容许度'})).toHaveAttribute('data-value','3');
 expect(screen.getByRole('checkbox',{name:'返照地点不同于本命地'})).toBeChecked();
 expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',returnViewValue('对比盘'));
});
