import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {calculateChartNative} from '../src/platform/tauriBridge';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart,setDirectionSnapshotSource} from '../src/ai/techniqueSnapshots';
import fixtures from './fixtures/ai-minor-fixtures.json';
import {setTimedMoment} from './helpers/timedPredictive';

vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>false,invokeUniversalBackendRpc:vi.fn(async()=>({})),calculateChartNative:vi.fn()}));
const api=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:api}));
const source=(fixtures as any).cases.balbillus.chartObj;
const natal={calculationId:'natal',params:{...source.params,date:'1990/01/01',time:'12:00:00'},result:{chart:source.chart}};
const other={...natal,calculationId:'other',params:{...natal.params,birth:'1985-09-13 14:30:00',date:'1985/09/13',time:'14:30:00',zone:'-05:00',lat:'40n42',lon:'74w00'}};
const response={ageYears:36,rateKey:'persian',direction:'direct',chart:{objects:[{id:'Sun',lon:36}],aspects:[]},natalChart:{chart:source.chart}};
const persianCalls=()=>api.mock.calls.filter(([,payload])=>payload?.method==='persianchart');
const open=()=>fireEvent.click(screen.getByTitle('中世纪波斯阿拉伯向运法'));
const leave=()=>fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));
const change=(label:string,value:string)=>label==='步长'
 ?chooseSelectValue('波斯向运步长',value)
 :label==='容许度'?fireEvent.change(screen.getByLabelText(`波斯向运${label}`),{target:{value}})
 :chooseSelectValue(`波斯向运${label}`,value);
const configure=()=>{
 setTimedMoment('波斯向运','2030','6','7','12','34');
 change('步长','1y');change('年弧口径','naibod');change('方向','converse');change('应期上限','150');
 change('容许度','3.5');fireEvent.click(screen.getByRole('checkbox',{name:'交点反向移动'}));
};
const expectForm=()=>{
 expect(screen.getByRole('button',{name:'波斯向运时间选择'})).toHaveTextContent('2030-06-07 12:34');
 expect(screen.getByRole('combobox',{name:'波斯向运步长'})).toHaveAttribute('data-value','1y');
 for(const [name,value] of [['年弧口径','naibod'],['方向','converse'],['应期上限','150']])
  expect(screen.getByRole('combobox',{name:`波斯向运${name}`})).toHaveAttribute('data-value',value);
 expect(screen.getByLabelText('波斯向运容许度')).toHaveValue(3.5);
 expect(screen.getByRole('checkbox',{name:'交点反向移动'})).toBeChecked();
};
beforeEach(()=>{
 localStorage.clear();__resetTechniqueSnapshots();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-11-01T00:30:00Z'));
 api.mockReset().mockResolvedValue(response);vi.mocked(calculateChartNative).mockReset();
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it('先等待真实本命后按其时区初始化目标',async()=>{
 const view=render(<AstroDirectBoard chart={null}/>);open();
 expect(screen.queryByLabelText('波斯向运完整象征方向')).not.toBeInTheDocument();
 expect(screen.getByText('正在计算本命盘…')).toBeInTheDocument();
 view.rerender(<AstroDirectBoard chart={other}/>);
 await waitFor(()=>expect(persianCalls()).toHaveLength(1));
 expect(persianCalls()[0][1].params).toMatchObject({date:'1985/09/13',zone:'-05:00',dirZone:'-05:00',datetime:'2026-11-01 19:30'});
 expect(screen.getByRole('button',{name:'波斯向运时间选择'})).toHaveTextContent('2026-11-01 19:30');
});

it('切页及隐藏期间换本命后保留表单，用新本命重新计算',async()=>{
 const view=render(<AstroDirectBoard chart={natal}/>);open();
 await waitFor(()=>expect(persianCalls()).toHaveLength(1));configure();
 await waitFor(()=>expect(persianCalls().at(-1)?.[1].params).toMatchObject({datetime:'2030-06-07 12:34',rateKey:'naibod',direction:'converse',asporb:3.5,nodeRetrograde:true}));
 const panel=screen.getByLabelText('波斯向运完整象征方向');
 const extra=panel.querySelector('details.persian-extra') as HTMLDetailsElement;fireEvent.click(extra.querySelector('summary')!);
 const scroll=panel.querySelector('.persian-full-table') as HTMLElement;scroll.scrollTop=70;
 const count=persianCalls().length;leave();open();expectForm();
 expect(screen.getByLabelText('波斯向运完整象征方向')).toBe(panel);
 expect(extra.open).toBe(true);expect(scroll.scrollTop).toBe(70);expect(persianCalls()).toHaveLength(count);
 await waitFor(()=>expect(persianCalls().at(-1)?.[1].params).toMatchObject({date:'1990/01/01',datetime:'2030-06-07 12:34',rateKey:'naibod',direction:'converse'}));
 leave();view.rerender(<AstroDirectBoard chart={other}/>);open();expectForm();
 await waitFor(()=>expect(persianCalls().at(-1)?.[1].params).toMatchObject({date:'1985/09/13',zone:'-05:00',dirZone:'-05:00',datetime:'2030-06-07 12:34',rateKey:'naibod',direction:'converse',asporb:3.5,nodeRetrograde:true}));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',other)).not.toBeNull());
 expect(resolveTechniqueSnapshotForChart('persiandirected',natal)).toBeNull();
});

it('切走后在途结果完成，返回直接显示且不重新请求',async()=>{
 let finish!:(value:any)=>void;
 api.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
 render(<AstroDirectBoard chart={natal}/>);open();await waitFor(()=>expect(persianCalls()).toHaveLength(1));
 leave();await act(async()=>finish(response));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',natal)).not.toBeNull());open();
 expect(persianCalls()).toHaveLength(1);
 expect(await screen.findByRole('img',{name:'波斯向运双盘：内圈本命，外圈向运'})).toBeInTheDocument();
});

it('行星弧与波斯向运互切时，两张已访问的盘及输入都保留',async()=>{
 api.mockImplementation((_command,payload)=>Promise.resolve(payload?.method==='planetary_arc'
  ?{date:'2026-11-01 08:30:00',arcSource:'Moon',chart:{objects:[{id:'Sun',lon:25}],aspects:[]},natalChart:{chart:source.chart},lots:[]}
  :response));
 render(<AstroDirectBoard chart={natal}/>);
 const openArc=()=>fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));
 const arcCalls=()=>api.mock.calls.filter(([,payload])=>payload?.method==='planetary_arc');
 openArc();await screen.findByRole('img',{name:'行星弧双盘：内圈本命，外圈行星弧'});
 chooseSelectValue('相位容许度','2.5');
 const arcCount=arcCalls().length;open();await waitFor(()=>expect(persianCalls()).toHaveLength(1));
 change('步长','1y');const persianCount=persianCalls().length;
 openArc();expect(screen.getByRole('combobox',{name:'相位容许度'})).toHaveAttribute('data-value','2.5');expect(arcCalls()).toHaveLength(arcCount);
 open();expect(screen.getByRole('combobox',{name:'波斯向运步长'})).toHaveAttribute('data-value','1y');expect(persianCalls()).toHaveLength(persianCount);
});

