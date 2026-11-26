import React from 'react';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroZodiacalReleaseOriginalPanel} from '../src/direction/AstroZodiacalReleaseOriginalPanel';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart,setDirectionSnapshotSource} from '../src/ai/techniqueSnapshots';

const backend=vi.hoisted(()=>({build:vi.fn(),calculate:vi.fn()}));
vi.mock('../src/ai/original/predictive/zrSnapshot',async importOriginal=>{
 const original=await importOriginal<typeof import('../src/ai/original/predictive/zrSnapshot')>();
 return {...original,buildZrL1List:backend.build,nativeZrLevelCaller:()=>vi.fn()};
});
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,calculateChartNative:backend.calculate,invokeUniversalBackendRpc:vi.fn(async()=>({})),
}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=>null}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));

const fixtures=JSON.parse(readFileSync(path.resolve(process.cwd(),'tests/fixtures/ai-zr-fixtures.json'),'utf8'));
const source=fixtures.chartObj;
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30,signlon:0}));
const first={params:source.params,result:{chart:{...source.chart,houses},lots:source.lots},calculationId:'first'};
const second={...first,calculationId:'second'};

beforeEach(()=>{
 __resetTechniqueSnapshots();backend.build.mockReset();backend.calculate.mockReset();
 backend.calculate.mockResolvedValue(first);
});
afterEach(()=>{__resetTechniqueSnapshots();vi.restoreAllMocks();});

it('独立黄道星释通过共享按钮重试整宫盘',async()=>{
 backend.calculate.mockRejectedValueOnce(new Error('整宫盘计算失败'));
 const standalone={
  kind:'zodiacalrelease',
  params:{...first.params,options:{startSign:'Aries',stopLevelIdx:0}},
  result:{zr:fixtures.lists['Aries/0']},
 };
 render(<AstroZodiacalReleaseOriginalPanel chart={standalone} standalone />);

 const retry=await screen.findByRole('button',{name:'重试整宫盘'});
 expect(retry).toHaveAttribute('data-solid-glass','button');
 expect(screen.getByText('缺少完整星体或宫位资料，无法显示星盘。').closest('[role="status"]')).toBeVisible();
 fireEvent.click(retry);

 expect(await screen.findByLabelText('黄道星释整宫盘')).toBeVisible();
 expect(screen.queryByRole('button',{name:'重试整宫盘'})).not.toBeInTheDocument();
 expect(backend.calculate).toHaveBeenCalledTimes(2);
 expect(backend.calculate).toHaveBeenLastCalledWith(backend.calculate.mock.calls[0][0]);
 expect(backend.calculate).toHaveBeenLastCalledWith(expect.objectContaining({
  kind:'astrology',params:expect.objectContaining({hsys:0}),
 }));
});

it('源失效时中止旧运期后续请求，恢复后只计算新代次',async()=>{
 const pending:Array<(value:any)=>void>=[];
 backend.build.mockImplementation(()=>new Promise(resolve=>pending.push(resolve)));
 const view=render(<AstroZodiacalReleaseOriginalPanel chart={first} chartParams={first.params} />);
 await waitFor(()=>expect(pending).toHaveLength(1));
 expect(backend.calculate).toHaveBeenCalledTimes(1);
 view.rerender(<AstroZodiacalReleaseOriginalPanel chart={first} chartParams={first.params} sourceValid={false} />);
 await act(async()=>{pending[0](fixtures.lists['Leo/0']);await Promise.resolve();});
 expect(backend.build).toHaveBeenCalledTimes(1);
 expect(screen.queryByRole('tree')).toBeNull();
 expect(resolveTechniqueSnapshotForChart('zodialrelease',first)).toBeNull();
 view.rerender(<AstroZodiacalReleaseOriginalPanel chart={second} chartParams={second.params} />);
 await waitFor(()=>expect(pending).toHaveLength(2));
 expect(backend.calculate).toHaveBeenCalledTimes(2);
 await act(async()=>{pending[1](fixtures.lists['Leo/0']);await Promise.resolve();});
 await waitFor(()=>expect(pending).toHaveLength(3));
 await act(async()=>{pending[2](fixtures.lists['Leo/3']);await Promise.resolve();});
 await waitFor(()=>expect(screen.getByRole('tree')).toBeInTheDocument());
 expect(resolveTechniqueSnapshotForChart('zodialrelease',second)).not.toBeNull();
});

it('来源门禁改变后刷新不返回旧黄道星释快照',async()=>{
 backend.build.mockImplementation(async(_call:any,opts:any)=>fixtures.lists[opts.stopLevelIdx===0?'Leo/0':'Leo/3']);
 setDirectionSnapshotSource(first);
 render(<AstroZodiacalReleaseOriginalPanel chart={first} chartParams={first.params} />);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('zodialrelease',first)).not.toBeNull());
 const detail={module:'zodialrelease',snapshotText:''};
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 expect(detail.snapshotText.trim()).toBe(resolveTechniqueSnapshotForChart('zodialrelease',first)?.content);
 expect(detail.snapshotText).not.toBe('');
 act(()=>setDirectionSnapshotSource(second));
 detail.snapshotText='';
 act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
 expect(detail.snapshotText).toBe('');
});
