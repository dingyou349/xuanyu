import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {PrimaryDateChartPanel} from '../src/direction/AstroPrimaryDateChartPanel';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart,saveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=>null}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
vi.mock('../src/direction/AstroOriginalPrimaryEventSky',()=>({AstroOriginalPrimaryEventSky:()=>null}));
vi.mock('../src/direction/AstroOriginalPrimaryEvent3DSphere',()=>({AstroOriginalPrimaryEvent3DSphere:()=>null}));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const chart={kind:'astrology',params,result:{params:{...params,birth:'1990-01-01 12:00:00'},
 chart:{objects:[{id:'Sun',lon:280,sign:'Capricorn',signlon:10},{id:'Asc',lon:15,sign:'Aries',signlon:15}],houses},
 predictives:{primaryDirection:[]}}};
const derived=(date:string)=>({arc:10,date,chart:{objects:[{id:'Sun',lon:290,sign:'Capricorn',signlon:20}],houses}});
const table={pd:[[8.5,'N_Saturn_0','N_Sun_0','Z','1998-07-01 12:00:00']]};
const marker=(id:string,role:string)=>({id,role,kind:'planet',
 natal:{lon:280,lat:0,ra:280,decl:0,raZ:280,declZ:0},
 directed:{lon:288.5,lat:0,ra:288.5,decl:0,raZ:288.5,declZ:0,lonZ:288.5}});
const eventChart={...derived('1998-07-01 12:00:00'),arc:8.5,directedArc:8.5,
 natalRamc:100,directedRamc:108.5,frame:'alcabitius',converse:false,
 natal:{chart:chart.result.chart},lots:[],eventCategory:'Z',
 eventPoints:[marker('N_Saturn_0','promittor'),marker('N_Sun_0','significator')]};
beforeEach(()=>{localStorage.clear();sessionStorage.clear();__resetTechniqueSnapshots();rpc.mockReset()});
afterEach(()=>__resetTechniqueSnapshots());

it('日期法盘快照属于完整本命盘并包含本命星位，重算失败时暂不提供旧结果',async()=>{
 let fail!:(error:Error)=>void;
 rpc.mockResolvedValueOnce(derived('1990-01-02 12:00:00'))
  .mockImplementationOnce(()=>new Promise((_resolve,reject)=>{fail=reject}));
 render(<PrimaryDateChartPanel chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
 const previous=loadTechniqueSnapshot('primarydirchart')?.content;
 expect(previous).toMatch(/\[本命盘配置\][\s\S]*星与虚点/);
 expect(previous).toContain('摩羯');
 fireEvent.change(screen.getByLabelText('主限盘日期'),{target:{value:'2026-10-29'}});
 await waitFor(()=>expect(fail).toBeTypeOf('function'));
 expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)).toBeNull();
 expect(loadTechniqueSnapshot('primarydirchart')?.content).toBe(previous);
 await act(async()=>fail(new Error('法盘失败')));
 expect(await screen.findByRole('alert')).toHaveTextContent('法盘失败');
 expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)).toBeNull();
});

it('日期法盘弧算法即刻更新快照，宫制重算期间不返回旧快照',async()=>{
 let finish!:(value:any)=>void;
 rpc.mockResolvedValueOnce(derived('1990-01-02 12:00:00'))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 render(<PrimaryDateChartPanel chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)).not.toBeNull());
 const refresh=()=>{const detail={module:'primarydirchart',snapshotText:''};act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));return detail.snapshotText;};
 expect(refresh()).toContain('弧算法（主限法表用）：Ptolemy（半弧）');
 chooseSelectValue('主限盘弧算法','placidus|classic');
 expect(refresh()).toContain('弧算法（主限法表用）：Placidus（半弧严密）（经典）');
 expect(rpc).toHaveBeenCalledTimes(1);
 chooseSelectValue('主限盘宫制','koch');
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(refresh()).toBe('');
 expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)).toBeNull();
 await act(async()=>finish(derived('1990-01-02 12:00:00')));
 await waitFor(()=>expect(refresh()).toContain('弧算法（主限法表用）：Placidus（半弧严密）（经典）'));
 expect(refresh()).toContain('盘面宫制（外圈宫头）：Koch');
 expect(refresh()).toBe(resolveTechniqueSnapshotForChart('primarydirchart',chart)?.content);
});

it('法盘返回缺失弧或时间时不能向 AI 交付不完整的结果',async()=>{
 rpc.mockResolvedValueOnce(derived('1990-01-02 12:00:00'))
  .mockResolvedValueOnce({...derived('1990-01-03 12:00:00'),arc:null});
 render(<PrimaryDateChartPanel chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)).not.toBeNull());
 fireEvent.change(screen.getByLabelText('主限盘日期'),{target:{value:'1990-01-03'}});
 await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('主限法盘未返回完整星体和宫位'));
 expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)).toBeNull();
});

