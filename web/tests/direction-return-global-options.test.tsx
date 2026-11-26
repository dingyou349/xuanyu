import {waitForReturnView} from './helpers/returnV3132';
import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {AstroSettingsSidebar} from '../src/renderers/AstroSettingsSidebar';
import {classicalGlobalValue,setClassicalChartGlobal} from '../src/renderers/astroClassical/classicalChartGlobals.js';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {__resetReturnSettingsSession} from '../src/renderers/astroSettings/returnSettingsSession';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
const chart:any={kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]}}};
const result=(date='2026-01-01 12:00:00')=>({date,pos:{lat:30,lon:120},chart:{objects:[{id:'Sun',lon:280}],aspects:[]},dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},dirChart:{chart:{objects:[{id:'Sun',lon:280}],houses:[]},lots:[]}});
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();setClassicalChartGlobal('solarReturnVariant','precise');setClassicalChartGlobal('returnLatitudeMode','ecliptic');__resetReturnSettingsSession();rpc.mockReset().mockResolvedValue(result());});
afterEach(()=>{__resetTechniqueSnapshots();setClassicalChartGlobal('solarReturnVariant','precise');setClassicalChartGlobal('returnLatitudeMode','ecliptic');});

it('共享设置实时重算太阳返照，加载及失败时旧快照失效，并同步页面选择与持久偏好',async()=>{
 let finish!:(value:any)=>void;
 rpc.mockResolvedValueOnce(result()).mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve})).mockResolvedValue(result('2026-01-02 12:00:00'));
 render(<><ChartDisplayOptions/><AstroSolarLunarReturnOriginalPanel type="solar" chart={chart}/></>);
 await waitFor(()=>expect(resolveTechniqueSnapshot('solarreturn')).not.toBeNull());
 const group=screen.getByRole('radiogroup',{name:'太阳返照法'});
 fireEvent.click(within(group).getByRole('radio',{name:'希腊式（月定上升）'}));
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(classicalGlobalValue('solarReturnVariant')).toBe('hellenistic');
 fireEvent.click(screen.getByText('更多返照设置'));
 expect(screen.getByRole('combobox',{name:'太阳返照流派'})).toHaveAttribute('data-value','hellenistic');
 expect(resolveTechniqueSnapshot('solarreturn')).toBeNull();
 expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('hellenistic');
 await act(async()=>finish(result('2026-01-03 12:00:00')));
 await waitFor(()=>expect(resolveTechniqueSnapshot('solarreturn')?.meta?.variant).toBe('hellenistic'));
 chooseSelectValue('返照落宫投影','withLatitude');
 await waitFor(()=>expect(rpc.mock.calls.at(-1)?.[1].params.returnLatitudeMode).toBe('withLatitude'));
 expect(classicalGlobalValue('returnLatitudeMode')).toBe('withLatitude');
 expect(within(screen.getByRole('radiogroup',{name:'返照落宫投影'})).getByRole('radio',{name:'计入黄纬（Umar al-Tabari 法）'})).toBeChecked();
});

it('命盘显式返照参数优先于启动时的全局偏好；共享设置再次修改后立刻生效',async()=>{
 setClassicalChartGlobal('solarReturnVariant','hellenistic');
 const explicit={...chart,params:{...chart.params,solarReturnVariant:'precise',returnLatitudeMode:'ecliptic'}};
 render(<><ChartDisplayOptions/><AstroSolarLunarReturnOriginalPanel type="solar" chart={explicit}/></>);
 await waitFor(()=>expect(rpc).toHaveBeenCalled());
 expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('precise');
 act(()=>setClassicalChartGlobal('solarReturnVariant','precise'));
 fireEvent.click(within(screen.getByRole('radiogroup',{name:'太阳返照法'})).getByRole('radio',{name:'希腊式（月定上升）'}));
 await waitFor(()=>expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('hellenistic'));
});

it('星运抽屉展示当前命盘设置，切换、关闭重开及技法往返均保持同一有效值',async()=>{
 setClassicalChartGlobal('solarReturnVariant','hellenistic');
 const explicit={...chart,params:{...chart.params,solarReturnVariant:'precise',returnLatitudeMode:'ecliptic'}};
 render(<AstroDirectBoard chart={explicit}/>);
 fireEvent.click(screen.getByTitle('太阳重返本命黄经返照盘'));
 await waitForReturnView('返照盘');
 const open=()=>{fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));fireEvent.click(screen.getByRole('button',{name:'显示与样式'}));};
 const option=(name:string)=>within(screen.getByRole('radiogroup',{name:'太阳返照法'})).getByRole('radio',{name});
 open();expect(option('精确回归（现代）')).toBeChecked();
 fireEvent.click(option('希腊式（月定上升）'));
 await waitFor(()=>expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('hellenistic'));
 fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));
 fireEvent.click(screen.getByTitle('各大行星回归周期时间轴'));
 fireEvent.click(screen.getByTitle('太阳重返本命黄经返照盘'));
 await waitFor(()=>expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('hellenistic'));
 open();expect(option('希腊式（月定上升）')).toBeChecked();
});

