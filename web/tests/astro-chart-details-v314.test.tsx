import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectOption} from './helpers/select';
import {AstroChartDetails} from '../src/renderers/deck/AstroChartDetails';
import {AstroInfoDeck} from '../src/renderers/AstroInfoDeck';
import {classifyStorageKey as classifyProjectStorage} from '../src/platform/storage/storageKeyRegistry.js';
import {classifyStorageKey as classifyClassicalStorage} from '../src/renderers/astroClassical/storageKeyRegistry.js';
import reference from '../../rust/horosa-western/test-data/chart-details-v314.json';
import perfectionReference from '../../rust/horosa-western/test-data/perfections-v314.json';

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',async(importOriginal)=>({...(await importOriginal<typeof import('../src/platform/tauriBridge')>()),invokeUniversalBackendRpc:native.invoke}));
const chart={kind:'astrology',calculationId:'a',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n15',lon:'120e10',hsys:0},
 result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]}}};
const planets=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
const result=(terminal='Mars',variant='improved')=>({
 dispositors:{rows:planets.map(planet=>({planet,chain:[planet,terminal],end:'self'})),final:terminal},
 eminence:Array.from({length:20},(_,i)=>({id:i+1,test:`判据${i+1}`,lord:'Sun',hit:i===0})),
 anatomy:{rows:[...planets,'Asc'].map(point=>({point,sign:0,region:'头、面',organs:'器官',house:1})),
  sixthCusp:{sign:1,region:'颈、喉'},signs:Array.from({length:12},(_,sign)=>({sign,region:`部位${sign+1}`}))},
 bindhu:reference.cases[0].expected.bindhu,
 stats:reference.cases[0].expected.stats,
 cuspAspects:reference.cases[0].expected.cuspAspects,
 starAspects:reference.cases[0].expected.starAspects,
 degrees:reference.cases.find(c=>c.name===(variant==='classic'?'classic-node':'north'))!.expected.degrees,
 midpoints:reference.cases[0].expected.midpoints,
 hourAspects:reference.cases.find(c=>c.name===(variant==='classic'?'classic-node':'north'))!.expected.hourAspects,
 inMundo:reference.mundoFixtures.find(c=>c.name===(variant==='classic'?'classic-node-proportional':'north-proportional'))!.expected,
 accidental:reference.cases.find(c=>c.name===(variant==='classic'?'classic-node':'north'))!.expected.accidental,
 temperament:reference.cases.find(c=>c.name===(variant==='classic'?'classic-node':'north'))!.expected.temperament,
 sunPhases:reference.cases[0].expected.sunPhases,
 planetDetails:reference.cases[0].expected.planetDetails,
 astrodynes:reference.cases[0].expected.astrodynes,
 crisis:reference.cases[0].expected.crisis,
 fertility:reference.cases[0].expected.fertility,
 lunarDays:reference.cases[0].expected.lunarDays,
 hyleg:reference.cases.find(c=>c.name===(variant==='classic'?'classic-node':'north'))!.expected.hyleg,
 sect:reference.cases[0].expected.sect,
 hellenistic:reference.cases[0].expected.hellenistic,
 slavery:reference.cases[0].expected.slavery,
 considerations:reference.cases[0].expected.considerations,
 persian:reference.cases[0].expected.persian,
 receptions:reference.cases[0].expected.receptions,
 relations:reference.cases[0].expected.relations,
 topics:reference.cases[0].expected.topics,
 patterns:reference.cases[0].expected.patterns,
});
beforeEach(()=>{localStorage.removeItem('horosa.astro.details.v1');native.invoke.mockReset().mockResolvedValue(result());});

