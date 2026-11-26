import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {TestDirectionBoard} from './support/directionRadixFixture';
import fixture from '../../rust/horosa-western/test-data/directed-figures-v3132.json';
import wheels from '../../rust/horosa-western/test-data/directed-figures-chart-v3132.json';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {setTimedQuick} from './helpers/timedPredictive';
import {chooseSelectOption} from './helpers/select';
const api=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',async original=>({...await original<typeof import('../src/platform/tauriBridge')>(),invokeUniversalBackendRpc:api.invoke}));
const params={date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0};
const base=wheels.cases[0];
const chart={calculationId:'directed-synthetic',kind:'astrology',params,result:{chart:{objects:base.objects,houses:base.houses},params}};
function reference(name:string){
 const r=fixture.cases.find(c=>c.name===name)!.expected;
 const w=wheels.cases.find(c=>c.name===name.replace('_default',''))||base;
 return {...r,chart:{chart:{objects:w.objects,houses:w.houses},lots:w.lots}};
}
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();api.invoke.mockReset();
 api.invoke.mockImplementation((_endpoint,request)=>Promise.resolve(reference(`${request.method==='bezzafigure'?'bezza':request.method==='jayprofection'?'jay':request.method}_default`)));
});
afterEach(()=>__resetTechniqueSnapshots());

