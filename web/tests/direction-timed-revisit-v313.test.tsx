import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {calculateChartNative} from '../src/platform/tauriBridge';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import fixtures from './fixtures/ai-minor-fixtures.json';
import {chooseSelectValue} from './helpers/select';
import {setTimedPart} from './helpers/timedPredictive';

vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>false,invokeUniversalBackendRpc:vi.fn(async()=>({})),calculateChartNative:vi.fn()}));
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));

const source=(fixtures as any).cases.balbillus.chartObj;
const natal={params:{...source.params,date:'1990/01/01',time:'12:00:00'},result:{chart:source.chart}};
const other={...natal,params:{...natal.params,birth:'1985-09-13 14:30:00',date:'1985/09/13',time:'14:30:00',zone:'-05:00',lat:'40n42',lon:'74w00'}};
const response={date:'2026-10-31 08:30:00',chart:{objects:[{id:'Sun',lon:36}],aspects:[]},natalChart:{chart:source.chart},lots:[]};
const techniques=[
 {name:'小限',title:'希腊化一年一宫十二命限',method:'profection',orb:'小限相位容许度',snapshot:'profection'},
 {name:'太阳弧',title:'太阳每日赤经弧统领群星',method:'solar_arc',orb:'太阳弧相位容许度',snapshot:'solararc'},
] as const;
const calls=(method:string)=>rpc.mock.calls.filter(([,payload])=>payload?.method===method);
const leave=()=>fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));

beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-11-01T00:30:00Z'));
 rpc.mockReset().mockResolvedValue(response);vi.mocked(calculateChartNative).mockReset();
});
afterEach(()=>vi.useRealTimers());

it.each(techniques)('$name 切页及换本命时保留表单，并以当前本命重新计算',async t=>{
 const view=render(<AstroDirectBoard chart={natal}/>);
 const open=()=>fireEvent.click(screen.getByTitle(t.title));
 const change=(label:string,value:string)=>chooseSelectValue(label,value);
 open();await waitFor(()=>expect(calls(t.method).length).toBeGreaterThan(0));
 setTimedPart(t.name,'月份',3);setTimedPart(t.name,'日期',15);change(`${t.name}步长`,'1d');
 await waitFor(()=>expect(calls(t.method).at(-1)?.[1].params.datetime).toContain('-03-15'));
 change(t.orb,'2.5');const before=calls(t.method).length;
 leave();open();
 expect(screen.getByRole('button',{name:`${t.name}时间选择`})).toHaveTextContent('-03-15');
 expect(screen.getByRole('combobox',{name:`${t.name}步长`})).toHaveAttribute('data-value','1d');
 expect(screen.getByRole('combobox',{name:t.orb})).toHaveAttribute('data-value','2.5');
 await waitFor(()=>expect(calls(t.method).length).toBe(before+1));
 expect(calls(t.method).at(-1)?.[1].params).toMatchObject({date:'1990/01/01',dirZone:'+08:00',asporb:2.5});
 change(t.orb,'4');leave();view.rerender(<AstroDirectBoard chart={other}/>);open();
 expect(screen.getByRole('combobox',{name:t.orb})).toHaveAttribute('data-value','4');
 expect(screen.getByRole('button',{name:`${t.name}时间选择`})).toHaveTextContent('-03-15');
 await waitFor(()=>expect(calls(t.method).at(-1)?.[1].params).toMatchObject({date:'1985/09/13',dirZone:'-05:00',asporb:4}));
});

it.each(techniques)('$name 等待真实本命后按其时区初始化',async t=>{
 const view=render(<AstroDirectBoard chart={null}/>);
 fireEvent.click(screen.getByTitle(t.title));
 expect(screen.getByText('正在计算本命盘…')).toBeVisible();
 expect(screen.queryByLabelText(t.orb)).not.toBeInTheDocument();
 expect(calls(t.method)).toHaveLength(0);
 view.rerender(<AstroDirectBoard chart={other}/>);
 await waitFor(()=>expect(calls(t.method).at(-1)?.[1].params).toMatchObject({date:'1985/09/13',dirZone:'-05:00',datetime:'2026-10-31 19:30'}));
});

