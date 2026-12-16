import {chooseSelectValue,openSelect} from './helpers/select';
import React from 'react';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/pairContext';
import {AstroZodiacalReleaseOriginalPanel} from '../src/direction/AstroZodiacalReleaseOriginalPanel';
import {writeAstroWheelVisualStyle} from '../src/renderers/astro/astroWheelVisualStore';

const backend=vi.hoisted(()=>({build:vi.fn(),calculate:vi.fn()}));
vi.mock('../src/ai/original/predictive/zrSnapshot',async importOriginal=>{
 const original=await importOriginal<typeof import('../src/ai/original/predictive/zrSnapshot')>();
 return {...original,buildZrL1List:backend.build,nativeZrLevelCaller:()=>vi.fn()};
});
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,calculateChartNative:backend.calculate,invokeUniversalBackendRpc:vi.fn(),
}));
const fixtures=JSON.parse(readFileSync(path.resolve(process.cwd(),'tests/fixtures/ai-zr-fixtures.json'),'utf8'));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30,signlon:0}));
const source=fixtures.chartObj;
const natal={params:source.params,result:{chart:{...source.chart,houses},lots:source.lots}};
const nodes=fixtures.lists['Leo/3'];
const aries=fixtures.lists['Aries/0'];
const response=(chart=natal)=>({params:{...chart.params,hsys:0},result:{...chart.result,params:{...chart.params,hsys:0}}});
const treeLevel=(level:number)=>Array.from(document.querySelectorAll(`[role="treeitem"][aria-level="${level}"]`)) as HTMLElement[];
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();writeAstroWheelVisualStyle('classical');backend.build.mockReset();backend.calculate.mockReset();
 backend.calculate.mockResolvedValue(response());
 backend.build.mockImplementation(async(_call:any,opts:any)=>opts.sign==='Aries'?aries:
  opts.stopLevelIdx===0?fixtures.lists['Leo/0']:nodes);
});
afterEach(()=>{vi.restoreAllMocks();__resetTechniqueSnapshots()});