it('演进推运展示参考位置和事件，设置改变时重算并更新本命快照',async()=>{
 render(<TestDirectionBoard chart={chart} initialTechnique="neroman"/>);
 expect(await screen.findByRole('table',{name:'演进位置'})).toBeInTheDocument();
 expect(screen.getByRole('table',{name:'天顶上升事件'})).toBeInTheDocument();
 expect(screen.getByLabelText('演进推运本命对比盘')).toBeInTheDocument();
 chooseSelectOption('演进换到赤道','保留本命赤纬');
 await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'neroman',params:expect.objectContaining({nerKeepDec:1})})));
 chooseSelectOption('演进相位容许度','2°');
 await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'neroman',params:expect.objectContaining({nerKeepDec:1,orb:2})})));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('neroman',chart)?.content).toContain('[演进位置]'));
});
it('Bezza 接触表和目标日期改变使用对应请求，设置跨重新打开保留',async()=>{
 const view=render(<TestDirectionBoard chart={chart} initialTechnique="bezzafigure"/>);
 expect(await screen.findByRole('table',{name:'推运图接触'})).toBeInTheDocument();
 chooseSelectOption('推运图接触窗','2°');
 setTimedQuick('推运图','20100601120000');
 await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'bezzafigure',params:expect.objectContaining({orb:2,targetDate:'2010/06/01'})})));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('bezzafigure',chart)?.content).toContain('[推运图接触]'));
 view.unmount();render(<TestDirectionBoard chart={chart} initialTechnique="bezzafigure"/>);
 expect(screen.getByRole('combobox',{name:'推运图接触窗'})).toHaveAttribute('data-value','2');
 expect(screen.getByRole('combobox',{name:'推运图接触窗'})).toHaveTextContent('2°');
});
it('推运图位置与判读快照把舍入到 24 的时位显示为 0',async()=>{
 const result=reference('bezza_default');
 api.invoke.mockResolvedValueOnce({...result,points:result.points!.map(p=>
  p.id==='MC'?{...p,hp0:23.999999999999996,hp1:23.9997}:p)});
 render(<TestDirectionBoard chart={chart} initialTechnique="bezzafigure"/>);
 const table=await screen.findByRole('table',{name:'推运图位置'});
 const cells=within(within(table).getByRole('row',{name:/天顶/})).getAllByRole('cell');
 expect(cells[0]).toHaveTextContent('0.000');
 expect(cells[1]).toHaveTextContent('0.000');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('bezzafigure',chart)?.content)
  .toMatch(/\| 中天 \|[^|]+\| 0\.000 \| 0\.000 \|/));
});
it('Jay 年表可跳转到该周年，日期改变后重取且输出当前结果',async()=>{
 render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 const table=await screen.findByRole('table',{name:'周日小限逐年'});
 const year=within(table).getByRole('button',{name:/12 岁/});fireEvent.click(year);
 await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'jayprofection',params:expect.objectContaining({targetDate:'2001/12/31'})})));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('jayprofection',chart)?.content).toContain('[逐年小限]'));
});
it('周日小限可选择逐年表起始并保留设置',async()=>{
 const view=render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 await screen.findByRole('table',{name:'周日小限逐年'});
 chooseSelectOption('周日小限起始年龄','24 岁起');
 await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'jayprofection',params:expect.objectContaining({jayFrom:24})})));
 view.unmount();render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 expect(screen.getByRole('combobox',{name:'周日小限起始年龄'})).toHaveTextContent('24 岁起');
});
it('Jay 年表整行可跳转并标示当前年份，保留目标时刻',async()=>{
 render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 const table=await screen.findByRole('table',{name:'周日小限逐年'});
 const row=within(table).getByText('2001-12-31').closest('tr')!;
 expect(within(table).getByRole('row',{name:/20 岁/})).toHaveAttribute('aria-current','true');
 fireEvent.click(within(row).getByText('2001-12-31'));
 await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'jayprofection',params:expect.objectContaining({targetDate:'2001/12/31',targetTime:'12:00:00'})})));
});
it('无效周年日期不能覆盖当前目标，合法公元前年份可跳转',async()=>{
 const baseResult=reference('jay_default');
 const rows=baseResult.rows!.map((row,index)=>index===0?{...row,date:'不是日期'}:index===1?{...row,date:'-0500-02-03 12:00:00'}:row);
 api.invoke.mockResolvedValueOnce({...baseResult,rows});
 render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 const table=await screen.findByRole('table',{name:'周日小限逐年'});
 const date=screen.getByRole('button',{name:'周日小限时间选择'});
 const before=date.textContent;
 fireEvent.click(within(table).getByText('不是日期'));
 expect(date.textContent).toBe(before);
 expect(api.invoke).toHaveBeenCalledTimes(1);
 fireEvent.click(within(table).getByText('-0500-02-03'));
 await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'jayprofection',params:expect.objectContaining({targetDate:'-0500/02/03'})})));
});
it('目标时刻默认按四分钟步进',async()=>{
 render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 await screen.findByRole('table',{name:'周日小限当前'});
 expect(screen.getByRole('combobox',{name:'周日小限步长'})).toHaveAttribute('data-value','4m');
 fireEvent.click(screen.getByRole('button',{name:'周日小限向后一步'}));
 await waitFor(()=>expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'jayprofection',params:expect.objectContaining({targetTime:'12:04:00'})})));
});
it('没有真实本命盘时不发请求也不生成快照',async()=>{
 render(<TestDirectionBoard chart={{params,result:{chart:null}}} initialTechnique="neroman"/>);
 expect(await screen.findByText(/需要真实本命/)).toBeInTheDocument();expect(api.invoke).not.toHaveBeenCalled();
 expect(resolveTechniqueSnapshotForChart('neroman',chart)).toBeNull();
});
it('旧请求迟到时不能覆盖新设置的盘面和快照',async()=>{
 let resolveFirst!:(value:unknown)=>void;
 api.invoke.mockImplementationOnce(()=>new Promise(resolve=>{resolveFirst=resolve;}))
  .mockImplementation(()=>Promise.resolve({...reference('neroman_default'),arc:123}));
 render(<TestDirectionBoard chart={chart} initialTechnique="neroman"/>);
 await waitFor(()=>expect(api.invoke).toHaveBeenCalledTimes(1));
 chooseSelectOption('演进换到赤道','保留本命赤纬');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('neroman',chart)?.content).toContain('演进弧：123.0000°'));
 await act(async()=>{resolveFirst(reference('neroman_default'));await Promise.resolve();});
 expect(resolveTechniqueSnapshotForChart('neroman',chart)?.content).toContain('演进弧：123.0000°');
});
it('重算时保留同一本命的上一张盘，并在更新完成前清除旧快照',async()=>{
 let finish!:(value:unknown)=>void;
 api.invoke.mockImplementationOnce(()=>Promise.resolve(reference('jay_default')))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 await screen.findByRole('table',{name:'周日小限当前'});
 expect(resolveTechniqueSnapshotForChart('jayprofection',chart)).not.toBeNull();
 setTimedQuick('周日小限','20110101120000');
 await waitFor(()=>expect(api.invoke).toHaveBeenCalledTimes(2));
 expect(screen.getByRole('table',{name:'周日小限当前'})).toBeInTheDocument();
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(resolveTechniqueSnapshotForChart('jayprofection',chart)).toBeNull();
 await act(async()=>{finish({...reference('jay_default'),age:21});await Promise.resolve();});
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('jayprofection',chart)?.content).toContain('年龄：21.0000 岁'));
});
it('重算失败保留上一张盘，重试成功后恢复当前快照',async()=>{
 api.invoke.mockResolvedValueOnce(reference('jay_default'))
  .mockRejectedValueOnce(new Error('星历暂不可用'))
  .mockResolvedValueOnce({...reference('jay_default'),age:22});
 render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 await screen.findByRole('table',{name:'周日小限当前'});
 setTimedQuick('周日小限','20120101120000');
 expect(await screen.findByRole('alert')).toHaveTextContent('显示上一次结果');
 expect(screen.getByRole('table',{name:'周日小限当前'})).toBeInTheDocument();
 expect(resolveTechniqueSnapshotForChart('jayprofection',chart)).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'重试'}));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('jayprofection',chart)?.content).toContain('年龄：22.0000 岁'));
});
it('换本命盘后不显示旧盘，直到新请求返回',async()=>{
 api.invoke.mockImplementationOnce(()=>Promise.resolve(reference('jay_default')))
  .mockImplementationOnce(()=>new Promise(()=>{}));
 const view=render(<TestDirectionBoard chart={chart} initialTechnique="jayprofection"/>);
 await screen.findByRole('table',{name:'周日小限当前'});
 const other={...chart,calculationId:'directed-other',params:{...params,date:'1991/02/03'}};
 view.rerender(<TestDirectionBoard chart={other} initialTechnique="jayprofection"/>);
 await waitFor(()=>expect(api.invoke).toHaveBeenCalledTimes(2));
 expect(screen.queryByRole('table',{name:'周日小限当前'})).not.toBeInTheDocument();
 expect(screen.getByRole('status')).toHaveTextContent('正在计算');
});
it('计算失败显示错误并允许重试，不生成失败快照',async()=>{
 api.invoke.mockRejectedValueOnce(new Error('星历失败'));
 render(<TestDirectionBoard chart={chart} initialTechnique="bezzafigure"/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('星历失败');
 expect(resolveTechniqueSnapshotForChart('bezzafigure',chart)).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'重试'}));
 expect(await screen.findByRole('table',{name:'推运图接触'})).toBeInTheDocument();
});
it('请求失败后在参考端的等待窗口内不重试，窗口结束后自动重试',async()=>{
 vi.useFakeTimers();
 try{
  api.invoke.mockRejectedValueOnce(new Error('星历失败')).mockResolvedValueOnce(reference('bezza_default'));
  render(<TestDirectionBoard chart={chart} initialTechnique="bezzafigure"/>);
  await act(async()=>{await Promise.resolve();await Promise.resolve();});
  expect(screen.getByRole('alert')).toHaveTextContent('星历失败');
  await act(async()=>{await vi.advanceTimersByTimeAsync(15499);});
  expect(api.invoke).toHaveBeenCalledTimes(1);
  await act(async()=>{await vi.advanceTimersByTimeAsync(1);});
  expect(api.invoke).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('table',{name:'推运图接触'})).toBeInTheDocument();
 }finally{vi.useRealTimers();}
});