it.each(techniques)('$name 切走后旧本命的迟到结果不能覆盖新本命快照',async t=>{
 const pending:Array<(value:any)=>void>=[];
 rpc.mockImplementation((_command,payload)=>payload?.method===t.method?new Promise(resolve=>pending.push(resolve)):Promise.resolve(response));
 const view=render(<AstroDirectBoard chart={natal}/>);
 const open=()=>fireEvent.click(screen.getByTitle(t.title));
 open();await waitFor(()=>expect(pending).toHaveLength(1));
 chooseSelectValue(t.orb,'2.5');
 await waitFor(()=>expect(pending.length).toBeGreaterThan(1));
 const previousCount=pending.length;
 leave();view.rerender(<AstroDirectBoard chart={other}/>);open();
 await waitFor(()=>expect(pending.length).toBeGreaterThan(previousCount));
 await act(async()=>{for(const resolve of pending.slice(0,previousCount))resolve({...response,chart:{...response.chart,objects:[{id:'Sun',lon:111}]}});});
 expect(resolveTechniqueSnapshotForChart(t.snapshot,other)).toBeNull();
 await act(async()=>pending.at(-1)!(response));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart(t.snapshot,other)).not.toBeNull());
 expect(resolveTechniqueSnapshotForChart(t.snapshot,natal)).toBeNull();
});

it.each(techniques)('$name 切回重算成功后，秒数与按分钟请求的参考盘一致',async t=>{
 let hold=false,finish!:(value:any)=>void;
 rpc.mockImplementation((_command,payload)=>hold&&payload?.method===t.method?new Promise(resolve=>{finish=resolve;}):Promise.resolve(response));
 render(<AstroDirectBoard chart={natal}/>);
 const open=()=>fireEvent.click(screen.getByTitle(t.title));
 open();await waitFor(()=>expect(calls(t.method).length).toBeGreaterThan(0));
 setTimedPart(t.name,'秒',37);
 await waitFor(()=>expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/:37$/));
 hold=true;leave();open();
 await waitFor(()=>expect(typeof finish).toBe('function'));
 expect(screen.getByRole('button',{name:`${t.name}时间选择`})).toHaveTextContent(':37');
 expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/\d\d:\d\d$/);
 await act(async()=>finish(response));
 await waitFor(()=>expect(screen.getByRole('button',{name:`${t.name}时间选择`})).toHaveTextContent(':00'));
});

it.each(techniques)('$name 旧的按分钟重算结果不能覆盖用户随后编辑的秒数',async t=>{
 let holdNext=false,finishOld!:(value:any)=>void;
 rpc.mockImplementation((_command,payload)=>{
  if(holdNext&&payload?.method===t.method){holdNext=false;return new Promise(resolve=>{finishOld=resolve;});}
  return Promise.resolve(response);
 });
 render(<AstroDirectBoard chart={natal}/>);
 const open=()=>fireEvent.click(screen.getByTitle(t.title));
 open();await waitFor(()=>expect(calls(t.method).length).toBeGreaterThan(0));
 setTimedPart(t.name,'秒',37);
 await waitFor(()=>expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/:37$/));
 holdNext=true;leave();open();await waitFor(()=>expect(typeof finishOld).toBe('function'));
 setTimedPart(t.name,'秒',48);
 await waitFor(()=>expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/:48$/));
 await act(async()=>finishOld(response));
 expect(screen.getByRole('button',{name:`${t.name}时间选择`})).toHaveTextContent(':48');
});

it.each(techniques)('$name 切回时保留目标 BCE 日期并按参考本命纪元请求',async t=>{
 render(<AstroDirectBoard chart={natal}/>);
 const open=()=>fireEvent.click(screen.getByTitle(t.title));
 open();await waitFor(()=>expect(calls(t.method).length).toBeGreaterThan(0));
 setTimedPart(t.name,'纪元','-1');
 await waitFor(()=>expect(calls(t.method).at(-1)?.[1].params.ad).toBe(-1));
 const before=calls(t.method).length;leave();open();
 await waitFor(()=>expect(calls(t.method).length).toBe(before+1));
 expect(screen.getByRole('button',{name:`${t.name}时间选择`})).toHaveTextContent('-');
 expect(calls(t.method).at(-1)?.[1].params).toMatchObject({ad:1});
 expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/^-/);
});
