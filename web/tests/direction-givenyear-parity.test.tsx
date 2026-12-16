import {chooseSelectValue,openSelect} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {chartZoneCurrentCivil} from '../src/renderers/astro/astroOriginalRadixParams';
import {closeTimedEditor,openTimedEditor,setTimedPart,setTimedYear} from './helpers/timedPredictive';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/renderers/astro/AstroWheel',()=>({AstroWheel:()=> <div>single wheel</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:({returnInside}:any)=><div data-testid="comparison" data-inside={String(returnInside)}/> }));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const natal=(date='1990/01/01',overrides:Record<string,string>={})=>({kind:'astrology',params:{date,time:'12:34:56',zone:'+08:00',lat:'30n00',lon:'120e00',...overrides},result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]}}});
const result=(date='2026-01-01 12:34:56')=>({date,pos:{lat:30,lon:120},chart:{objects:[{id:'Sun',lon:281}],aspects:[{directId:'Sun',objects:[{natalId:'Sun',aspect:0,delta:1}]}]},dirParams:{date:date.split(' ')[0],time:date.split(' ')[1],zone:'+08:00'},dirChart:{chart:{objects:[{id:'Sun',lon:281}],houses:[]},lots:[]}});
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockResolvedValue(result());});

it('uses the calculated natal chart zodiac name in the predictive request',async()=>{
 const chart=natal();
 const actual={...chart,params:{...chart.params,zodiacal:1,siderealAyanamsa:'lahiri'},
  result:{...chart.result,params:{zodiacal:'Sidereal'}}};
 render(<AstroGivenYearOriginalPanel chart={actual} chartParams={actual.params}/>);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',
  expect.objectContaining({params:expect.objectContaining({zodiacal:'Sidereal'})})));
});

it('starts with the birth anniversary in the natal zone and renders the actual comparison chart',async()=>{
 const chart=natal();render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await screen.findByTestId('comparison');
 const year=chartZoneCurrentCivil(new Date(),'+08:00').date.slice(0,4);
 expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'transits',params:expect.objectContaining({datetime:`${year}-01-01 12:34:56`,dirZone:'+08:00',dirLat:'30n00',dirLon:'120e00',asporb:1})}));
 expect(screen.getByRole('combobox',{name:'流年显示'})).toHaveAttribute('data-value','doublechart');
 expect(screen.getByTestId('comparison')).toHaveAttribute('data-inside','false');
 expect(screen.getByRole('combobox',{name:'流年步长'})).toHaveAttribute('data-value','4m');
 expect(screen.getByLabelText('流年本命相位')).toBeInTheDocument();
 const orb=openSelect('流年相位容许度');
 expect(screen.getByRole('option',{name:'5度'})).toBeInTheDocument();
 fireEvent.keyDown(orb,{key:'Escape'});
});

it('waits for the real natal location when the panel mounts before its chart is ready',async()=>{
 const onSessionChange=vi.fn();
 const board=render(<AstroGivenYearOriginalPanel chart={null} chartParams={{}} onSessionChange={onSessionChange}/>);
 expect(onSessionChange).not.toHaveBeenCalled();
 const chart=natal();board.rerender(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params} onSessionChange={onSessionChange}/>);
 await screen.findByTestId('comparison');
 expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({dirLat:'30n00',dirLon:'120e00'})}));
});

it('starts on the following day when the current-year target is the birth date',async()=>{
 const year=chartZoneCurrentCivil(new Date(),'+08:00').date.slice(0,4);
 const chart=natal(`${year}/01/01`);render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await screen.findByTestId('comparison');
 expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:`${year}-01-02 12:34:56`})}));
});