describe('黄道星释参考页面',()=>{
 it('默认福点自动显示完整 L1，提供全部 23 个基点，并为盘面单独请求整宫制',async()=>{
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  expect(await screen.findByText('基于福点推运')).toBeTruthy();
  await waitFor(()=>expect(treeLevel(1)).toHaveLength(nodes.length));
  openSelect('黄道星释推运基点');
  expect(screen.getAllByRole('option')).toHaveLength(23);
  expect(screen.getByLabelText('黄道星释推运基点')).toHaveAttribute('data-value','Pars Fortuna');
  fireEvent.keyDown(screen.getByLabelText('黄道星释推运基点'),{key:'Escape'});
  expect(screen.queryByRole('button',{name:'计算传统时限'})).toBeNull();
  expect(backend.calculate).toHaveBeenCalledWith(expect.objectContaining({fullAstrology:true,
   params:expect.objectContaining({hsys:0,date:'1990/04/12',time:'08:30:00'})}));
  expect(natal.params.hsys).toBe(1);
 });
 it('整宫盘使用随外观切换的本命星盘配色',async()=>{
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(screen.getByLabelText('黄道星释整宫盘')
   .querySelector('svg')).toHaveAttribute('data-reference-palette','true'));
  const wheel=screen.getByLabelText('黄道星释整宫盘');
  expect(wheel.querySelector('circle')?.getAttribute('stroke')).toBe('var(--theme-ring-stroke, #C6A772)');
  expect(wheel.querySelector('[data-zodiac-label="Aries"]')?.getAttribute('fill')).toBe('#ff6f58');
 });
 it('关闭星体随星座配色时，黄道星座环仍保留各星座颜色',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,32,128,256,8192]));
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(screen.getByLabelText('黄道星释整宫盘')
   .querySelector('[data-zodiac-label="Aries"]')?.getAttribute('fill'))
   .toBe('#ff6f58'));
 });
 it('星座环的三分主星标记和参考盘一致，保留间距但不额外显示文字',async()=>{
  localStorage.setItem('xuanyu.astro.chartDisplay',JSON.stringify([1,2,8,16,128,256,8192]));
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(screen.getByLabelText('黄道星释整宫盘').querySelectorAll('[data-zodiac-label="三"]')).toHaveLength(12));
  expect([...screen.getByLabelText('黄道星释整宫盘').querySelectorAll('[data-zodiac-label="三"]')].every(node=>node.textContent==='')).toBe(true);
 });
 it('可展开四级并点选运期，在盘上高亮该座及其四、七、十座',async()=>{
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(backend.build).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({stopLevelIdx:3})));
  for(let level=1;level<=3;level++){
   const row=treeLevel(level)[0];
   await waitFor(()=>expect(within(row).getByRole('button',{name:new RegExp(`展开 第${level}层`)})).toBeTruthy());
   fireEvent.click(within(row).getByRole('button',{name:new RegExp(`展开 第${level}层`)}));
  }
  expect(treeLevel(4).length).toBeGreaterThan(0);
  const first=treeLevel(1)[0];
  fireEvent.click(within(first).getByRole('button',{name:/选择 L1/}));
  const wheel=screen.getByLabelText('黄道星释整宫盘');
  expect(wheel.querySelectorAll('[data-zr-highlight="primary"]')).toHaveLength(1);
  expect(wheel.querySelector('[data-zr-highlight="primary"]')?.getAttribute('data-zr-sign')).toBe('Leo');
  expect(wheel.querySelectorAll('[data-zr-highlight="angular"]')).toHaveLength(3);
 });
 it('可用方向键展开运期并在父子和相邻运期之间移动焦点',async()=>{
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(treeLevel(1)[0]?.querySelector(':scope > .zr-row > .zr-toggle')).toBeTruthy());
  const root=treeLevel(1)[0];
  const rootButton=root.querySelector<HTMLButtonElement>(':scope > .zr-row > .zr-node')!;
  rootButton.focus();
  fireEvent.keyDown(rootButton,{key:'ArrowRight'});
  expect(root).toHaveAttribute('aria-expanded','true');
  const children=treeLevel(2);
  expect(children.length).toBeGreaterThan(1);
  const first=children[0].querySelector<HTMLButtonElement>(':scope > .zr-row > .zr-node')!;
  const second=children[1].querySelector<HTMLButtonElement>(':scope > .zr-row > .zr-node')!;
  fireEvent.keyDown(rootButton,{key:'ArrowRight'});
  expect(first).toHaveFocus();
  fireEvent.keyDown(first,{key:'ArrowDown'});
  expect(second).toHaveFocus();
  fireEvent.keyDown(second,{key:'ArrowUp'});
  expect(first).toHaveFocus();
  fireEvent.keyDown(first,{key:'ArrowLeft'});
  expect(rootButton).toHaveFocus();
  fireEvent.keyDown(rootButton,{key:'ArrowLeft'});
  expect(root).toHaveAttribute('aria-expanded','false');
  expect(rootButton).toHaveFocus();
  const last=treeLevel(1).at(-1)!.querySelector<HTMLButtonElement>(':scope > .zr-row > .zr-node')!;
  fireEvent.keyDown(rootButton,{key:'ArrowUp'});
  expect(last).toHaveFocus();
  fireEvent.keyDown(last,{key:'ArrowDown'});
  expect(rootButton).toHaveFocus();
 });
 it('切换星座基点时重新取表、清除选中高亮和 AI 层级选择',async()=>{
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await screen.findByText('基于福点推运');
  chooseSelectValue('黄道星释 AI 输出范围','l2_in_l1');
  chooseSelectValue('黄道星释推运基点','Aries');
  expect(await screen.findByText('基于牡羊推运')).toBeTruthy();
  await waitFor(()=>expect(backend.build).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({sign:'Aries'})));
  await waitFor(()=>expect(treeLevel(1)).toHaveLength(aries.length));
  expect(screen.getByLabelText('黄道星释 AI L1 选择')).toHaveAttribute('data-value','0');
  expect(screen.getByLabelText('黄道星释整宫盘').querySelectorAll('[data-zr-highlight]')).toHaveLength(0);
 });
 it('AI 四种范围跟随当前基点与选择，刷新事件返回相同快照',async()=>{
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('zodialrelease')?.content).toContain('L1-1：狮子-1990-04-12'));
  chooseSelectValue('黄道星释 AI 输出范围','l4_in_l3');
  await screen.findByLabelText('黄道星释 AI L3 选择');
  chooseSelectValue('黄道星释 AI L1 选择','1');
  chooseSelectValue('黄道星释 AI L2 选择','2');
  chooseSelectValue('黄道星释 AI L3 选择','3');
  await waitFor(()=>expect(loadTechniqueSnapshot('zodialrelease')?.content).toContain('输出某个L3下全部L4'));
  const detail:{module:string;snapshotText?:string}={module:'zodialrelease'};
  act(()=>window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot',{detail})));
  expect(detail.snapshotText).toBe(loadTechniqueSnapshot('zodialrelease')?.content);
  expect(detail.snapshotText).toContain('L1-2：');expect(detail.snapshotText).toContain('L2-3：');
  expect(detail.snapshotText).toContain('L3-4：');expect(detail.snapshotText).toContain('L4-1：');
 });
 it('AI 快照采用实际排盘回包的度分坐标',async()=>{
  const chart={...natal,params:{...natal.params,lon:120,lat:30},
   result:{...natal.result,params:{...natal.params,lon:'120e00',lat:'30n00'}}};
  render(<AstroZodiacalReleaseOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('zodialrelease')?.content).toContain('经纬度：120e00 30n00'));
  const detail:{module:string;snapshotText?:string}={module:'zodialrelease'};
  act(()=>window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot',{detail})));
  expect(detail.snapshotText).toContain('经纬度：120e00 30n00');
 });
 it('新基点不会被旧的迟到请求覆盖',async()=>{
  let resolveOld!:(value:any)=>void;
  backend.build.mockImplementation((_call:any,opts:any)=>opts.sign==='Leo'?
   new Promise(resolve=>{resolveOld=resolve}):Promise.resolve(aries));
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(backend.build).toHaveBeenCalled());
  chooseSelectValue('黄道星释推运基点','Aries');
  expect(await screen.findByText('基于牡羊推运')).toBeTruthy();
  await act(async()=>{resolveOld(nodes);await Promise.resolve()});
  expect(treeLevel(1)).toHaveLength(aries.length);
  expect(screen.getByLabelText('黄道星释推运基点')).toHaveAttribute('data-value','Aries');
 });
 it('同盘更换基点时保留上次期表，完成后替换且不把旧运期写成新基点快照',async()=>{
  let resolveNext!:(value:any)=>void;
  backend.build.mockImplementation((_call:any,opts:any)=>opts.sign==='Aries'
   ?new Promise(resolve=>{resolveNext=resolve})
   :Promise.resolve(opts.stopLevelIdx===0?fixtures.lists['Leo/0']:nodes));
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('zodialrelease')?.content).toContain('L1-1：狮子-1990-04-12'));
  const prior=loadTechniqueSnapshot('zodialrelease')?.content;
  chooseSelectValue('黄道星释推运基点','Aries');
  await waitFor(()=>expect(resolveNext).toBeTypeOf('function'));
  expect(treeLevel(1)).toHaveLength(nodes.length);
  expect(screen.getByRole('status')).toHaveTextContent('更新');
   expect(screen.getByRole('button',{name:'选择 L1 狮子 1990-04-12'})).toBeDisabled();
  expect(loadTechniqueSnapshot('zodialrelease')?.content).toBe(prior);
  expect(resolveTechniqueSnapshot('zodialrelease')).toBeNull();
  const pending:{module:string;snapshotText?:string}={module:'zodialrelease'};
  act(()=>window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot',{detail:pending})));
  expect(pending.snapshotText).toBeUndefined();
  expect(loadTechniqueSnapshot('zodialrelease')?.content).toBe(prior);
  await act(async()=>{resolveNext(aries);await Promise.resolve();});
  await waitFor(()=>expect(treeLevel(1)[0]).toHaveAttribute('data-zr-sign','Aries'));
   expect(within(treeLevel(1)[0]).getByRole('button',{name:/选择 L1/})).toBeEnabled();
  await waitFor(()=>expect(loadTechniqueSnapshot('zodialrelease')?.content).toContain('基于牡羊推运'));
  expect(resolveTechniqueSnapshot('zodialrelease')?.meta?.sourceSignature).toBe(sourceSignature(natal));
 });
 it('同盘参数变化保留旧表，换出生地点则立即隐藏旧表并拒绝迟到结果',async()=>{
  let resolveSame!:(value:any)=>void,resolveOther!:(value:any)=>void;
  const {rerender}=render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(treeLevel(1)).toHaveLength(nodes.length));
  backend.build.mockImplementationOnce(()=>new Promise(resolve=>{resolveSame=resolve}))
   .mockImplementationOnce(()=>new Promise(resolve=>{resolveOther=resolve}));
  const same={...natal,params:{...natal.params,hsys:0}};
  rerender(<AstroZodiacalReleaseOriginalPanel chart={same}/>);
  await waitFor(()=>expect(resolveSame).toBeTypeOf('function'));
  expect(treeLevel(1)).toHaveLength(nodes.length);
  expect(screen.getByRole('status')).toHaveTextContent('更新');
  const other={...same,params:{...same.params,lon:120.1}};
  rerender(<AstroZodiacalReleaseOriginalPanel chart={other}/>);
  await waitFor(()=>expect(resolveOther).toBeTypeOf('function'));
  expect(treeLevel(1)).toHaveLength(0);
  await act(async()=>{resolveSame(nodes);await Promise.resolve()});
  expect(treeLevel(1)).toHaveLength(0);
  await act(async()=>{resolveOther(nodes);await Promise.resolve()});
  await waitFor(()=>expect(treeLevel(1)).toHaveLength(nodes.length));
 });
 it('同盘换基点失败时保留旧表与原快照，重试成功后更新',async()=>{
  let fail=true;
  backend.build.mockImplementation((_call:any,opts:any)=>opts.sign==='Aries'&&fail
   ?Promise.reject(new Error('请求失败'))
   :Promise.resolve(opts.sign==='Aries'?aries:opts.stopLevelIdx===0?fixtures.lists['Leo/0']:nodes));
  render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('zodialrelease')?.content).toContain('L1-1：狮子-1990-04-12'));
  const prior=loadTechniqueSnapshot('zodialrelease')?.content;
  chooseSelectValue('黄道星释推运基点','Aries');
  expect(await screen.findByRole('alert')).toHaveTextContent('请求失败');
  expect(treeLevel(1)).toHaveLength(nodes.length);
  expect(loadTechniqueSnapshot('zodialrelease')?.content).toBe(prior);
  expect(resolveTechniqueSnapshot('zodialrelease')).toBeNull();
  const pending:{module:string;snapshotText?:string}={module:'zodialrelease'};
  act(()=>window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot',{detail:pending})));
  expect(pending.snapshotText).toBeUndefined();
  fail=false;
  fireEvent.click(screen.getByRole('button',{name:'重试计算'}));
  await waitFor(()=>expect(treeLevel(1)[0]).toHaveAttribute('data-zr-sign','Aries'));
  await waitFor(()=>expect(loadTechniqueSnapshot('zodialrelease')?.content).toContain('基于牡羊推运'));
 });
});
