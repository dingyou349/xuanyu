import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import results from './fixtures/module-results.json';
import {AstroOriginalDerivedPanel} from '../src/direction/AstroOriginalDerivedPanel';
import {buildAstroSnapshotContent} from '../src/ai/original/astro/astroAiSnapshot';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshot,resolveTechniqueSnapshotForChart,saveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {extractChartTechniqueContext} from '../src/aiTechniqueContext';
import {sourceSignature} from '../src/ai/sourceIdentity';

const native=vi.hoisted(()=>({invoke:vi.fn(),params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39N54',lon:'116E24',hsys:3}}));
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:native.invoke}));
vi.mock('../src/renderers/astro/astroOriginalRadixParams',()=>({buildVerifiedAstroRadix:()=>({hasBirth:true,params:native.params})}));
vi.mock('../src/renderers/astro/AstroWheel',()=>({AstroWheel:()=> <div>盘面</div>}));
const records=results as any;
const expectedSpecialty = {
 harmonic: ['[调波盘]', '调波数：H9', '日：本命黄经 280.47° → 调波 牡羊 4.27°',
  '月：本命黄经 328.79° → 调波 双子 19.10°', '水：本命黄经 295.76° → 调波 狮子 21.84°'],
 draconic: ['[龙盘]', '北交点 318.45°（平交点） → 归零白羊 0°（龙盘基准）', '宫位口径：整宫(随龙盘上升)',
  '日：本命黄经 280.47° → 龙盘 宝瓶 22.02°', '月：本命黄经 328.79° → 龙盘 牡羊 10.34°',
  '水：本命黄经 295.76° → 龙盘 双鱼 7.31°', '同频：天 合 中天（误差 0.617）',
  '同频：中天 合 天（误差 0.617）', '同频：日 合 海（误差 1.551）'],
 relocation: [],
};
const natal={kind:'astrology',params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39N54',lon:'116E24'}};
beforeEach(()=>{
 __resetTechniqueSnapshots();localStorage.clear();native.invoke.mockReset();
 native.invoke.mockImplementation(async(_name,args)=>records[args.method]);
});
describe('派生盘快照使用实际结果并在重算时失效',()=>{
 it.each(['harmonic','draconic','relocation'] as const)('%s 保存完整派生盘正文',async method=>{
  render(<AstroOriginalDerivedPanel chart={natal} chartParams={native.params} initialMethod={method}/>);
  await waitFor(()=>expect(loadTechniqueSnapshot(method)).toBeTruthy());
  const snapshot=loadTechniqueSnapshot(method)!;
  const base=buildAstroSnapshotContent(records[method].chart,native.params);
  expect(snapshot.content).toBe([base, expectedSpecialty[method].join('\n')].filter(Boolean).join('\n\n'));
  expect(snapshot.content).toContain('[星与虚点]');
  if (method === 'relocation') {
    expect(snapshot.meta).toMatchObject({ partial: true, relocationParams: expect.objectContaining(native.params) });
    expect(snapshot.meta?.relocationExtrasFingerprint).toBeTypeOf('string');
  }
  expect(resolveTechniqueSnapshotForChart(method,natal)?.content).toBe(snapshot.content);
  const other={...natal,params:{...natal.params,date:'2001/01/01'}};
  expect(resolveTechniqueSnapshotForChart(method,other)).toBeNull();
  expect(extractChartTechniqueContext(other,[method],{includeMountedSnapshots:false}).fullText).not.toContain(snapshot.content);
 });
 it('切换方法后的请求失败时不把旧方法结果存入新方法',async()=>{
  let reject!: (error:Error)=>void;
  saveTechniqueSnapshot('draconic','旧龙盘记录',{sourceSignature:sourceSignature(natal)});
  native.invoke.mockImplementation((_name,args)=>args.method==='draconic'?
   new Promise((_resolve,fail)=>{reject=fail;}):Promise.resolve(records.harmonic));
  render(<AstroOriginalDerivedPanel chart={natal} chartParams={native.params} initialMethod="harmonic"/>);
  await waitFor(()=>expect(loadTechniqueSnapshot('harmonic')).toBeTruthy());
  fireEvent.change(screen.getByLabelText('派生盘技法'),{target:{value:'draconic'}});
  await waitFor(()=>expect(reject).toBeTypeOf('function'));
  expect(resolveTechniqueSnapshot('draconic')).toBeNull();
  reject(new Error('请求失败'));
  await screen.findByRole('alert');
  expect(resolveTechniqueSnapshot('draconic')).toBeNull();
  expect(loadTechniqueSnapshot('draconic')?.content).toBe('旧龙盘记录');
 });
 it('同一方法参数修改后，计算未完成时旧快照不可用',async()=>{
  let resolve!: (value:unknown)=>void;
  native.invoke.mockImplementation((_name,args)=>args.params.harmonic===13?
   new Promise(done=>{resolve=done;}):Promise.resolve(records.harmonic));
  render(<AstroOriginalDerivedPanel chart={natal} chartParams={native.params} initialMethod="harmonic"/>);
  await waitFor(()=>expect(resolveTechniqueSnapshot('harmonic')).toBeTruthy());
  fireEvent.change(screen.getByLabelText('谐波数'),{target:{value:'13'}});
  await waitFor(()=>expect(resolve).toBeTypeOf('function'));
  expect(resolveTechniqueSnapshot('harmonic')).toBeNull();
  resolve(records.harmonic);
  await waitFor(()=>expect(resolveTechniqueSnapshot('harmonic')).toBeTruthy());
 });
 it('旧版无来源记录不能作为当前命盘的派生盘快照',()=>{
  saveTechniqueSnapshot('harmonic','旧版未标记命盘的派生盘');
  expect(resolveTechniqueSnapshotForChart('harmonic',natal)).toBeNull();
  expect(extractChartTechniqueContext(natal,['harmonic'],{includeMountedSnapshots:false}).fullText).not.toContain('旧版未标记命盘的派生盘');
 });
 it('不完整的星体或宫位结果不能激活旧快照',async()=>{
  saveTechniqueSnapshot('harmonic','先前结果',{sourceSignature:sourceSignature(natal)});
  native.invoke.mockResolvedValue({chart:{chart:{objects:[{id:'Sun'}],houses:[]}}});
  render(<AstroOriginalDerivedPanel chart={natal} chartParams={native.params} initialMethod="harmonic"/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  await waitFor(()=>expect(screen.queryByTestId('technique-skeleton')).not.toBeInTheDocument());
  expect(resolveTechniqueSnapshotForChart('harmonic',natal)).toBeNull();
  expect(loadTechniqueSnapshot('harmonic')?.content).toBe('先前结果');
 });
 it('过期请求返回后不能覆盖新的派生盘快照',async()=>{
  let finishOld!: (value:unknown)=>void;
  native.invoke.mockImplementation((_name,args)=>args.params.harmonic===9?
   new Promise(done=>{finishOld=done;}):Promise.resolve(records.harmonic));
  render(<AstroOriginalDerivedPanel chart={natal} chartParams={native.params} initialMethod="harmonic"/>);
  await waitFor(()=>expect(finishOld).toBeTypeOf('function'));
  fireEvent.change(screen.getByLabelText('谐波数'),{target:{value:'13'}});
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('harmonic',natal)).toBeTruthy());
  const fresh=loadTechniqueSnapshot('harmonic');
  finishOld(records.draconic);
  await Promise.resolve();
  expect(loadTechniqueSnapshot('harmonic')).toEqual(fresh);
 });
});