it('本命与主限法盘快照各自保留接口返回的希腊点',async()=>{
 const natal={...chart,result:{...chart.result,lots:[{id:'Pars Spirit',lon:40,sign:'Taurus',signlon:10}]}};
 rpc.mockResolvedValueOnce({...derived('1990-01-02 12:00:00'),lots:[{id:'Pars Spirit',lon:70,sign:'Gemini',signlon:10}]});
 render(<PrimaryDateChartPanel chart={natal}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirchart',natal)?.content).toContain('灵点'));
 const text=resolveTechniqueSnapshotForChart('primarydirchart',natal)!.content;
 const natalText=text.split('[本命盘配置]')[1].split('[主限法盘配置]')[0];
 const directedText=text.split('[主限法盘配置]')[1].split('[主限法盘说明]')[0];
 expect(natalText).toMatch(/灵点.*10˚金牛/);
 expect(directedText).toMatch(/灵点.*10˚双子/);
});

it('快照时间使用页面所选时刻，即使接口换算结果秒数因浮点截断少一秒',async()=>{
 rpc.mockResolvedValueOnce(derived('1990-01-02 11:59:59'));
 render(<PrimaryDateChartPanel chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)?.content).toContain('时间选择：1990-01-02 12:00:00'));
});

it('主限年表草稿与实算不同时快照失效，还原草稿后恢复当前表',async()=>{
 rpc.mockResolvedValue(table);
 render(<AstroPrimaryDirectionTable chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirect',chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
 expect(resolveTechniqueSnapshotForChart('primarydirect',chart)?.content).toContain('1998-07-01');
 fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
 const dialog=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
 const option=within(dialog).getByRole('checkbox',{name:'下降 DSC'});
 fireEvent.click(option);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirect',chart)).toBeNull());
 fireEvent.click(option);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirect',chart)?.content).toContain('1998-07-01'));
 expect(resolveTechniqueSnapshotForChart('primarydirect',{...chart,params:{...params,lon:'121e00'}})).toBeNull();
});

it('独立时间轴在途或失败时仍交付未变化的年表快照',async()=>{
 let fail!:(error:Error)=>void;
 rpc.mockResolvedValueOnce(table).mockImplementationOnce(()=>new Promise((_resolve,reject)=>{fail=reject}));
 render(<AstroPrimaryDirectionTable chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('primarydirect',chart)).not.toBeNull());
 const previous=loadTechniqueSnapshot('primarydirect')?.content;
 chooseSelectValue('主限年龄轴真实计算上限','150');
 await waitFor(()=>expect(fail).toBeTypeOf('function'));
 expect(resolveTechniqueSnapshotForChart('primarydirect',chart)?.content).toBe(previous);
 expect(loadTechniqueSnapshot('primarydirect')?.content).toBe(previous);
 await act(async()=>fail(new Error('时间轴失败')));
 await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('时间轴失败'));
 expect(resolveTechniqueSnapshotForChart('primarydirect',chart)?.content).toBe(previous);
});

it.each(['draft','years'])('主限事件被%s清除后不再向 AI 交付已卸载事件法盘',async change=>{
 rpc.mockImplementation((_name,request)=>Promise.resolve(request.method==='primary_direction'?table:eventChart));
 render(<AstroPrimaryDirectionTable chart={chart}/>);
 fireEvent.click(await screen.findByRole('button',{name:/主限事件 1 .*土/}));
 await waitFor(()=>expect(loadTechniqueSnapshot('primarydirchart')?.content).toContain('1998-07-01'));
 expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)?.module).toBe('primarydirchart');
 const previous=loadTechniqueSnapshot('primarydirchart')?.content;
 if(change==='draft'){
  fireEvent.click(screen.getByRole('button',{name:/^扩展/}));
  fireEvent.click(within(screen.getByRole('dialog',{name:'主限应星与迫星扩展'})).getByRole('checkbox',{name:'下降 DSC'}));
 }else{
  chooseSelectValue('主限年龄轴真实计算上限','150');
 }
 await waitFor(()=>expect(loadTechniqueSnapshot('primarydirchart')?.invalidated).toBe(true));
 // 原版允许回退同组主限表，但不能再读已清除事件的法盘。
 expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)?.module).not.toBe('primarydirchart');
 expect(loadTechniqueSnapshot('primarydirchart')?.content).toBe(previous);
});

it('未选择事件时修改主限年表不清除日期法盘的独立快照',async()=>{
 saveTechniqueSnapshot('primarydirchart','日期法盘', {sourceSignature:sourceSignature(chart)});
 rpc.mockResolvedValue(table);
 render(<AstroPrimaryDirectionTable chart={chart}/>);
 await screen.findByRole('button',{name:'已同步'});
 chooseSelectValue('主限年龄轴真实计算上限','150');
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
 expect(resolveTechniqueSnapshotForChart('primarydirchart',chart)?.content).toBe('日期法盘');
});
