import React from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {AstroOriginalDerivedPanel} from '../src/direction/AstroOriginalDerivedPanel';
import {TestDirectionBoard as AstroDirectBoard} from './support/directionRadixFixture';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({
 invokeUniversalBackendRpc:rpc,invokeRustBackend:rpc,isTauri:()=>false,calculateChartNative:vi.fn(),
}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=>null}));
const birth={date:'1990/05/18',time:'10:00:00',zone:'+08:00',lat:'30n15',lon:'120e10',hsys:1,zodiacal:0};
const chart=(params:Record<string,unknown>)=>({kind:'astrology',params:{...birth,...params},
 result:{chart:{objects:[{id:'Sun',lon:57}],houses:[]}}});
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockResolvedValue({});});

describe('派生盘旧档案顶层空设置',()=>{
 it.each(['harmonic','draconic','relocation'] as const)('%s 保留本命明确的空交点',async(method)=>{
  const source=chart({westNodeType:null,options:{westNodeType:'true'}});
  render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod={method}/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  expect(rpc.mock.calls.at(-1)?.[1].params.westNodeType).toBeNull();
 });
 it('顶层空容许度及留驻模式使用本命默认值，嵌套旧值不覆盖',async()=>{
  const source=chart({antisciaOrb:null,starOrb:null,starOrbMode:null,stationMarking:null,
   options:{antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude',stationMarking:'exactWindow'}});
  render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod="harmonic"/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  expect(rpc.mock.calls.at(-1)?.[1].params).toMatchObject({antisciaOrb:1,starOrb:1,starOrbMode:'flat',stationMarking:'off'});
  expect(screen.getByLabelText('派生盘映点容许度')).toHaveValue(1);
  expect(screen.getByLabelText('派生盘恒星容许度')).toHaveValue(1);
  expect(screen.getByLabelText('派生盘恒星星等轨档')).toHaveValue('flat');
  expect(screen.getByLabelText('派生盘留驻判定')).toHaveValue('off');
 });
 it('缺失顶层字段时仍继承嵌套选项',async()=>{
  const source=chart({options:{westNodeType:'true',antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude',stationMarking:'exactWindow'}});
  render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod="harmonic"/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  expect(rpc.mock.calls.at(-1)?.[1].params).toMatchObject({westNodeType:'true',antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude',stationMarking:'exactWindow'});
 });
 it('后端字段显式为空时不从旧 UI 别名恢复恒星设置',async()=>{
  const source=chart({starOrb:null,starOrbMode:null,options:{fixedStarOrb:5,fixedStarOrbMode:'byMagnitude'}});
  render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod="harmonic"/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  expect(rpc.mock.calls.at(-1)?.[1].params).toMatchObject({starOrb:1,starOrbMode:'flat'});
 });
 it('UI 别名为空时仍读取有效的嵌套后端字段',async()=>{
  const source=chart({fixedStarOrb:null,fixedStarOrbMode:null,options:{starOrb:5,starOrbMode:'byMagnitude'}});
  render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod="harmonic"/>);
  await waitFor(()=>expect(rpc).toHaveBeenCalled());
  expect(rpc.mock.calls.at(-1)?.[1].params).toMatchObject({starOrb:5,starOrbMode:'byMagnitude'});
 });
 it.each([
  ['本命后端字段明确为空', {starOrb:null,starOrbMode:null,options:{fixedStarOrb:5,fixedStarOrbMode:'byMagnitude'}},1,'flat'],
  ['本命缺少字段', {options:{fixedStarOrb:5,fixedStarOrbMode:'byMagnitude'}},5,'byMagnitude'],
  ['本命明确选择界面别名', {fixedStarOrb:2,fixedStarOrbMode:'flat',options:{starOrb:5,starOrbMode:'byMagnitude'}},2,'flat'],
 ])('手机星历派生盘保留%s的来源',async(_label,settings,orb,mode)=>{
  const width=window.innerWidth;
  Object.defineProperty(window,'innerWidth',{configurable:true,writable:true,value:390});
  vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:/max-width: (767|900|1023)px/.test(query),
   addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
  rpc.mockImplementation(async(name,args)=>{
   if(name==='astroextra/ephemeris')return {ResultCode:0,Result:{params:{limits:{}},ingresses:[],stations:[],lunarPhases:[],eclipses:[],transitAspects:[],dailyPositions:[],riseSet:[],phenomena:[],heliacal:[]}};
   if(args?.method==='ephemeris')return {year:2026,month:11,rows:[]};
   return {};
  });
  const source=chart(settings);
  const view=render(<AstroDirectBoard chart={source}/>);
  try{
   fireEvent.click(screen.getByRole('tab',{name:'星历'}));
   fireEvent.click(await screen.findByRole('tab',{name:'月表与扩展'}));
   fireEvent.click(await screen.findByRole('button',{name:'月表扩展'}));
   fireEvent.click(await screen.findByRole('checkbox',{name:'展开谐波龙首迁移'}));
   await waitFor(()=>expect(rpc.mock.calls.some(([,args])=>args?.method==='harmonic')).toBe(true));
   const params=rpc.mock.calls.filter(([,args])=>args?.method==='harmonic').at(-1)?.[1].params;
   expect(params).toMatchObject({starOrb:orb,starOrbMode:mode});
   if(mode==='flat')expect(screen.getByLabelText('派生盘恒星容许度')).toHaveValue(orb);
   else expect(screen.queryByLabelText('派生盘恒星容许度')).toBeNull();
   expect(screen.getByLabelText('派生盘恒星星等轨档')).toHaveValue(mode);
  }finally{
   view.unmount();
   vi.unstubAllGlobals();
   Object.defineProperty(window,'innerWidth',{configurable:true,writable:true,value:width});
  }
 });
});
