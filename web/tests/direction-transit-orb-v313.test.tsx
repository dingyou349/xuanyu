import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';
import {TestDirectionBoard as AstroDirectBoard} from './support/directionRadixFixture';
import {chooseSelectOption,chooseSelectValue} from './helpers/select';
import {classicalGlobalValue,setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[{id:'Sun',lon:10},{id:'Moon',lon:70}];
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects,houses},lots:[]}};

beforeEach(()=>{
 localStorage.clear();
 setClassicalChartGlobal('transitOrb',1);
 rpc.mockReset().mockResolvedValue({ageYears:36,chart:{objects,aspects:[]},natalChart:{chart:{objects,houses}},rateKey:'persian',direction:'direct'});
});
afterEach(()=>setClassicalChartGlobal('transitOrb',1));

it('共享设置的四档容许度可操作、保存，并被新开的波斯向运用作请求初值',async()=>{
 const settings=render(<ChartDisplayOptions/>);
 const group=screen.getByRole('radiogroup',{name:'行运相位容许度（推运族初值）'});
 for(const value of [1,2,3,5]){
  fireEvent.click(within(group).getByRole('radio',{name:`${value}°`}));
  expect(classicalGlobalValue('transitOrb')).toBe(value);
  const panel=render(<AstroPersianOriginalPanel chart={chart}/>);
  expect((screen.getByLabelText('波斯向运容许度') as HTMLInputElement).value).toBe(String(value));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'persianchart',params:expect.objectContaining({asporb:value})})));
  panel.unmount();
 }
 settings.unmount();
 render(<ChartDisplayOptions/>);
 expect(within(screen.getByRole('radiogroup',{name:'行运相位容许度（推运族初值）'})).getByRole('radio',{name:'5°'})).toBeChecked();
});

it('更改全局初值不覆盖已打开页面中手动设定的容许度',async()=>{
 render(<><ChartDisplayOptions/><AstroPersianOriginalPanel chart={chart}/></>);
 const input=screen.getByLabelText('波斯向运容许度') as HTMLInputElement;
 fireEvent.change(input,{target:{value:'2.5'}});
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:2.5})})));
 fireEvent.click(within(screen.getByRole('radiogroup',{name:'行运相位容许度（推运族初值）'})).getByRole('radio',{name:'5°'}));
 expect(input.value).toBe('2.5');
 expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({asporb:2.5})}));
});

it('小限法提供 5 度并以全局 5 度发出初次请求',async()=>{
 setClassicalChartGlobal('transitOrb',5);
 render(<AstroProfectionOriginalPanel chart={chart}/>);
 expect(screen.getByRole('combobox',{name:'小限相位容许度'})).toHaveAttribute('data-value','5');
 chooseSelectValue('小限相位容许度','4');
 chooseSelectValue('小限相位容许度','5');
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({method:'profection',params:expect.objectContaining({asporb:5})})));
});

