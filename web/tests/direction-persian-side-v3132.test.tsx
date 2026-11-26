import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import fixtures from './fixtures/ai-minor-fixtures.json';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:({natal,returned,chartInfo}:any)=><div data-testid="persian-wheel">{`${natal.chart.objects[0].lon}/${returned.result.chart.objects[0].lon}/${chartInfo.date}`}</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const source=(fixtures as any).cases.balbillus.chartObj;
const chart={params:{...source.params,date:'1990/01/01',time:'12:00:00',zone:'+08:00'},result:{chart:source.chart}};
const response=(natal:number,directed:number)=>({ageYears:36,rateKey:'persian',direction:'direct',chart:{objects:[{id:'Sun',lon:directed}],aspects:[]},natalChart:{chart:{objects:[{id:'Sun',lon:natal}],houses:[]}}});
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-11-01T00:30:00Z'));rpc.mockReset().mockResolvedValue(response(10,36));});
afterEach(()=>vi.useRealTimers());

it('时间和设置在右栏，日期分项只在弹层出现且沿用本命时区和分钟精度',async()=>{
 render(<AstroPersianOriginalPanel chart={chart}/>);
 const side=screen.getByRole('region',{name:'波斯向运设置与结果'});
 expect(within(side).getByText('口径说明')).toBeInTheDocument();
 expect(within(side).queryByLabelText('波斯向运目标年份')).toBeNull();
 expect(await within(side).findByRole('table',{name:'波斯向运邻近应期表'})).toBeInTheDocument();
 expect(within(side).getByRole('table',{name:'波斯向运应期年表'})).toBeInTheDocument();
 fireEvent.click(within(side).getByRole('button',{name:'波斯向运时间选择'}));
 const editor=screen.getByRole('dialog',{name:'波斯向运时间编辑器'});
 expect(within(editor).queryByLabelText('时区')).toBeNull();
 expect(within(editor).queryByLabelText('秒')).toBeNull();
 fireEvent.change(within(editor).getByLabelText('年份'),{target:{value:'2030'}});
 fireEvent.blur(within(editor).getByLabelText('年份'));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'persianchart',params:expect.objectContaining({datetime:expect.stringMatching(/^2030-.* \d\d:\d\d$/),dirZone:'+08:00'})})));
});

it('同一本命重算保留上一对盘并停用旧快照，换人后隐藏旧结果并忽略迟到响应',async()=>{
 let finish!:(value:unknown)=>void;
 rpc.mockResolvedValueOnce(response(10,36)).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;})).mockImplementationOnce(()=>new Promise(()=>{}));
 const view=render(<AstroPersianOriginalPanel chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',chart)).not.toBeNull());
 const oldText=screen.getByTestId('persian-wheel').textContent;
 chooseSelectValue('波斯向运方向','converse');
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
 expect(screen.getByRole('status')).toHaveTextContent('更新中');
 expect(screen.getByTestId('persian-wheel')).toHaveTextContent(oldText!);
 expect(resolveTechniqueSnapshotForChart('persiandirected',chart)).toBeNull();
 const other={...chart,params:{...chart.params,date:'1991/02/03'}};
 view.rerender(<AstroPersianOriginalPanel chart={other}/>);
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(3));
 expect(screen.queryByTestId('persian-wheel')).toBeNull();
 await act(async()=>{finish(response(11,37));await Promise.resolve();});
 expect(screen.queryByTestId('persian-wheel')).toBeNull();
 expect(resolveTechniqueSnapshotForChart('persiandirected',other)).toBeNull();
});

it('同一本命重算失败时保留旧盘并显示重试提示',async()=>{
 rpc.mockResolvedValueOnce(response(10,36)).mockRejectedValueOnce(new Error('暂时不可用'));
 render(<AstroPersianOriginalPanel chart={chart}/>);
 await screen.findByTestId('persian-wheel');
 chooseSelectValue('波斯向运年弧口径','naibod');
 expect(await screen.findByRole('alert')).toHaveTextContent('显示上一次结果');
 expect(screen.getByTestId('persian-wheel')).toBeInTheDocument();
 expect(resolveTechniqueSnapshotForChart('persiandirected',chart)).toBeNull();
});


it('失败后切换参数再切回，新的请求显示加载状态而不是旧错误',async()=>{
 rpc.mockRejectedValueOnce(new Error('上次失败'))
  .mockImplementationOnce(()=>new Promise(()=>{}))
  .mockImplementationOnce(()=>new Promise(()=>{}));
 render(<AstroPersianOriginalPanel chart={chart}/>);
 expect(await screen.findByRole('alert')).toHaveTextContent('上次失败');
 chooseSelectValue('波斯向运年弧口径','naibod');
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
 chooseSelectValue('波斯向运年弧口径','persian');
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(3));
 expect(screen.queryByRole('alert')).toBeNull();
 expect(screen.getByRole('status')).toHaveTextContent('正在计算波斯向运盘');
});
