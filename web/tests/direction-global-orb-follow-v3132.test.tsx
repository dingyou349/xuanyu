import React, {StrictMode} from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';
import {AstroSolarArcOriginalPanel} from '../src/direction/AstroSolarArcOriginalPanel';
import {AstroPlanetaryArcNativePanel} from '../src/direction/AstroPlanetaryArcNativePanel';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {TestDirectionBoard} from './support/directionRadixFixture';
import {__resetClassicalGlobalsCacheForTest,setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {chooseSelectValue} from './helpers/select';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/renderers/astro/AstroWheel',()=>({AstroWheel:()=> <div>single wheel</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>comparison wheel</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
vi.mock('../src/components/CityPickerModal',()=>({CityPickerModal:({isOpen,onConfirm}:any)=>isOpen?
 <button type="button" onClick={()=>onConfirm({latitude:40,longitude:-74,zone:'-05:00',cityName:'测试城市'})}>选中测试城市</button>:null}));
const objects=[{id:'Sun',lon:280},{id:'Moon',lon:320}];
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart:any={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects,houses},lots:[]}};
const result={date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},ageYears:36,rateKey:'persian',direction:'direct',
 chart:{objects,aspects:[]},natalChart:{chart:{objects,houses},lots:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},
 dirChart:{chart:{objects,houses},lots:[]},lots:[]};
const pages=[
 {name:'流年',label:'流年相位容许度',title:'指定年份实时行运盘与本命',method:'transits',panel:()=> <AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>},
 {name:'日返',label:'返照相位容许度',title:'太阳重返本命黄经返照盘',method:'solar_lunar_return',panel:()=> <AstroSolarLunarReturnOriginalPanel type="solar" chart={chart} chartParams={chart.params}/>},
 {name:'月返',label:'返照相位容许度',title:'月亮重返本命月运返照盘',method:'solar_lunar_return',panel:()=> <AstroSolarLunarReturnOriginalPanel type="lunar" chart={chart} chartParams={chart.params}/>},
 {name:'小限',label:'小限相位容许度',title:'希腊化一年一宫十二命限',method:'profection',panel:()=> <AstroProfectionOriginalPanel chart={chart} chartParams={chart.params}/>},
 {name:'太阳弧',label:'太阳弧相位容许度',title:'太阳每日赤经弧统领群星',method:'solar_arc',panel:()=> <AstroSolarArcOriginalPanel chart={chart} chartParams={chart.params}/>},
 {name:'行星弧',label:'相位容许度',title:'各大行星象征度数弧推进',method:'planetary_arc',panel:()=> <AstroPlanetaryArcNativePanel chart={chart} chartParams={chart.params}/>},
 {name:'波斯向运',label:'波斯向运容许度',title:'中世纪波斯阿拉伯向运法',method:'persianchart',panel:()=> <AstroPersianOriginalPanel chart={chart} chartParams={chart.params}/>},
];
const requested=(method:string)=>rpc.mock.calls.filter(call=>call[1].method===method).at(-1)?.[1].params.asporb;
const setGlobal=(value:number)=>act(()=>setClassicalChartGlobal('transitOrb',value));
const selectOrb=(label:string)=>['相位容许度','小限相位容许度','太阳弧相位容许度','返照相位容许度','流年相位容许度'].includes(label);
const changeOrb=(label:string,value:string)=>selectOrb(label)?chooseSelectValue(label,value):fireEvent.change(screen.getByLabelText(label),{target:{value}});
const expectOrb=(label:string,value:number)=>selectOrb(label)
 ?expect(screen.getByRole('combobox',{name:label})).toHaveAttribute('data-value',String(value))
 :expect(screen.getByLabelText(label)).toHaveValue(label==='波斯向运容许度'?value:String(value));
beforeEach(()=>{localStorage.clear();sessionStorage.clear();__resetTechniqueSnapshots();__resetClassicalGlobalsCacheForTest();setClassicalChartGlobal('transitOrb',1);rpc.mockReset().mockResolvedValue(result);});
afterEach(()=>{__resetTechniqueSnapshots();__resetClassicalGlobalsCacheForTest();});

it.each(pages)('$name 全局容许度只覆盖原全局值，手选当前值后恢复跟随',async({label,method,panel})=>{
 render(<StrictMode>{panel()}</StrictMode>);
 await waitFor(()=>expect(requested(method)).toBe(1));
 setGlobal(3);
 await waitFor(()=>expect(requested(method)).toBe(3));
 expectOrb(label,3);
 changeOrb(label,'2.5');
 await waitFor(()=>expect(requested(method)).toBe(2.5));
 setGlobal(5);
 expect(requested(method)).toBe(2.5);
 expectOrb(label,2.5);
 changeOrb(label,'5');
 await waitFor(()=>expect(requested(method)).toBe(5));
 setGlobal(2);
 await waitFor(()=>expect(requested(method)).toBe(2));
});

it.each(pages)('$name 切出后连续变化逐次更新旧全局值，回访使用最终值',async({label,title,method})=>{
 render(<TestDirectionBoard chart={chart}/>);
 fireEvent.click(screen.getByTitle(title));
 await waitFor(()=>expect(requested(method)).toBe(1));
 changeOrb(label,'3');
 await waitFor(()=>expect(requested(method)).toBe(3));
 fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));
 rpc.mockClear();
 act(()=>{setClassicalChartGlobal('transitOrb',3);setClassicalChartGlobal('transitOrb',5);});
 fireEvent.click(screen.getByTitle(title));
 expectOrb(label,5);
 await waitFor(()=>expect(requested(method)).toBe(5));
});