describe('3.14 盘面细节',()=>{
 it('只保存用户选择的细节表和算法，重开时恢复并用于请求',async()=>{
  native.invoke.mockImplementation(()=>new Promise(()=>{}));
  const view=render(<AstroChartDetails chartData={chart}/>);
  chooseSelectOption('盘面细节表','寿主');
  chooseSelectOption('细节计算版本','经典');
  chooseSelectOption('细节面的算法','元素面');
  chooseSelectOption('盘面细节表','月亮日');
  chooseSelectOption('月亮日算法','朔居中');
  chooseSelectOption('盘面细节表','世俗相位');
  chooseSelectOption('世俗位置算法','Placidus');
  chooseSelectOption('盘面细节表','中点');
  chooseSelectOption('中点坐标','赤经');
  expect(JSON.parse(localStorage.getItem('horosa.astro.details.v1')!)).toEqual({v:1,values:{
   detailTable:'midpoints',detailVariant:'classic',detailFaces:'element',detailLunar:'centered',detailMundo:'placidus',detailMidpoint:'ra',
  }});
  view.unmount();
  render(<AstroChartDetails chartData={chart}/>);
  expect(screen.getByRole('combobox',{name:'盘面细节表'})).toHaveTextContent('中点');
  expect(screen.getByRole('combobox',{name:'细节计算版本'})).toHaveTextContent('经典');
  expect(screen.getByRole('combobox',{name:'中点坐标'})).toHaveTextContent('赤经');
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'chartdetails',params:expect.objectContaining({variant:'classic',detailFaces:'element',lunarMethod:'centered',mundoSystem:'placidus',midpointCoord:'ra'}),
  }));
 });
 it('损坏的设置逐项回退，不影响其他有效选项，且打开时不改存储',()=>{
  const saved=JSON.stringify({v:1,values:{detailTable:'midpoints',detailVariant:'unknown',detailFaces:'element',detailMidpoint:'ra',detailLunar:17}});
  localStorage.setItem('horosa.astro.details.v1',saved);
  native.invoke.mockImplementation(()=>new Promise(()=>{}));
  render(<AstroChartDetails chartData={chart}/>);
  expect(screen.getByRole('combobox',{name:'盘面细节表'})).toHaveTextContent('中点');
  expect(screen.getByRole('combobox',{name:'细节计算版本'})).toHaveTextContent('改进');
  expect(screen.getByRole('combobox',{name:'中点坐标'})).toHaveTextContent('赤经');
  expect(localStorage.getItem('horosa.astro.details.v1')).toBe(saved);
 });
 it('设置登记在备份范围，存储不可用时仍可在当前页面切换',()=>{
  for(const classify of [classifyProjectStorage,classifyClassicalStorage]){
   expect(classify('horosa.astro.details.v1')).toMatchObject({kind:'settings',backup:true});
  }
  const get=vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new DOMException('blocked','SecurityError');});
  const set=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new DOMException('blocked','SecurityError');});
  try{
   const view=render(<AstroChartDetails chartData={chart}/>);
   chooseSelectOption('盘面细节表','中点');
   expect(screen.getByRole('combobox',{name:'盘面细节表'})).toHaveTextContent('中点');
   view.unmount();
  }finally{get.mockRestore();set.mockRestore();}
 });
 it('展示 AstroDynes 十星、十二宫座与相位明细',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','AstroDynes');
  const planets=screen.getByRole('table',{name:'AstroDynes 行星'});
  expect(within(planets).getAllByRole('row')).toHaveLength(11);
  expect(within(planets).getByRole('row',{name:/太阳 10 94\.23 14\.30 108\.53/})).toBeTruthy();
  expect(within(screen.getByRole('table',{name:'AstroDynes 宫位'})).getAllByRole('row')).toHaveLength(13);
  expect(within(screen.getByRole('table',{name:'AstroDynes 星座'})).getAllByRole('row')).toHaveLength(13);
  expect(within(screen.getByRole('table',{name:'AstroDynes 相位'})).getByRole('row',{name:/太阳 月亮 半刑 3\.31° 2\.69 -2\.69/})).toBeTruthy();
 });
 it('拒绝不完整或无效的 AstroDynes 结果',async()=>{
  for(const astrodynes of [{...result().astrodynes,rows:result().astrodynes.rows.slice(1)},
   {...result().astrodynes,houses:result().astrodynes.houses.map((r,i)=>i===0?{...r,power:null}:r)}]){
   native.invoke.mockResolvedValueOnce({...result(),astrodynes});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('只在打开成相表时计算并展示正相位时刻',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve(request.params.detailTable==='perfections'
   ?{perfections:perfectionReference.cases[0].expected}:result('Mars',request.params.variant)));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  expect(native.invoke.mock.calls.some(([,request])=>request.params.detailTable==='perfections')).toBe(false);
  chooseSelectOption('盘面细节表','成相表');
  const table=await screen.findByRole('table',{name:'成相表'});
  expect(within(table).getAllByRole('row')).toHaveLength(30);
  expect(within(table).getByRole('row',{name:'月亮 合 海王星 2.77° 入 1980-01-15 16:54:02'})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'chartdetails',params:expect.objectContaining({detailTable:'perfections',variant:'improved'}),
  });
 });
 it('成相表空结果可显示，异常结果提示重试',async()=>{
  for(const payload of [{perfections:[]},{perfections:[{...perfectionReference.cases[0].expected[0],jd:null}]}]){
   localStorage.removeItem('horosa.astro.details.v1');
   native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve(request.params.detailTable==='perfections'?payload:result()));
   const view=render(<AstroChartDetails chartData={chart}/>);
   await screen.findByRole('table',{name:'专题主星'});
   chooseSelectOption('盘面细节表','成相表');
   if(payload.perfections.length===0)expect(await screen.findByText('没有在容许度内的星对。')).toBeTruthy();
   else expect(await screen.findByRole('alert')).toHaveTextContent('成相表结果不完整');
   view.unmount();
  }
 });
 it('成相表接受历史纪年的负年份',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve(request.params.detailTable==='perfections'
   ?{perfections:perfectionReference.cases.find(c=>c.name==='bce')!.expected}:result()));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','成相表');
  expect(await screen.findByRole('table',{name:'成相表'})).toHaveTextContent('-0044-');
 });
 it('成相表切换版本后不接受迟到的旧结果',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>{
   if(request.params.detailTable!=='perfections')return Promise.resolve(result('Mars',request.params.variant));
   return request.params.variant==='improved'?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve({perfections:[]});
  });
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','成相表');
  await waitFor(()=>expect(native.invoke.mock.calls.some(([,request])=>request.params.detailTable==='perfections')).toBe(true));
  chooseSelectOption('细节计算版本','经典');
  expect(await screen.findByText('没有在容许度内的星对。')).toBeTruthy();
  resolveOld({perfections:perfectionReference.cases[0].expected});
  await waitFor(()=>expect(screen.getByText('没有在容许度内的星对。')).toBeTruthy());
  expect(screen.queryByRole('table',{name:'成相表'})).toBeNull();
 });
 it('展示十一派寿主、寿主星及无法确定的结果',async()=>{
  const hyleg=reference.hylegCases.find(c=>c.name==='month-3-hour-6')!.expected;
  native.invoke.mockResolvedValueOnce({...result(),hyleg});
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','寿主');
  const table=screen.getByRole('table',{name:'寿主'});
  expect(within(table).getAllByRole('row')).toHaveLength(12);
  expect(within(table).getByRole('row',{name:'奥马尔 无 无'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:/托勒密/})).toBeTruthy();
  expect(screen.getByRole('region',{name:'寿主滚动区'})).toHaveAttribute('tabindex','0');
 });
 it('拒绝流派缺失、重复或寿主数据不一致的结果',async()=>{
  const rows=result().hyleg;
  for(const hyleg of [rows.slice(1),rows.map((row,i)=>i===1?rows[0]:row),rows.map((row,i)=>i===0?{...row,at:null}:row)]){
   native.invoke.mockResolvedValueOnce({...result(),hyleg});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('寿主切换面和版本时使用新结果，迟到的旧结果不能覆盖',async()=>{
  const noOmar=reference.hylegCases.find(c=>c.name==='month-3-hour-6')!.expected;
  let resolveElement:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>{
   if(request.params.variant==='classic')return Promise.resolve({...result('Mars','classic'),hyleg:noOmar});
   if(request.params.detailFaces==='element')return new Promise(resolve=>{resolveElement=resolve;});
   return Promise.resolve(result());
  });
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','寿主');
  chooseSelectOption('细节面的算法','元素面');
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'chartdetails',params:expect.objectContaining({variant:'improved',detailFaces:'element'}),
  }));
  chooseSelectOption('细节计算版本','经典');
  const table=await screen.findByRole('table',{name:'寿主'});
  expect(within(table).getByRole('row',{name:'奥马尔 无 无'})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'chartdetails',params:expect.objectContaining({variant:'classic',detailFaces:'element'}),
  });
  resolveElement(result());
  await waitFor(()=>expect(within(screen.getByRole('table',{name:'寿主'})).getByRole('row',{name:'奥马尔 无 无'})).toBeTruthy());
 });
 it('展示传统月亮日并能切换五种计算方法',async()=>{
  const byMethod=Object.fromEntries(reference.cases.map(c=>[c.expected.lunarDays.method,c.expected.lunarDays]));
  byMethod.traditional=reference.cases[0].expected.lunarDays;
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({...result(),lunarDays:byMethod[request.params.lunarMethod]}));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','月亮日');
  const table=screen.getByRole('table',{name:'月亮日'});
  expect(within(table).getByRole('row',{name:'5 1990-01-01 09:42:44 1990-01-02 10:14:19 24.53 时 在此日'})).toHaveAttribute('aria-current','true');
  chooseSelectOption('月亮日算法','朔居中');
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{
   method:'chartdetails',params:expect.objectContaining({lunarMethod:'centered'})}));
  expect(await screen.findByRole('columnheader',{name:'相'})).toBeTruthy();
  expect(within(screen.getByRole('table',{name:'月亮日'})).getAllByRole('row')).toHaveLength(31);
 });
 it('极区月出不可计算时说明原因，允许更换月亮日算法',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),lunarDays:reference.cases.find(c=>c.name==='lunar-polar')!.expected.lunarDays});
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','月亮日');
  expect(screen.getByText(/当地月亮这段时间不升起/)).toBeTruthy();
  expect(screen.getByRole('combobox',{name:'月亮日算法'})).toBeTruthy();
 });
 it('拒绝缺失、错序或多个出生日期标记的月亮日结果',async()=>{
  const original=result().lunarDays;
  for(const lunarDays of [
   {...original,rows:[]},
   {...original,rows:original.rows.map((row,i)=>i===1?{...row,day:3}:row)},
   {...original,rows:original.rows.map((row,i)=>i===0?{...row,current:true}:row)},
  ]){
   native.invoke.mockResolvedValueOnce({...result(),lunarDays});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('展示日月角距回归时刻和月座标记',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','受孕期');
  expect(screen.getByText(/出生时日月角距：48.31°/)).toBeTruthy();
  expect(screen.getByText(/不能用于判断受孕或胎儿性别/)).toBeTruthy();
  const table=screen.getByRole('table',{name:'受孕期'});
  expect(within(table).getAllByRole('row')).toHaveLength(13);
  expect(within(table).getByRole('row',{name:'2026-12-13 19:59:55 水瓶 9.80° 阳 · 男'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'2027-01-12 14:40:15 双鱼 10.13° 阴 · 女'})).toBeTruthy();
 });
 it('日月角距回归结果缺行、无序或月座不符时拒绝结果',async()=>{
  const original=result().fertility;
  for(const fertility of [
   {...original,rows:[]},
   {...original,rows:original.rows.map((row,i)=>i===1?{...row,jd:original.rows[0].jd}:row)},
   {...original,rows:original.rows.map((row,i)=>i===0?{...row,male:false}:row)},
  ]){
   native.invoke.mockResolvedValueOnce({...result(),fertility});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('按起盘月亮展示八个判断日和危机日',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','危机日');
  expect(screen.getByText('起病时月亮：水瓶 28.79°')).toBeTruthy();
  const table=screen.getByRole('table',{name:'危机日'});
  expect(within(table).getAllByRole('row')).toHaveLength(9);
  expect(within(table).getByRole('row',{name:'45° 1990-01-04 18:37:32 3.28 日 判断日'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'360° 1990-01-28 18:43:32 27.28 日 危机日'})).toBeTruthy();
 });
 it('危机日缺项、顺序或性质错误时拒绝结果',async()=>{
  const original=result().crisis;
  for(const crisis of [
   {...original,rows:original.rows.slice(0,7)},
   {...original,rows:original.rows.map((row,i)=>i===0?{...row,critical:true}:row)},
   {...original,rows:original.rows.map((row,i)=>i===1?{...row,days:1}:row)},
  ]){
   native.invoke.mockResolvedValueOnce({...result(),crisis});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('展示气质类型、分数和五项投票',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','气质');
  expect(screen.getByRole('status',{name:'气质结果'})).toHaveTextContent(/多血.*热冷 0.*湿干 -9/);
  const table=screen.getByRole('table',{name:'气质'});
  expect(within(table).getAllByRole('row')).toHaveLength(6);
  expect(within(table).getByRole('row',{name:'上升座 热 干'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'月相 热 湿'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'季节 冷 湿'})).toBeTruthy();
 });
 it('切换经典版后重新计算气质类型',async()=>{
  const fixtures=reference.temperamentFixtures;
  const idx=fixtures.findIndex((v,i)=>!v.classic&&fixtures[i+1]?.classic&&v.expected.type!==fixtures[i+1].expected.type);
  expect(idx).toBeGreaterThanOrEqual(0);
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({...result('Mars',request.params.variant),
   temperament:fixtures[idx+(request.params.variant==='classic'?1:0)].expected}));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','气质');
  expect(screen.getByRole('status',{name:'气质结果'})).toHaveTextContent(/胆汁.*热冷 \+27.*湿干 \+19/);
  chooseSelectOption('细节面的算法','元素面');
  await screen.findByRole('status',{name:'气质结果'});
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({detailFaces:'element'})});
  chooseSelectOption('细节计算版本','经典');
  expect(await screen.findByRole('status',{name:'气质结果'})).toHaveTextContent(/多血.*热冷 \+27.*湿干 \+19/);
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({variant:'classic'})});
 });
 it('气质缺票、类型不匹配或分数无效时拒绝结果',async()=>{
  for(const temperament of [
   {...result().temperament,votes:result().temperament.votes.slice(0,4)},
   {...result().temperament,type:2,name:'胆汁'},
   {...result().temperament,warm:null},
  ]){
   native.invoke.mockResolvedValueOnce({...result(),temperament});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('气质切换后迟到的旧版本不能覆盖新结果',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  const fixtures=reference.temperamentFixtures;
  const idx=fixtures.findIndex((v,i)=>!v.classic&&fixtures[i+1]?.classic&&v.expected.type!==fixtures[i+1].expected.type);
  native.invoke.mockImplementation((_name:string,request:any)=>request.params.variant==='improved'
   ?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve({...result('Mars','classic'),temperament:fixtures[idx+1].expected}));
  render(<AstroChartDetails chartData={chart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  chooseSelectOption('盘面细节表','气质');
  chooseSelectOption('细节计算版本','经典');
  expect(await screen.findByRole('status',{name:'气质结果'})).toHaveTextContent(/多血.*热冷 \+27.*湿干 \+19/);
  resolveOld({...result(),temperament:fixtures[idx].expected});
  await waitFor(()=>expect(screen.getByRole('status',{name:'气质结果'})).toHaveTextContent(/多血.*热冷 \+27.*湿干 \+19/));
 });
 it('展示十星的亮度、地平位置、速度变化和速度比',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','行星细节');
  const table=screen.getByRole('table',{name:'行星细节'});
  expect(within(table).getAllByRole('row')).toHaveLength(11);
  expect(within(table).getByRole('row',{name:'太阳 -26.90 — 0.00° 1951.8″ 179.22° 36.72° 36.74° 281.39° -23.03° 1.0195 减速 93.0% 93.0%'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'水星 0.62 22.6% 15.29° 8.6″ 160.11° 36.72° 36.75° 297.64° -20.48° -0.2288 加速 10.3% 16.3%'})).toBeTruthy();
 });
 it('行星细节缺行或数值不完整时拒绝结果',async()=>{
  for(const planetDetails of [result().planetDetails.slice(0,9),result().planetDetails.map((r,i)=>i===0?{...r,altitude:null}:r)]){
   native.invoke.mockResolvedValueOnce({...result(),planetDetails});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('展示五星与日十六相及下一次留',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','与日相位');
  const table=screen.getByRole('table',{name:'与日相位'});
  expect(within(table).getAllByRole('row')).toHaveLength(6);
  expect(within(table).getByRole('row',{name:'水星 西方逆行 15.29 1.26 逆行 将入光束 1990-01-20'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'土星 西方焦伤 5.14 0.43 顺行 亵渎 1990-05-05'})).toBeTruthy();
 });
 it('与日相位缺行或缺少下一次留的转向时拒绝结果',async()=>{
  for(const sunPhases of [result().sunPhases.slice(0,4),result().sunPhases.map((r,i)=>i===0?{...r,nextTurn:null}:r)]){
   native.invoke.mockResolvedValueOnce({...result(),sunPhases});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('展示偶然尊贵的各项分数、合计及并列时的命主星',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','偶然尊贵');
  const table=screen.getByRole('table',{name:'偶然尊贵'});
  expect(within(table).getAllByRole('row')).toHaveLength(8);
  expect(within(table).getByRole('row',{name:'太阳 +5 +2 0 0 0 -5 0 0 0 -1 +1'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'水星 +5 -2 -5 +2 -4 0 0 0 0 -1 -5'})).toBeTruthy();
  expect(screen.getByText('命主星：月亮')).toBeTruthy();
 });
 it('偶然尊贵切换经典版和面算法后显示重新计算的分数',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({...result('Mars',request.params.variant),
   accidental:reference.cases.find(c=>c.name===(request.params.variant==='classic'?'classic-node':request.params.detailFaces==='element'?'slavery-element-face':'slavery-chaldean-face'))!.expected.accidental}));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','偶然尊贵');
  expect(within(screen.getByRole('table',{name:'偶然尊贵'})).getByRole('row',{name:'太阳 +2 +2 0 0 0 0 0 0 0 +1 +5'})).toBeTruthy();
  chooseSelectOption('细节面的算法','元素面');
  let table=await screen.findByRole('table',{name:'偶然尊贵'});
  expect(within(table).getByRole('row',{name:'太阳 +2 +2 0 0 0 0 0 0 0 -1 +3'})).toBeTruthy();
  chooseSelectOption('细节计算版本','经典');
  table=await screen.findByRole('table',{name:'偶然尊贵'});
  expect(within(table).getByRole('row',{name:'月亮 +4 +2 0 0 0 0 0 0 +2 +1 +9'})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({variant:'classic',detailFaces:'element'})});
 });
 it('偶然尊贵缺项、总分错误或命主星不符时拒绝结果',async()=>{
  for(const accidental of [
   {...result().accidental,rows:result().accidental.rows.slice(0,6)},
   {...result().accidental,rows:result().accidental.rows.map((r,i)=>i===0?{...r,sum:99}:r)},
   {...result().accidental,geniture:'Mars'},
  ]){
   native.invoke.mockResolvedValueOnce({...result(),accidental});
   const view=render(<AstroChartDetails chartData={chart}/>);
   expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
   view.unmount();
  }
 });
 it('偶然尊贵切换后迟到的旧版本不能覆盖新结果',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>request.params.variant==='improved'
   ?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve(result('Mars','classic')));
  render(<AstroChartDetails chartData={chart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  chooseSelectOption('盘面细节表','偶然尊贵');
  chooseSelectOption('细节计算版本','经典');
  const table=await screen.findByRole('table',{name:'偶然尊贵'});
  expect(within(table).getByRole('row',{name:'月亮 +4 +2 0 0 0 0 0 0 +2 +1 +9'})).toBeTruthy();
  resolveOld(result());
  await waitFor(()=>expect(within(table).getByRole('row',{name:'月亮 +4 +2 0 0 0 0 0 0 +2 +1 +9'})).toBeTruthy());
 });
 it('展示世俗相位和各点在宫内的位置',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','世俗相位');
  const pairs=screen.getByRole('table',{name:'世俗相位'});
  const positions=screen.getByRole('table',{name:'各点世俗位置'});
  expect(within(pairs).getAllByRole('row')).toHaveLength(24);
  expect(within(pairs).getByRole('row',{name:'木星 天王星 冲 179.428° 0.57°'})).toBeTruthy();
  expect(within(positions).getByRole('row',{name:'太阳 280.474° 10 10.47°'})).toBeTruthy();
  expect(within(positions).getAllByRole('row')).toHaveLength(16);
 });
 it('选择十二种世俗位置并重新计算',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({...result('Mars',request.params.variant),
   inMundo:reference.mundoFixtures.find(c=>c.name===`north-${request.params.mundoSystem}`)!.expected}));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','世俗相位');
  for(const [label,system] of [['Placidus','placidus'],['Koch','koch'],['Porphyry','porphyry'],['Regiomontanus','regiomontanus'],
   ['Campanus','campanus'],['Alcabitius','alcabitius'],['子午','meridian'],['地平','horizontal'],['站心','topocentric'],['Morinus','morinus'],['Krusinski','krusinski'],['比例','proportional']] as const){
   chooseSelectOption('世俗位置算法',label);
   await screen.findByRole('table',{name:'各点世俗位置'});
   expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({mundoSystem:system})});
  }
 });
 it('宫制在高纬不可用时明确列出缺点而不显示虚构结果',async()=>{
  const polar=reference.mundoFixtures.find(c=>c.name==='polar-koch')!.expected;
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({...result('Mars',request.params.variant),
   inMundo:request.params.mundoSystem==='koch'?polar:result().inMundo}));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','世俗相位');
  chooseSelectOption('世俗位置算法','Koch');
  expect(await screen.findByText(/所选宫制在本纬度对太阳、月亮/)).toBeTruthy();
  expect(screen.getByText('没有可用的世俗位置。')).toBeTruthy();
  expect(screen.queryByRole('table',{name:'世俗相位'})).toBeNull();
 });
 it('拒绝世俗位置缺失或所选算法不匹配的结果',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),inMundo:{...result().inMundo,positions:result().inMundo.positions.slice(0,14)}});
  const view=render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  view.unmount();
  native.invoke.mockResolvedValueOnce({...result(),inMundo:{...result().inMundo,system:'koch'}});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('世俗算法切换后迟到的旧结果不能覆盖新表',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>request.params.mundoSystem==='proportional'
   ?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve({...result(),inMundo:reference.mundoFixtures.find(c=>c.name==='north-placidus')!.expected}));
  render(<AstroChartDetails chartData={chart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  chooseSelectOption('盘面细节表','世俗相位');
  chooseSelectOption('世俗位置算法','Placidus');
  const positions=await screen.findByRole('table',{name:'各点世俗位置'});
  expect(within(positions).getByRole('row',{name:'太阳 270.804° 10 0.80°'})).toBeTruthy();
  resolveOld(result());
  await waitFor(()=>expect(within(positions).getByRole('row',{name:'太阳 270.804° 10 0.80°'})).toBeTruthy());
 });
 it('展示广义时位的成相星对和各星时位',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','广义时位');
  expect(screen.getByText('成相 36 对')).toBeTruthy();
  const pairs=screen.getByRole('table',{name:'广义时位相位'});
  const bodies=screen.getByRole('table',{name:'各星时位'});
  expect(within(pairs).getAllByRole('row')).toHaveLength(37);
  expect(within(pairs).getByRole('row',{name:'太阳 月亮 六合 3.525 0.475'})).toBeTruthy();
  expect(within(bodies).getAllByRole('row')).toHaveLength(12);
  expect(within(bodies).getByRole('row',{name:'太阳 -0.68° -23.03° 5.946'})).toBeTruthy();
 });
 it('切换经典版重算时位与交点',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve(result('Mars',request.params.variant)));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','广义时位');
  chooseSelectOption('细节计算版本','经典');
  const bodies=await screen.findByRole('table',{name:'各星时位'});
  expect(within(bodies).getByRole('row',{name:'北交点 -38.60° -15.78° 3.150'})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({variant:'classic'})});
 });
 it('广义时位缺行、相位或版本错误时拒绝结果',async()=>{
  const broken={...result().hourAspects,pairs:result().hourAspects.pairs.slice(0,54)};
  native.invoke.mockResolvedValueOnce({...result(),hourAspects:broken});
  const view=render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  view.unmount();
  const badBody={...result().hourAspects,bodies:result().hourAspects.bodies.map((b,i)=>i===0?{...b,hour:NaN}:b)};
  native.invoke.mockResolvedValueOnce({...result(),hourAspects:badBody});
  const next=render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  next.unmount();
  native.invoke.mockResolvedValueOnce({...result(),hourAspects:{...result().hourAspects,variant:'classic'}});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('切换版本后旧时位结果不能覆盖新表',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>request.params.variant==='improved'
   ?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve(result('Mars','classic')));
  render(<AstroChartDetails chartData={chart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  chooseSelectOption('盘面细节表','广义时位');
  chooseSelectOption('细节计算版本','经典');
  const bodies=await screen.findByRole('table',{name:'各星时位'});
  expect(within(bodies).getByRole('row',{name:'北交点 -38.60° -15.78° 3.150'})).toBeTruthy();
  resolveOld(result());
  await waitFor(()=>expect(within(bodies).getByRole('row',{name:'北交点 -38.60° -15.78° 3.150'})).toBeTruthy());
 });
 it('显示十三点的黄经中点与和值',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','中点');
  const table=screen.getByRole('table',{name:'中点'});
  expect(within(table).getAllByRole('row')).toHaveLength(79);
  expect(within(table).getByRole('row',{name:'太阳 月亮 水瓶 4.63° 射手 9.26°'})).toBeTruthy();
 });
 it('六种坐标重新计算，世俗中点显示宫位',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result('Mars',request.params.variant),
   midpoints:reference.cases.find(c=>c.expected.midpoints.coord===request.params.midpointCoord)!.expected.midpoints,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','中点');
  chooseSelectOption('中点坐标','世俗位置');
  let table=await screen.findByRole('table',{name:'中点'});
  expect(within(table).getByRole('row',{name:'太阳 月亮 60.551° 3 121.102°'})).toBeTruthy();
  for(const [label,coord] of [['赤经','ra'],['方位角','azimuth'],['赤纬','declination'],['黄纬','latitude']] as const){
   chooseSelectOption('中点坐标',label);
   table=await screen.findByRole('table',{name:'中点'});
   expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({midpointCoord:coord})});
   expect(within(table).getAllByRole('row')).toHaveLength(79);
  }
 });
 it('缺行或返回错误坐标时拒绝展示中点结果',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),midpoints:{...result().midpoints,rows:result().midpoints.rows.slice(0,77)}});
  const view=render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  view.unmount();
  native.invoke.mockResolvedValueOnce({...result(),midpoints:{...result().midpoints,coord:'ra'}});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('坐标切换后迟到的旧计算不会覆盖新结果',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>request.params.midpointCoord==='ecliptic'
   ?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve({...result(),midpoints:reference.cases[1].expected.midpoints}));
  render(<AstroChartDetails chartData={chart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  chooseSelectOption('盘面细节表','中点');
  chooseSelectOption('中点坐标','世俗位置');
  const table=await screen.findByRole('table',{name:'中点'});
  expect(within(table).getByRole('row',{name:'太阳 月亮 60.551° 3 121.102°'})).toBeTruthy();
  resolveOld(result());
  await waitFor(()=>expect(within(table).getByRole('row',{name:'太阳 月亮 60.551° 3 121.102°'})).toBeTruthy());
 });
 it('展示改进版逐度性质和十二宫头',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','度数性质');
  const points=screen.getByRole('table',{name:'星点度数性质'});
  const cusps=screen.getByRole('table',{name:'宫头度数性质'});
  expect(within(points).getAllByRole('row')).toHaveLength(16);
  expect(within(cusps).getAllByRole('row')).toHaveLength(13);
  expect(points).toHaveTextContent('深陷(井)');
  expect(within(points).getByRole('row',{name:/月亮 水瓶 28.79° 阴 明 是/})).toBeTruthy();
  expect(within(cusps).getByRole('row',{name:/1 白羊 0.00° 木星 火星 白羊 白羊 1 阳 暗/})).toBeTruthy();
 });
 it('切换经典和元素面后显示两派明暗及对应宫头面主',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result('Mars',request.params.variant),
   degrees:reference.cases.find(c=>c.name===(request.params.variant==='classic'&&request.params.detailFaces==='element'?'topics-classic-element':request.params.variant==='classic'?'classic-node':'north'))!.expected.degrees,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','度数性质');
  chooseSelectOption('细节计算版本','经典');
  let points=await screen.findByRole('table',{name:'星点度数性质'});
  expect(points).toHaveTextContent('明暗甲');
  expect(within(points).getByRole('row',{name:/月亮 水瓶 28.79° 阳 明 暗 2 派/})).toBeTruthy();
  chooseSelectOption('细节面的算法','元素面');
  const cusps=await screen.findByRole('table',{name:'宫头度数性质'});
  expect(within(cusps).getByRole('row',{name:/2 金牛 0.00° 金星 金星/})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({variant:'classic',detailFaces:'element'})});
 });
 it('度数性质缺少宫头或格式错误时拒绝显示',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),degrees:{...result().degrees,cusps:result().degrees.cusps.slice(0,11)}});
  const view=render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  view.unmount();
  native.invoke.mockResolvedValueOnce({...result(),degrees:{...result().degrees,points:result().degrees.points.map((row,i)=>i===0?{...row,lightA:'unknown'}:row)}});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('展示亮星相位、恒星黄经和容许度',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','恒星相位');
  const table=screen.getByRole('table',{name:'恒星相位'});
  expect(within(table).getByRole('row',{name:'月亮 拱 参宿四 双子 28.62° 0.16°'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'火星 合 蝎心心宿二 射手 9.62° 0.14°'})).toBeTruthy();
 });
 it('没有亮星相位时给出空状态，缺失或超出容许度时拒绝结果',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),starAspects:[]});
  const view=render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','恒星相位');
  expect(screen.getByText('1° 内没有亮星相位。')).toBeTruthy();
  view.unmount();
  native.invoke.mockResolvedValueOnce({...result(),starAspects:[{...result().starAspects[0],orb:1.01}]});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('切换经典版时用真交点重算亮星相位',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result('Mars',request.params.variant),starAspects:reference.cases.find(c=>c.name===(request.params.variant==='classic'?'classic-node':'north'))!.expected.starAspects,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','恒星相位');
  expect(within(screen.getByRole('table',{name:'恒星相位'})).queryByText('北交点')).toBeNull();
  chooseSelectOption('细节计算版本','经典');
  const table=await screen.findByRole('table',{name:'恒星相位'});
  expect(within(table).getByRole('row',{name:/北交点 拱 参宿七/})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({variant:'classic'})});
 });
 it('展示相位格局与每个角内合相的点',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','相位格局');
  const table=screen.getByRole('table',{name:'相位格局'});
  expect(within(table).getByRole('row',{name:'五星聚 太阳+土星+天王星+海王星+天顶'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'T 三角 冥王星 / 北交点 / 南交点'})).toBeTruthy();
 });
 it('没有格局时给出空状态，角中缺少点时拒绝结果',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),patterns:[]});
  const view=render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','相位格局');
  expect(screen.getByText('本盘没有成形的格局。')).toBeTruthy();
  view.unmount();
  native.invoke.mockResolvedValueOnce({...result(),patterns:[{name:'大三角',corners:[['Sun'],[],['Moon']]}]});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('默认展示十九个专题、七星评分和所有并列主星',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  const table=await screen.findByRole('table',{name:'专题主星'});
  expect(within(table).getAllByRole('row')).toHaveLength(20);
  expect(within(table).getByRole('row',{name:'灵魂 9 4 5 3 12 6 20 土星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'朋友 0 10 5 13 10 5 13 金星、土星'})).toBeTruthy();
 });
 it('专题版本与面算法切换后重新计算并显示负分',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result('Mars',request.params.variant),topics:reference.cases.find(c=>c.name===(request.params.variant==='classic'&&request.params.detailFaces==='element'?'topics-classic-element':'north'))!.expected.topics,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('细节面的算法','元素面');
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('细节计算版本','经典');
  const table=await screen.findByRole('table',{name:'专题主星'});
  expect(within(table).getByRole('row',{name:'子女 14 9 11 11 31 12 17 火星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'各星自身 0 0 1 0 3 -5 1 火星'})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({variant:'classic',detailFaces:'element'})});
 });
 it('专题分数缺失或主星与最高分不一致时拒绝结果',async()=>{
  const broken=result().topics.map((row,i)=>i===0?{...row,scores:{...row.scores,Sun:null}}:row);
  native.invoke.mockResolvedValueOnce({...result(),topics:broken});
  const view=render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  view.unmount();
  const wrong=result().topics.map((row,i)=>i===0?{...row,winners:['Moon']}:row);
  native.invoke.mockResolvedValueOnce({...result(),topics:wrong});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('切换专题算法后迟到的旧结果不会覆盖新表',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>request.params.detailFaces==='chaldean'
   ?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve({...result(),topics:reference.cases.find(c=>c.name==='topics-classic-element')!.expected.topics}));
  render(<AstroChartDetails chartData={chart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  chooseSelectOption('细节面的算法','元素面');
  const table=await screen.findByRole('table',{name:'专题主星'});
  expect(within(table).getByRole('row',{name:'子女 14 9 11 11 31 12 17 火星'})).toBeTruthy();
  resolveOld(result());
  await waitFor(()=>expect(within(table).getByRole('row',{name:'子女 14 9 11 11 31 12 17 火星'})).toBeTruthy());
 });
 it('使用真实本命参数计算，并显示三张可用表',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','定位星链');
  const table=screen.getByRole('table',{name:'定位星链'});
  expect(table).toHaveTextContent('太阳');
  expect(screen.getByText('最终定位星：火星')).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({date:'1990/01/01',zone:'+08:00',lat:'30n15',lon:'120e10'})});
  chooseSelectOption('盘面细节表','名望判据');
  expect(within(screen.getByRole('table',{name:'名望判据'})).getByText('判据1')).toBeTruthy();
  chooseSelectOption('盘面细节表','人体对应');
  expect(screen.getByRole('table',{name:'人体对应'})).toHaveTextContent('头、面');
  expect(screen.getByText(/第六宫头.*颈、喉/)).toBeTruthy();
  const signTable=screen.getByRole('table',{name:'十二星座所管部位'});
  expect(within(signTable).getAllByRole('row')).toHaveLength(13);
  expect(within(signTable).getByRole('row',{name:'白羊 部位1'})).toBeTruthy();
  expect(within(signTable).getByRole('row',{name:'双鱼 部位12'})).toBeTruthy();
 });
 it('展示参考盘的部分相位及同度投照目标',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','部分相位');
  const table=screen.getByRole('table',{name:'部分相位'});
  expect(within(table).getAllByRole('row')).toHaveLength(16);
  expect(within(table).getByRole('row',{name:'太阳 摩羯 10.47° 第 11 度 双鱼、天蝎 白羊、天秤 金牛、处女 巨蟹'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:/北交点.*第 19 度/})).toBeTruthy();
 });
 it('展示十五个点的统计分类与空项目',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','统计');
  const table=screen.getByRole('table',{name:'统计'});
  expect(within(table).getAllByRole('row')).toHaveLength(25);
  expect(within(table).getByRole('row',{name:/元素 火 3 火星、南交点、上升/})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'尊贵 陷 0 无'})).toBeTruthy();
 });
 it('统计页切换版本后重新计算，而非继续显示旧统计',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>{
   const sample=reference.cases.find(c=>c.name===(request.params.variant==='classic'?'north-night':'north'))!;
    return Promise.resolve({...result('Mars',request.params.variant),bindhu:sample.expected.bindhu,stats:sample.expected.stats});
  });
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','统计');
  chooseSelectOption('细节计算版本','经典');
  const table=await screen.findByRole('table',{name:'统计'});
  expect(within(table).getByRole('row',{name:/元素 水 7/})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({variant:'classic'})});
 });
 it('统计数据缺项时提示错误，不把缺失项当成零',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),stats:{...result().stats,element:{fire:['Sun']}}});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  expect(screen.queryByRole('table',{name:'定位星链'})).toBeNull();
 });
 it('显示宫头相位的相位、容许度和入离状态',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','宫头相位');
  const table=screen.getByRole('table',{name:'宫头相位'});
  expect(within(table).getByRole('row',{name:'月亮 2 宫 六合 1.21° 入'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'水星 1 宫 六合 4.24° 离'})).toBeTruthy();
  expect(within(table).getAllByText('—').length).toBeGreaterThan(0);
 });
 it('展示七星的昼夜派判定与三分主',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','昼夜派');
  const table=screen.getByRole('table',{name:'昼夜派'});
  expect(within(table).getAllByRole('row')).toHaveLength(8);
  expect(within(table).getByRole('row',{name:'太阳 是 是 否 是 否 否 否 否 金星、月亮、火星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'水星 否 否 是 否 否 否 是 否 金星、月亮、火星'})).toBeTruthy();
 });
 it('昼夜派切换版本后显示新计算结果',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result('Mars',request.params.variant),sect:reference.cases.find(c=>c.name===(request.params.variant==='classic'?'north-night':'north'))!.expected.sect,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','昼夜派');
  chooseSelectOption('细节计算版本','经典');
  const table=await screen.findByRole('table',{name:'昼夜派'});
  expect(within(table).getByRole('row',{name:'太阳 是 否 否 否 否 是 否 否 火星、金星、月亮'})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({variant:'classic'})});
 });
 it('昼夜派结果缺字段时提示结果不完整',async()=>{
  const broken=result().sect.map((row,index)=>index===0?{...row,east:null}:row);
  native.invoke.mockResolvedValueOnce({...result(),sect:broken});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  expect(screen.queryByRole('table',{name:'定位星链'})).toBeNull();
 });
 it('展示希腊化主星、三分主和界主等六项',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','希腊化细节');
  const table=screen.getByRole('table',{name:'希腊化细节'});
  expect(within(table).getAllByRole('row')).toHaveLength(7);
  expect(within(table).getByRole('row',{name:'主星 太阳'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'三分主 金星、月亮、火星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'界主 木星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'宫主 土星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'月亮下一座座主 木星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'本派光体界主 木星'})).toBeTruthy();
 });
 it('希腊化细节可显示上升为主星与两位三分主',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),hellenistic:{...reference.cases.find(c=>c.name==='hellenistic-asc')!.expected.hellenistic,triplicity:['Sun','Mars']}});
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','希腊化细节');
  const table=screen.getByRole('table',{name:'希腊化细节'});
  expect(within(table).getByRole('row',{name:'主星 上升'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'三分主 太阳、火星'})).toBeTruthy();
 });
 it('希腊化细节缺项时拒绝显示结果',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),hellenistic:{...result().hellenistic,sectTerm:null}});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('展示奴役九项判据，空项显示否并合并重复星名',async()=>{
  const slavery=result().slavery.map(row=>row.id===6?{...row,planets:['Saturn','Saturn']}:row);
  native.invoke.mockResolvedValueOnce({...result(),slavery});
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','奴役判据');
  const table=screen.getByRole('table',{name:'奴役判据'});
  expect(within(table).getAllByRole('row')).toHaveLength(10);
  expect(within(table).getByRole('row',{name:'太阳在果宫 否'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'日、月、金、木在地平线下 木星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'日月定位星在果宫 土星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'日或月入相位火、土 太阳'})).toBeTruthy();
 });
 it('切换面的算法后重新计算奴役判据',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result(),slavery:reference.cases.find(c=>c.name===(request.params.detailFaces==='element'?'slavery-element-face':'slavery-chaldean-face'))!.expected.slavery,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','奴役判据');
  expect(within(screen.getByRole('table',{name:'奴役判据'})).getByRole('row',{name:'日月定位星游走 土星'})).toBeTruthy();
  chooseSelectOption('细节面的算法','元素面');
  const table=await screen.findByRole('table',{name:'奴役判据'});
  expect(within(table).getByRole('row',{name:'日月定位星游走 否'})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({detailFaces:'element'})});
 });
 it('奴役判据缺项时提示结果不完整',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),slavery:result().slavery.slice(0,8)});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('展示十三项判前考量与各自结果',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','判前考量');
  const table=screen.getByRole('table',{name:'判前考量'});
  expect(within(table).getAllByRole('row')).toHaveLength(14);
  expect(within(table).getByRole('row',{name:'行星时主与上升无关联 是'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'上升不足 3° 否'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'月亮空亡 是'})).toBeTruthy();
 });
 it('判前考量缺项时拒绝显示不完整结果',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),considerations:result().considerations.slice(0,12)});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('展示波斯尊贵的各项分数与合计',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','波斯尊贵');
  const table=screen.getByRole('table',{name:'波斯尊贵'});
  expect(within(table).getAllByRole('row')).toHaveLength(8);
  expect(within(table).getByRole('row',{name:'太阳 0 0 0 0 0 11 11'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'土星 5 0 0 0 0 11 16'})).toBeTruthy();
 });
 it('切换面的算法后更新波斯尊贵分数',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result(),persian:reference.cases.find(c=>c.name===(request.params.detailFaces==='element'?'slavery-element-face':'slavery-chaldean-face'))!.expected.persian,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','波斯尊贵');
  expect(within(screen.getByRole('table',{name:'波斯尊贵'})).getByRole('row',{name:/太阳 .* 1 .* 7$/})).toBeTruthy();
  chooseSelectOption('细节面的算法','元素面');
  const table=await screen.findByRole('table',{name:'波斯尊贵'});
  expect(within(table).getByRole('row',{name:/太阳 .* 0 .* 6$/})).toBeTruthy();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({detailFaces:'element'})});
 });
 it('波斯尊贵分数缺项时拒绝显示不完整结果',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),persian:result().persian.slice(0,6)});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('展示互容关系及对应星对',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','互容');
  const table=screen.getByRole('table',{name:'互容'});
  expect(within(table).getByRole('row',{name:'三分互容 金星 土星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'界互容 火星 木星'})).toBeTruthy();
 });
 it('互容切换面算法后显示新的星对',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result(),receptions:reference.cases.find(c=>c.name===(request.params.detailFaces==='element'?'receptions-element-face':'receptions-chaldean-face'))!.expected.receptions,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','互容');
  expect(within(screen.getByRole('table',{name:'互容'})).getByRole('row',{name:'面互容 水星 土星'})).toBeTruthy();
  chooseSelectOption('细节面的算法','元素面');
  const table=await screen.findByRole('table',{name:'互容'});
  expect(within(table).getByRole('row',{name:'面互容 水星 木星'})).toBeTruthy();
  expect(within(table).queryByRole('row',{name:'面互容 水星 土星'})).toBeNull();
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',{method:'chartdetails',params:expect.objectContaining({detailFaces:'element'})});
 });
 it('互容没有结果和无效结果分别显示',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),receptions:[]});
  const view=render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','互容');
  expect(screen.getByText('本盘没有互容。')).toBeTruthy();
  view.unmount();
  native.invoke.mockResolvedValueOnce({...result(),receptions:[{type:11,name:'错误',a:'Sun',b:'Moon'}]});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('展示十类行星关系、星对与空结果',async()=>{
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','行星关系');
  const table=screen.getByRole('table',{name:'行星关系'});
  expect(within(table).getAllByRole('row')).toHaveLength(11);
  expect(within(table).getByRole('row',{name:'喜乐之位 无'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'后退(甲说) 火星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'推进本性 木星→月亮'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'推进力量 月亮→木星'})).toBeTruthy();
 });
 it('切换面算法后重新计算行星关系',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result(),relations:reference.cases.find(c=>c.name===(request.params.detailFaces==='element'?'relations-element-face':'relations-chaldean-face'))!.expected.relations,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','行星关系');
  expect(within(screen.getByRole('table',{name:'行星关系'})).getByRole('row',{name:'推进本性 太阳→月亮、金星→月亮、火星→水星'})).toBeTruthy();
  chooseSelectOption('细节面的算法','元素面');
  const table=await screen.findByRole('table',{name:'行星关系'});
  expect(within(table).getByRole('row',{name:'推进本性 太阳→月亮、火星→水星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'推进力量 水星→火星'})).toBeTruthy();
  expect(within(table).getByRole('row',{name:'整座互容 水星→土星'})).toBeTruthy();
 });
 it('行星关系缺项时拒绝显示不完整结果',async()=>{
  native.invoke.mockResolvedValueOnce({...result(),relations:result().relations.slice(0,9)});
  render(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
 });
 it('切换经典版本后重新计算，交点使用经典口径',async()=>{
  native.invoke.mockImplementation((_name:string,request:any)=>Promise.resolve({
   ...result('Mars',request.params.variant),bindhu:reference.cases.find(c=>c.name===(request.params.variant==='classic'?'classic-node':'north'))!.expected.bindhu,
  }));
  render(<AstroChartDetails chartData={chart}/>);
  await screen.findByRole('table',{name:'专题主星'});
  chooseSelectOption('盘面细节表','部分相位');
  chooseSelectOption('细节计算版本','经典');
  const table=await screen.findByRole('table',{name:'部分相位'});
  await waitFor(()=>expect(within(table).getByRole('row',{name:/北交点.*第 17 度/})).toBeTruthy());
 });
 it('换盘时立即清除旧表，迟到响应不能覆盖新盘',async()=>{
  let resolveOld:(value:any)=>void=()=>{};
  native.invoke.mockImplementation((_name:string,request:any)=>request.params.date==='1990/01/01'
   ?new Promise(resolve=>{resolveOld=resolve;}):Promise.resolve(result('Venus')));
  const view=render(<AstroChartDetails chartData={chart}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  chooseSelectOption('盘面细节表','定位星链');
  const next={...chart,calculationId:'b',params:{...chart.params,date:'2001/01/01'}};
  view.rerender(<AstroChartDetails chartData={next}/>);
  expect(await screen.findByText('最终定位星：金星')).toBeTruthy();
  resolveOld(result('Saturn'));
  await waitFor(()=>expect(screen.queryByText('最终定位星：土星')).toBeNull());
 });
 it('缺少来源、失败和不完整结果都不冒充有效表，失败可重试',async()=>{
  const view=render(<AstroChartDetails chartData={{...chart,params:{...chart.params,zone:''}}}/>);
  expect(screen.getByText(/缺少真实本命/)).toBeTruthy();
  expect(native.invoke).not.toHaveBeenCalled();
  native.invoke.mockResolvedValueOnce({dispositors:{rows:[]}}).mockResolvedValueOnce(result());
  view.rerender(<AstroChartDetails chartData={chart}/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('结果不完整');
  fireEvent.click(screen.getByRole('button',{name:'重试'}));
  expect(await screen.findByRole('table',{name:'专题主星'})).toBeTruthy();
 });
 it('资料栏只在本命盘提供细节页，并在打开时计算',async()=>{
  const view=render(<AstroInfoDeck chartData={chart}/>);
  expect(native.invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('tab',{name:'细节'}));
  expect(await screen.findByRole('table',{name:'专题主星'})).toBeTruthy();
  view.unmount();
  native.invoke.mockClear();
  render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly/>);
  expect(screen.queryByRole('tab',{name:'细节'})).toBeNull();
  expect(native.invoke).not.toHaveBeenCalled();
 });
});