it('已访问的技法切换往返保留表单及容许度，即使其间全局初值发生变化',async()=>{
 rpc.mockReturnValue(new Promise(()=>{}));
 setClassicalChartGlobal('transitOrb',3);
 render(<AstroDirectBoard chart={chart}/>);
 const open=(title:string)=>fireEvent.click(screen.getByTitle(title));
 const arcSelects=['弧源天体','行星弧步长','相位容许度','波斯向运步长','小限步长','太阳弧步长','小限相位容许度','太阳弧相位容许度'];
 const change=(label:string,value:string)=>arcSelects.includes(label)?chooseSelectValue(label,value):fireEvent.change(screen.getByLabelText(label),{target:{value}});
 const value=(label:string)=>arcSelects.includes(label)?screen.getByRole('combobox',{name:label}).getAttribute('data-value'):(screen.getByLabelText(label) as HTMLInputElement|HTMLSelectElement).value;
 const setMonth=(name:string,month:number)=>{
  fireEvent.click(screen.getByRole('button',{name:`${name}时间选择`}));
  chooseSelectOption('月份',`${month}月`);
  fireEvent.keyDown(screen.getByRole('dialog',{name:`${name}时间编辑器`}),{key:'Escape'});
 };
 const expectMonth=(name:string,month:number)=>expect(screen.getByRole('button',{name:`${name}时间选择`})).toHaveTextContent(new RegExp(`-${String(month).padStart(2,'0')}-`));
 const requested=(method:string)=>rpc.mock.calls.filter(call=>call[1].method===method).at(-1)?.[1].params.asporb;
 open('中世纪波斯阿拉伯向运法');
 await screen.findByRole('button',{name:'波斯向运时间选择'});
 setMonth('波斯向运',2);change('波斯向运步长','1d');change('波斯向运容许度','2.5');
 open('各大行星象征度数弧推进');
 await screen.findByRole('button',{name:'行星弧时间选择'});
 change('弧源天体','Mars');setMonth('行星弧',3);change('行星弧步长','1h');change('相位容许度','2');
 open('希腊化一年一宫十二命限');
 await screen.findByRole('button',{name:'小限时间选择'});
 setMonth('小限',4);change('小限步长','1d');change('小限相位容许度','2.5');
 open('太阳每日赤经弧统领群星');
 await screen.findByRole('button',{name:'太阳弧时间选择'});
 setMonth('太阳弧',5);change('太阳弧步长','1mo');change('太阳弧相位容许度','4');
 act(()=>setClassicalChartGlobal('transitOrb',5));
 open('中世纪波斯阿拉伯向运法');
 expectMonth('波斯向运',2);expect([value('波斯向运步长'),value('波斯向运容许度')]).toEqual(['1d','2.5']);
 expect(requested('persianchart')).toBe(2.5);
 open('各大行星象征度数弧推进');
 expectMonth('行星弧',3);expect([value('弧源天体'),value('行星弧步长'),value('相位容许度')]).toEqual(['Mars','1h','2']);
 expect(requested('planetary_arc')).toBe(2);
 open('希腊化一年一宫十二命限');
 expectMonth('小限',4);expect([value('小限步长'),value('小限相位容许度')]).toEqual(['1d','2.5']);
 expect(requested('profection')).toBe(2.5);
 open('太阳每日赤经弧统领群星');
 expectMonth('太阳弧',5);expect([value('太阳弧步长'),value('太阳弧相位容许度')]).toEqual(['1mo','4']);
 expect(requested('solar_arc')).toBe(4);
});

it('切换本命后小限保留编辑值并以新时区和分钟精度重新计算',async()=>{
 rpc.mockReturnValue(new Promise(()=>{}));
 const view=render(<AstroDirectBoard chart={chart}/>);
 fireEvent.click(screen.getByTitle('希腊化一年一宫十二命限'));
 await screen.findByRole('button',{name:'小限时间选择'});
 const first=rpc.mock.calls.filter(call=>call[1].method==='profection').at(-1)?.[1].params;
 chooseSelectValue('小限相位容许度','4');
 fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));
 const other={...chart,params:{...chart.params,date:'1985/09/13',time:'14:30:00',zone:'-05:00',lat:'40n42',lon:'74w00'}};
 view.rerender(<AstroDirectBoard chart={other}/>);
 fireEvent.click(screen.getByTitle('希腊化一年一宫十二命限'));
 const next=rpc.mock.calls.filter(call=>call[1].method==='profection').at(-1)?.[1].params;
 expect(next.asporb).toBe(4);
 expect(next.dirZone).toBe('-05:00');
 expect(next.datetime).toBe(first.datetime);
 expect(next.datetime).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
});

it.each([
 ['行星弧','各大行星象征度数弧推进','planetary_arc','-05:00'],
 ['小限','希腊化一年一宫十二命限','profection','+08:00'],
 ['太阳弧','太阳每日赤经弧统领群星','solar_arc','+08:00'],
])('%s 返回页面时按原版处理目标时区', async(name,title,method,expectedZone)=>{
 rpc.mockReturnValue(new Promise(()=>{}));
 render(<AstroDirectBoard chart={chart}/>);
 const open=()=>fireEvent.click(screen.getByTitle(title));
 const openEditor=()=>fireEvent.click(screen.getByRole('button',{name:`${name}时间选择`}));
 const closeEditor=()=>fireEvent.keyDown(screen.getByRole('dialog',{name:`${name}时间编辑器`}),{key:'Escape'});
 const request=()=>rpc.mock.calls.filter(call=>call[1].method===method).at(-1)?.[1].params;
 open();await screen.findByRole('button',{name:`${name}时间选择`});openEditor();chooseSelectOption('时区','-05:00');closeEditor();
 expect(request().dirZone).toBe('-05:00');
 fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));open();
 openEditor();expect(screen.getByRole('combobox',{name:'时区'})).toHaveTextContent(expectedZone);closeEditor();
 expect(request().dirZone).toBe(expectedZone);
});