it('未访问页首次采用当前全局值，双星平均不会被覆盖',async()=>{
 render(<TestDirectionBoard chart={chart}/>);
 setGlobal(5);
 fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
 await waitFor(()=>expect(requested('transits')).toBe(5));
 chooseSelectValue('流年相位容许度','-1');
 await waitFor(()=>expect(requested('transits')).toBe(-1));
 setGlobal(3);
 expect(screen.getByRole('combobox',{name:'流年相位容许度'})).toHaveAttribute('data-value','-1');
 expect(requested('transits')).toBe(-1);
});

it('流年全局更新保留地图待提交草稿，采用之前手输的地点',async()=>{
 render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await waitFor(()=>expect(requested('transits')).toBe(1));
 fireEvent.change(screen.getByLabelText('流年纬度度数'),{target:{value:'35'}});
 fireEvent.change(screen.getByLabelText('流年经度度数'),{target:{value:'139'}});
 fireEvent.click(screen.getByLabelText('流年地点选择'));
 fireEvent.click(screen.getByRole('button',{name:'选中测试城市'}));
 rpc.mockClear();setGlobal(3);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'transits',params:expect.objectContaining({asporb:3,dirLat:'35n00',dirLon:'139e00'})})));
 expect(screen.getByLabelText('流年纬度度数')).toHaveValue(40);
 expect(screen.getByLabelText('流年经度度数')).toHaveValue(74);
 chooseSelectValue('流年步长','1d');
 setGlobal(5);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'transits',params:expect.objectContaining({asporb:5,dirLat:'40n00',dirLon:'74w00'})})));
});

it.each(['solar','lunar'] as const)('%s 返照全局更新保留地图待提交草稿，采用之前手输的地点',async type=>{
 render(<AstroSolarLunarReturnOriginalPanel type={type} chart={chart} chartParams={chart.params}/>);
 await waitFor(()=>expect(requested('solar_lunar_return')).toBe(1));
 fireEvent.click(screen.getByRole('checkbox',{name:'返照地点不同于本命地'}));
 fireEvent.change(screen.getByLabelText('返照地点纬度'),{target:{value:'35n00'}});
 fireEvent.change(screen.getByLabelText('返照地点经度'),{target:{value:'139e00'}});
 fireEvent.click(screen.getByLabelText('返照地点选择'));
 fireEvent.click(screen.getByRole('button',{name:'选中测试城市'}));
 rpc.mockClear();setGlobal(3);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'solar_lunar_return',params:expect.objectContaining({asporb:3,returnLat:'35n00',returnLon:'139e00'})})));
 expect(screen.getByLabelText('返照地点纬度')).toHaveValue('40n00');
 expect(screen.getByLabelText('返照地点经度')).toHaveValue('74w00');
 if(type==='solar')chooseSelectValue('返照显示','singlechart');
 else chooseSelectValue('返照步长','1y');
 setGlobal(5);
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'solar_lunar_return',params:expect.objectContaining({asporb:5,returnLat:'40n00',returnLon:'74w00'})})));
});

it('全局更新产生的旧请求晚到不能覆盖最新盘与 AI 快照，最新失败清除快照',async()=>{
 render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.content).toContain('相位容许度：1'));
 let old!:(value:any)=>void,latest!:(value:any)=>void;
 rpc.mockImplementationOnce(()=>new Promise(resolve=>{old=resolve;})).mockImplementationOnce(()=>new Promise(resolve=>{latest=resolve;}));
 setGlobal(3);await waitFor(()=>expect(requested('transits')).toBe(3));
 setGlobal(5);await waitFor(()=>expect(requested('transits')).toBe(5));
 expect(resolveTechniqueSnapshotForChart('givenyear',chart)).toBeNull();
 await act(async()=>latest({...result,date:'2026-05-01 12:00:00'}));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.content).toContain('相位容许度：5'));
 await act(async()=>old({...result,date:'2026-03-01 12:00:00'}));
 expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.content).toContain('相位容许度：5');
 rpc.mockRejectedValueOnce(new Error('测试失败'));
 setGlobal(2);
 await screen.findByRole('alert');
 expect(resolveTechniqueSnapshotForChart('givenyear',chart)).toBeNull();
 setGlobal(3);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('givenyear',chart)?.content).toContain('相位容许度：3'));
});


it.each(pages)('$name 全局容许度无效时以 1 度初始化',async({method,panel})=>{
 setGlobal(-1);
 render(panel());
 await waitFor(()=>expect(requested(method)).toBe(1));
});

it('同一批全局变化按顺序处理，其他设置不触发容许度重算',async()=>{
 render(<AstroProfectionOriginalPanel chart={chart} chartParams={chart.params}/>);
 await waitFor(()=>expect(requested('profection')).toBe(1));
 rpc.mockClear();
 act(()=>{setClassicalChartGlobal('transitOrb',3);setClassicalChartGlobal('transitOrb',5);});
 await waitFor(()=>expect(requested('profection')).toBe(5));
 expect(screen.getByRole('combobox',{name:'小限相位容许度'})).toHaveAttribute('data-value','5');
 rpc.mockClear();
 act(()=>setClassicalChartGlobal('sectBuffer',2));
 expect(rpc).not.toHaveBeenCalled();
});


it.each(pages)('$name 保留有效的非列表全局容许度',async({method,label,panel})=>{
 setGlobal(2.25);
 render(panel());
 await waitFor(()=>expect(requested(method)).toBe(2.25));
 if(selectOrb(label)){
  expect(screen.getByRole('combobox',{name:label})).toHaveAttribute('data-value','2.25');
  expect(screen.getByRole('combobox',{name:label})).toHaveTextContent('2.25度');
 }else{
  expect(screen.getByLabelText(label)).toHaveValue(label==='波斯向运容许度'?2.25:'2.25');
 }
});