it('uses the reference overflow rule when stepping past the end of a month',async()=>{
 const chart=natal();render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await screen.findByTestId('comparison');
 setTimedYear('流年',2024);
 setTimedPart('流年','月份',1);
 openTimedEditor('流年');
 const editor=screen.getByRole('dialog',{name:'流年时间编辑器'});
 fireEvent.click(within(editor).getByRole('combobox',{name:'日期'}));
 const day=within(editor).getByRole('option',{name:'31'});
 fireEvent.pointerDown(day,{pointerType:'mouse'});fireEvent.click(day);
 closeTimedEditor('流年');
 chooseSelectValue('流年步长','1mo');
 fireEvent.click(screen.getByRole('button',{name:'流年向后一步'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'2024-03-01 12:34:56'})})));
});

it('applies the current location when the orb changes and advances four minutes',async()=>{
 const chart=natal();render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await screen.findByTestId('comparison');const before=rpc.mock.calls.length;
 fireEvent.change(screen.getByLabelText('流年纬度度数'),{target:{value:'35'}});
 fireEvent.change(screen.getByLabelText('流年经度度数'),{target:{value:'139'}});
 expect(rpc).toHaveBeenCalledTimes(before);
 chooseSelectValue('流年相位容许度','-1');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({dirLat:'35n00',dirLon:'139e00',asporb:-1})})));
 fireEvent.click(screen.getByRole('button',{name:'提交流年设置'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({dirLat:'35n00',dirLon:'139e00',asporb:-1})})));
 fireEvent.click(screen.getByRole('button',{name:'流年向后一步'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:expect.stringContaining('12:38:56'),dirLat:'35n00',dirLon:'139e00',asporb:-1})})));
 chooseSelectValue('流年双盘内外圈','transit');
 expect(screen.getByTestId('comparison')).toHaveAttribute('data-inside','true');
});

it('rebases the target to a new natal chart while retaining location, orb, view and step',async()=>{
 const first=natal();const board=render(<AstroGivenYearOriginalPanel chart={first} chartParams={first.params}/>);
 await screen.findByTestId('comparison');
 chooseSelectValue('流年相位容许度','3');
 fireEvent.change(screen.getByLabelText('流年纬度度数'),{target:{value:'35'}});
 fireEvent.change(screen.getByLabelText('流年经度度数'),{target:{value:'139'}});
 chooseSelectValue('流年步长','1d');
 fireEvent.click(screen.getByRole('button',{name:'提交流年设置'}));
 chooseSelectValue('流年显示','singlechart');
 const second=natal('1991/02/03',{zone:'-05:00',lat:'40n43',lon:'74w00'});
 board.rerender(<AstroGivenYearOriginalPanel chart={second} chartParams={second.params}/>);
 const year=chartZoneCurrentCivil(new Date(),'-05:00').date.slice(0,4);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({date:'1991/02/03',datetime:`${year}-02-03 12:34:56`,dirZone:'-05:00',dirLat:'35n00',dirLon:'139e00',asporb:3})})));
 expect(screen.getByRole('combobox',{name:'流年显示'})).toHaveAttribute('data-value','singlechart');
 expect(screen.getByRole('combobox',{name:'流年步长'})).toHaveAttribute('data-value','1d');
});

it('does not let a delayed old natal calculation replace the new result',async()=>{
 let resolveOld!:(value:ReturnType<typeof result>)=>void;
 rpc.mockImplementationOnce(()=>new Promise(resolve=>{resolveOld=resolve;})).mockResolvedValue(result('2026-02-03 12:34:56'));
 const first=natal();const board=render(<AstroGivenYearOriginalPanel chart={first} chartParams={first.params}/>);
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(1));
 const second=natal('1991/02/03');board.rerender(<AstroGivenYearOriginalPanel chart={second} chartParams={second.params}/>);
 await screen.findByText(/天象时间：2026-02-03 12:34:56/);
 await act(async()=>{resolveOld(result('2026-01-01 12:34:56'));});
 expect(screen.getByText(/天象时间：2026-02-03 12:34:56/)).toBeInTheDocument();
 expect(screen.queryByText(/天象时间：2026-01-01 12:34:56/)).not.toBeInTheDocument();
});
