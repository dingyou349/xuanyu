import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,expect,it,vi} from 'vitest';
import {TestDirectionBoard as AstroDirectBoard} from './support/directionRadixFixture';
import {setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';
import {openTimedEditor,closeTimedEditor,setTimedPart} from './helpers/timedPredictive';
import {chooseSelectValue} from './helpers/select';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:10},{id:'Moon',lon:70},{id:'Asc',lon:15}],houses:[]},lots:[]}};
const open=(title:string)=>fireEvent.click(screen.getByTitle(title));
const change=(label:string,value:string)=>chooseSelectValue(label,value);
const requested=(method:string)=>rpc.mock.calls.filter(call=>call[1].method===method).at(-1)?.[1].params;
const month=(name:string)=>{openTimedEditor(name);const text=screen.getByRole('combobox',{name:'月份'}).textContent;closeTimedEditor(name);return text;};
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockReturnValue(new Promise(()=>{}));setClassicalChartGlobal('transitOrb',3);});

it('恢复旧小限步长时继续按旧值推进，并在换成参考步长后只显示参考选项',async()=>{
 const applied={date:'2024-01-01',time:'12:00:00',zone:'+08:00',ad:1,orb:3,node:false,revision:0};
 const saved={...applied,step:'5m' as const,applied,chart,grain:'y' as const,start:'asc' as const};
 render(<AstroProfectionOriginalPanel chart={chart} savedSession={saved}/>);
 expect(screen.getByRole('combobox',{name:'小限步长'})).toHaveAttribute('data-value','5m');
 fireEvent.click(screen.getByRole('combobox',{name:'小限步长'}));
 expect(screen.getAllByRole('option').map(option=>option.getAttribute('data-value'))).toEqual(['1y','1mo','1d','1h','4m','5m']);
 fireEvent.keyDown(screen.getByRole('combobox',{name:'小限步长'}),{key:'Escape'});
 fireEvent.click(screen.getByRole('button',{name:'小限向后一步'}));
 await waitFor(()=>expect(requested('profection')).toEqual(expect.objectContaining({datetime:'2024-01-01 12:05:00'})));
 chooseSelectValue('小限步长','4m');
 fireEvent.click(screen.getByRole('combobox',{name:'小限步长'}));
 expect(screen.getAllByRole('option').map(option=>option.getAttribute('data-value'))).toEqual(['1y','1mo','1d','1h','4m']);
});

it('小限与太阳弧切页往返保留目标、步长及各自容许度，不受全局初值变化覆盖',async()=>{
 render(<AstroDirectBoard chart={chart}/>);
 open('希腊化一年一宫十二命限');
 await screen.findByRole('button',{name:'小限时间选择'});
 setTimedPart('小限','月份',4);change('小限步长','1d');change('小限相位容许度','2.5');
 open('太阳每日赤经弧统领群星');
 await screen.findByRole('button',{name:'太阳弧时间选择'});
 setTimedPart('太阳弧','月份',5);change('太阳弧步长','1mo');change('太阳弧相位容许度','4');
 act(()=>setClassicalChartGlobal('transitOrb',5));
 open('希腊化一年一宫十二命限');
 expect(month('小限')).toContain('4月');expect(screen.getByRole('combobox',{name:'小限步长'})).toHaveAttribute('data-value','1d');
 expect(screen.getByRole('combobox',{name:'小限相位容许度'})).toHaveAttribute('data-value','2.5');expect(requested('profection').asporb).toBe(2.5);
 open('太阳每日赤经弧统领群星');
 expect(month('太阳弧')).toContain('5月');expect(screen.getByRole('combobox',{name:'太阳弧步长'})).toHaveAttribute('data-value','1mo');
 expect(screen.getByRole('combobox',{name:'太阳弧相位容许度'})).toHaveAttribute('data-value','4');expect(requested('solar_arc').asporb).toBe(4);
});

it.each([['小限','希腊化一年一宫十二命限','profection'],['太阳弧','太阳每日赤经弧统领群星','solar_arc']])
 ('%s 切回页面时按本命时区重算并保留手动容许度',async(name,title,method)=>{
  render(<AstroDirectBoard chart={chart}/>);open(title);
  await screen.findByRole('button',{name:`${name}时间选择`});
  setTimedPart(name,'时区','-05:00');change(`${name}相位容许度`,'2.5');
  expect(requested(method).dirZone).toBe('-05:00');
  open('赤道与赤经半弧主限向运');
  await waitFor(()=>expect(screen.queryByRole('button',{name:`${name}时间选择`})).not.toBeInTheDocument());
  open(title);await screen.findByRole('button',{name:`${name}时间选择`});
  openTimedEditor(name);expect(screen.getByRole('combobox',{name:'时区'})).toHaveTextContent('+08:00');closeTimedEditor(name);
  expect(screen.getByRole('combobox',{name:`${name}相位容许度`})).toHaveAttribute('data-value','2.5');
  expect(requested(method)).toMatchObject({dirZone:'+08:00',asporb:2.5});
 });