it('星运离开并重新进入同一命盘后，刚修改的返照选项仍覆盖该盘原来的保存值',async()=>{
 const explicit={...chart,params:{...chart.params,date:'1991/01/01',solarReturnVariant:'precise',returnLatitudeMode:'ecliptic'}};
 const first=render(<AstroDirectBoard chart={explicit}/>);
 const open=()=>{fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));fireEvent.click(screen.getByRole('button',{name:'显示与样式'}));};
 open();fireEvent.click(within(screen.getByRole('radiogroup',{name:'太阳返照法'})).getByRole('radio',{name:'希腊式（月定上升）'}));
 first.unmount();
 render(<AstroDirectBoard chart={explicit}/>);open();
 expect(within(screen.getByRole('radiogroup',{name:'太阳返照法'})).getByRole('radio',{name:'希腊式（月定上升）'})).toBeChecked();
});

it('本命设置先显示命盘保存的返照选项，修改后进入星运使用同一有效值',async()=>{
 setClassicalChartGlobal('solarReturnVariant','hellenistic');
 const explicit={...chart,params:{...chart.params,date:'1992/01/01',solarReturnVariant:'precise',returnLatitudeMode:'ecliptic'}};
 const natal=render(<AstroSettingsSidebar chartData={explicit}/>);
 fireEvent.click(screen.getByTitle('切换显示与样式'));
 let group=screen.getByRole('radiogroup',{name:'太阳返照法'});
 expect(within(group).getByRole('radio',{name:'精确回归（现代）'})).toBeChecked();
 fireEvent.click(within(group).getByRole('radio',{name:'希腊式（月定上升）'}));
 natal.unmount();
 render(<AstroDirectBoard chart={explicit}/>);
 fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));fireEvent.click(screen.getByRole('button',{name:'显示与样式'}));
 group=screen.getByRole('radiogroup',{name:'太阳返照法'});
 expect(within(group).getByRole('radio',{name:'希腊式（月定上升）'})).toBeChecked();
});

it('同生辰的不同存档各自保留本次返照设置，切回原档仍恢复修改',()=>{
 const a={...chart,id:'chart-a',params:{...chart.params,date:'1993/01/01',solarReturnVariant:'precise'}};
 const b={...a,id:'chart-b'};
 const view=render(<AstroDirectBoard chart={a}/>);
 const open=()=>{fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));fireEvent.click(screen.getByRole('button',{name:'显示与样式'}));};
 const radio=(name:string)=>within(screen.getByRole('radiogroup',{name:'太阳返照法'})).getByRole('radio',{name});
 open();fireEvent.click(radio('希腊式（月定上升）'));view.unmount();
 const second=render(<AstroDirectBoard chart={b}/>);open();expect(radio('精确回归（现代）')).toBeChecked();second.unmount();
 render(<AstroDirectBoard chart={a}/>);open();expect(radio('希腊式（月定上升）')).toBeChecked();
});

it('修改返照口径后重算本命盘，将当前修改写入新盘的顶层和选项',()=>{
 const recalculate=vi.fn();
 const explicit={...chart,id:'chart-recalculate',params:{...chart.params,date:'1994/01/01',solarReturnVariant:'precise',returnLatitudeMode:'ecliptic'}};
 render(<AstroSettingsSidebar chartData={explicit} onRecalculate={recalculate}/>);
 fireEvent.click(screen.getByTitle('切换显示与样式'));
 fireEvent.click(within(screen.getByRole('radiogroup',{name:'太阳返照法'})).getByRole('radio',{name:'希腊式（月定上升）'}));
 fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));
 fireEvent.click(screen.getByRole('button',{name:'重算盘面'}));
 expect(recalculate).toHaveBeenCalledTimes(1);
 expect(recalculate.mock.calls[0][0]).toMatchObject({solarReturnVariant:'hellenistic',options:{solarReturnVariant:'hellenistic'}});
});
