import React from 'react';
import {act,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroPrenatalSyzygyOriginalPanel} from '../src/direction/AstroPredictiveOriginalPanels';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';

const backend=vi.hoisted(()=>({invoke:vi.fn(),calculate:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>false,invokeUniversalBackendRpc:backend.invoke,calculateChartNative:backend.calculate}));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const natal:any={params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{houses,objects:[{id:'Sun',lon:280,sign:'Capricorn',signlon:10}]}}};
const syzygy={type:'full',jd:2460394.79,datetime:'2024-03-25 07:00:20',date:'2024-03-25',time:'07:00:20',sunLon:5.12,moonLon:185.12,daysBeforeBirth:2.2,hylegBody:'Moon',hylegSign:'Libra',hylegSignlon:5.12};
const derived=(objects:any[])=>({result:{chart:{houses,objects}}});
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();backend.invoke.mockReset();backend.calculate.mockReset();backend.invoke.mockResolvedValue(syzygy);});
afterEach(()=>{vi.restoreAllMocks();__resetTechniqueSnapshots();});

it('位置表按参考顺序显示朔望盘座度、宫位和逆行，并保留缺失值',async()=>{
 backend.calculate.mockResolvedValue(derived([
  {id:'Moon',lon:185.12,sign:'Libra',signlon:5.12,house:'House7',lonspeed:-0.25},
  {id:'Sun',lon:5.12,sign:'Aries',signlon:5.12,house:1,lonspeed:1},
  {id:'Mercury',lon:32,sign:'Taurus',signlon:2,house:null,lonspeed:null},
  {id:'Venus',lon:40,sign:'Taurus',signlon:10,house:'House-4',lonspeed:'-Infinity'},
  {id:'North Node',lon:44},
  {id:'Unknown',lon:70,sign:'Gemini',signlon:10,house:'House3'},
 ]));
 render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
 const table=await screen.findByRole('table',{name:'朔望盘位置'});
 const workspace=screen.getByLabelText('产前朔望瑞士星历');
 expect(workspace).toHaveAttribute('data-workbench-columns','chart-side');
 expect(workspace.children).toHaveLength(2);
 expect(workspace.lastElementChild).toContainElement(screen.getByLabelText('产前朔望摘要'));
 const rows=within(table).getAllByRole('row');
 expect(rows.map(row=>row.textContent)).toEqual([
  '点位置宫逆行',expect.stringContaining('日牡羊 5.12°1 宫—'),
  expect.stringContaining('月天秤 5.12°7 宫逆'),
  expect.stringContaining('水金牛 2.00°——'),
  expect.stringContaining('金金牛 10.00°——'),
 ]);
 expect(within(table).queryByText('Unknown')).toBeNull();
 expect(within(table).queryByText('北交点')).toBeNull();
});

it('换命盘时立即隐藏旧位置，新盘就绪后显示新表',async()=>{
 let finish!:(value:any)=>void;
 backend.calculate.mockResolvedValueOnce(derived([{id:'Sun',lon:5,sign:'Aries',signlon:5,house:'House1'}]))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
 const page=render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
 expect(await screen.findByRole('table',{name:'朔望盘位置'})).toHaveTextContent('牡羊 5.00°');
 const other={...natal,params:{...natal.params,date:'2001/01/01'}};
 page.rerender(<AstroPrenatalSyzygyOriginalPanel chart={other}/>);
 expect(screen.queryByRole('table',{name:'朔望盘位置'})).toBeNull();
 await act(async()=>{await Promise.resolve();});
 await act(async()=>{finish(derived([{id:'Moon',lon:190,sign:'Libra',signlon:10,house:'House2'}]));});
 expect(await screen.findByRole('table',{name:'朔望盘位置'})).toHaveTextContent('天秤 10.00°');
 expect(screen.getByRole('table',{name:'朔望盘位置'})).not.toHaveTextContent('牡羊 5.00°');
});


it('同一出生资料调整设置时保留旧表并提示更新，迟到结果不能覆盖新表或快照',async()=>{
 backend.invoke.mockResolvedValueOnce(syzygy)
  .mockResolvedValueOnce({...syzygy,datetime:'2024-03-24 07:00:20',date:'2024-03-24'})
  .mockResolvedValueOnce({...syzygy,datetime:'2024-03-23 07:00:20',date:'2024-03-23'});
 let finishFirst!:(value:any)=>void,finishSecond!:(value:any)=>void;
 backend.calculate.mockResolvedValueOnce(derived([{id:'Sun',lon:5,sign:'Aries',signlon:5,house:'House1'}]))
  .mockImplementationOnce(()=>new Promise(resolve=>{finishFirst=resolve;}))
  .mockImplementationOnce(()=>new Promise(resolve=>{finishSecond=resolve;}));
 const page=render(<AstroPrenatalSyzygyOriginalPanel chart={natal}/>);
 expect(await screen.findByRole('table',{name:'朔望盘位置'})).toHaveTextContent('牡羊 5.00°');
 const first={...natal,params:{...natal.params,hsys:1}};
 page.rerender(<AstroPrenatalSyzygyOriginalPanel chart={first}/>);
 await waitFor(()=>expect(finishFirst).toBeTypeOf('function'));
 expect(screen.getByRole('table',{name:'朔望盘位置'})).toHaveTextContent('牡羊 5.00°');
 expect(screen.getByText('更新中…')).toBeTruthy();
 expect(screen.getByLabelText('产前朔望摘要')).toHaveTextContent('2024-03-25 07:00:20');
 expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',natal)).toBeNull();
 expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',first)).toBeNull();
 const second={...natal,params:{...natal.params,hsys:2}};
 page.rerender(<AstroPrenatalSyzygyOriginalPanel chart={second}/>);
 await waitFor(()=>expect(finishSecond).toBeTypeOf('function'));
 expect(screen.getByRole('table',{name:'朔望盘位置'})).toHaveTextContent('牡羊 5.00°');
 await act(async()=>{finishSecond(derived([{id:'Moon',lon:190,sign:'Libra',signlon:10,house:'House2'}]));});
 expect(await screen.findByRole('table',{name:'朔望盘位置'})).toHaveTextContent('天秤 10.00°');
 expect(screen.getByLabelText('产前朔望摘要')).toHaveTextContent('2024-03-23 07:00:20');
 await act(async()=>{finishFirst(derived([{id:'Sun',lon:40,sign:'Taurus',signlon:10,house:'House3'}]));});
 expect(screen.getByRole('table',{name:'朔望盘位置'})).toHaveTextContent('天秤 10.00°');
 expect(screen.queryByText('更新中…')).toBeNull();
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',second)?.content).toContain('| 月 | 天秤 | 10.00° |'));
 expect(resolveTechniqueSnapshotForChart('prenatalsyzygy',second)?.content).not.toContain('金牛');
});