it('面板可见时更换本命，保留输入并以新参数重算',async()=>{
 const view=render(<AstroDirectBoard chart={natal}/>);open();await waitFor(()=>expect(persianCalls()).toHaveLength(1));
 configure();view.rerender(<AstroDirectBoard chart={other}/>);expectForm();
 await waitFor(()=>expect(persianCalls().at(-1)?.[1].params).toMatchObject({date:'1985/09/13',zone:'-05:00',dirZone:'-05:00',datetime:'2030-06-07 12:34',rateKey:'naibod',direction:'converse',asporb:3.5,nodeRetrograde:true}));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',other)).not.toBeNull());
 expect(resolveTechniqueSnapshotForChart('persiandirected',natal)).toBeNull();
});

it('新本命计算中隐藏旧面板与快照，完成后恢复用户输入',async()=>{
 setDirectionSnapshotSource(natal);
 const view=render(<AstroDirectBoard chart={natal}/>);open();
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',natal)).not.toBeNull());configure();
 setDirectionSnapshotSource(null);
 view.rerender(<AstroDirectBoard chart={null}/>);
 expect(screen.getByLabelText('波斯向运完整象征方向')).not.toBeVisible();
 expect(screen.getByText('正在计算本命盘…')).toBeVisible();
 expect(resolveTechniqueSnapshotForChart('persiandirected',natal)).toBeNull();
 setDirectionSnapshotSource(other);
 view.rerender(<AstroDirectBoard chart={other}/>);expectForm();
 await waitFor(()=>expect(persianCalls().at(-1)?.[1].params).toMatchObject({date:'1985/09/13',zone:'-05:00',datetime:'2030-06-07 12:34'}));
});

it('切走并换本命后旧请求迟到，不能覆盖新结果或快照',async()=>{
 const pending:Array<(value:any)=>void>=[];
 let delay=false;
 api.mockImplementation((_command,payload)=>payload?.method==='persianchart'&&delay?new Promise(resolve=>pending.push(resolve)):Promise.resolve(response));
 const view=render(<AstroDirectBoard chart={natal}/>);open();
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',natal)).not.toBeNull());
 delay=true;change('年弧口径','naibod');await waitFor(()=>expect(pending).toHaveLength(1));
 leave();view.rerender(<AstroDirectBoard chart={other}/>);open();await waitFor(()=>expect(pending).toHaveLength(2));
 expect(resolveTechniqueSnapshotForChart('persiandirected',other)).toBeNull();
 await act(async()=>pending[0]({...response,chart:{...response.chart,objects:[{id:'Sun',lon:111}]}}));
 expect(resolveTechniqueSnapshotForChart('persiandirected',other)).toBeNull();
 await act(async()=>pending[1]({...response,chart:{...response.chart,objects:[{id:'Sun',lon:222}]}}));
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',other)).not.toBeNull());
 expect(document.querySelector('[data-chart="向运"][data-body="Sun"]')).toHaveAttribute('data-longitude','222.000000');
 expect(resolveTechniqueSnapshotForChart('persiandirected',natal)).toBeNull();
});


it('手机切离波斯向运时隐藏其底部入口，返回时恢复',async()=>{
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:['(max-width: 767px)','(max-width: 900px)'].includes(query),
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
 render(<AstroDirectBoard chart={natal}/>);
 fireEvent.click(screen.getByRole('tab',{name:'波斯向运'}));
 expect(await screen.findByRole('button',{name:'波斯向运参数'})).toBeVisible();
 fireEvent.click(screen.getByRole('tab',{name:'法达星限'}));
 expect(screen.queryByRole('button',{name:'波斯向运参数'})).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'波斯向运资料'})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('tab',{name:'波斯向运'}));
 expect(screen.getByRole('button',{name:'波斯向运参数'})).toBeVisible();
});
