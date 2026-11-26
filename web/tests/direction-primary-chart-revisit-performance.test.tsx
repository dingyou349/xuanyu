import React from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {setDirectionCalculationCacheSource} from '../src/direction/directionCalculationCache';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>主限结果盘</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
vi.mock('../src/ai/original/astro/primaryDirChartPersist',()=>({savePrimaryDirChartSnapshotFor:vi.fn()}));

const source='primary-chart-source';
const objects=[{id:'Asc',lon:10},{id:'Sun',lon:90}];
const houses=Array.from({length:12},(_,index)=>({id:`House${index+1}`,lon:index*30}));
const natal:any={calculationId:source,params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 chart:{objects,houses},predictives:{primaryDirection:[]}};
const response={arc:10,date:'1990-01-02 12:00:00',chart:{objects,houses}};
const calls=(method:string)=>rpc.mock.calls.filter(([,args])=>args?.method===method).length;
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();setDirectionCalculationCacheSource(null);setDirectionCalculationCacheSource(source);
 rpc.mockReset().mockImplementation(async(_endpoint,args)=>args.method==='primary_direction'
  ?{pd:[[1,'N_Sun_0','N_Moon_0','Z','1991-01-01 12:00:00']]}:response);
});
afterEach(()=>setDirectionCalculationCacheSource(null));

it('主限法盘回访复用同参数结果，确定、日期变化和新本命盘仍会重新计算',async()=>{
 const first=render(<PrimaryDateChartPanel chart={natal}/>);
 await screen.findByText('主限结果盘');
 expect(calls('primary_directed_chart')).toBe(1);
 first.unmount();
 const second=render(<PrimaryDateChartPanel chart={natal}/>);
 await screen.findByText('主限结果盘');
 expect(calls('primary_directed_chart')).toBe(1);
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 await waitFor(()=>expect(calls('primary_directed_chart')).toBe(2));
 fireEvent.change(screen.getByLabelText('主限盘日期'),{target:{value:'1990-01-03'}});
 await waitFor(()=>expect(calls('primary_directed_chart')).toBe(3));
 expect(rpc.mock.calls.at(-1)?.[1].params.datetime).toBe('1990-01-03 12:00:00');
 second.unmount();
 const other={...natal,calculationId:'new-source'};
 setDirectionCalculationCacheSource(other.calculationId);
 render(<PrimaryDateChartPanel chart={other}/>);
 await screen.findByText('主限结果盘');
 expect(calls('primary_directed_chart')).toBe(4);
});

it('缺少主限事件时回访复用首事件和法盘的请求',async()=>{
 const chart={...natal,predictives:undefined};
 const first=render(<PrimaryDateChartPanel chart={chart}/>);
 await waitFor(()=>expect(screen.getByLabelText('主限盘日期')).toHaveValue('1991-01-01'));
 await screen.findByText('主限结果盘');
 await waitFor(()=>expect(calls('primary_directed_chart')).toBe(2));
 expect(calls('primary_direction')).toBe(1);
 first.unmount();
 render(<PrimaryDateChartPanel chart={chart}/>);
 await waitFor(()=>expect(screen.getByLabelText('主限盘日期')).toHaveValue('1991-01-01'));
 await screen.findByText('主限结果盘');
 expect(calls('primary_direction')).toBe(1);
 expect(calls('primary_directed_chart')).toBe(2);
});

it('不完整的法盘不进入缓存，重新进入后可以重试',async()=>{
 rpc.mockResolvedValueOnce({...response,chart:{objects,houses:[]}}).mockResolvedValue(response);
 const first=render(<PrimaryDateChartPanel chart={natal}/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('主限法盘未返回完整星体和宫位');
 first.unmount();
 render(<PrimaryDateChartPanel chart={natal}/>);
 await screen.findByText('主限结果盘');
 expect(calls('primary_directed_chart')).toBe(2);
});
