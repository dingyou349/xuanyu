import React from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {IndiaZeriPanel} from '../src/renderers/zeri/IndiaZeriPanel';
import {VedicStudio} from '../src/renderers/vedic/VedicStudio';
import {publicApi} from '../src/api';
import {invokeUniversalBackendRpc} from '../src/platform/tauriBridge';
import {sanitizeCalculateBody} from '../src/platform/calculateContractParams';
import {collectMountedAiSnapshots} from '../src/ai/snapshotRegistry';
import moduleResults from './fixtures/module-results.json';
import {chooseSelectOption} from './helpers/select';

vi.mock('../src/api',async importOriginal=>({...await importOriginal<typeof import('../src/api')>(),publicApi:vi.fn()}));
vi.mock('../src/platform/tauriBridge',async importOriginal=>({...await importOriginal<typeof import('../src/platform/tauriBridge')>(),invokeUniversalBackendRpc:vi.fn()}));
const fixture=(moduleResults as any).india;
// The shared compact fixture omits the ascendant and Moon; add explicit synthetic
// positions so the chart and its scan input have an actual basis.
const india={...fixture,chart:{...fixture.chart,objects:[
 ...fixture.chart.objects,{id:'Asc',lon:335,sign:'Pisces'},{id:'Moon',lon:305,sign:'Aquarius'},
 {id:'Sun',lon:250,sign:'Sagittarius'},{id:'Pluto',lon:200,sign:'Libra'},
] },lots:[{id:'Pars Venus',lon:42}]};
const source={params:{latitude:39.9,longitude:116.4}};
const props={dateStr:'2026-10-17',timeStr:'09:20:00',zone:'+08:00',chart:source};
beforeEach(()=>{localStorage.clear();vi.mocked(publicApi).mockReset();vi.mocked(invokeUniversalBackendRpc).mockReset();});
afterEach(()=>{cleanup();vi.restoreAllMocks();});

it('印度择日以实算星位切换三种盘式，与主印度页面共享选择且无需重复排盘',async()=>{
 localStorage.setItem('globalSetup',JSON.stringify({showPlanetHouseInfo:1}));
 vi.mocked(publicApi).mockResolvedValue({result:india} as any);
 const view=render(<IndiaZeriPanel {...props}/>);
 expect(view.container.querySelector('.horosa-india-square-board')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(view.container.querySelector('.horosa-india-square-board')).toBeTruthy());
 const style=screen.getByLabelText('印度择日盘式');
 expect(style).toHaveTextContent('南印');
 const southText=view.container.querySelector('.horosa-india-square-board')!.textContent;
 expect(southText).toContain('日');
 expect(southText).not.toContain('Pars Venus');
 expect(southText).not.toContain('Pl');
 chooseSelectOption('印度择日盘式','北印');
 expect(view.container.querySelector('.horosa-india-north-board')).toBeTruthy();
 chooseSelectOption('印度择日盘式','东印');
 expect(view.container.querySelector('.horosa-india-east-board')).toBeTruthy();
 expect(publicApi).toHaveBeenCalledTimes(1);
 expect(JSON.parse(localStorage.getItem('globalSetup')!)).toMatchObject({showPlanetHouseInfo:1,indiaChartStyle:'east'});
 view.unmount();
 const studio=render(<VedicStudio chart={{kind:'india',params:{date:'2003-11-28',time:'16:30:25'}}} result={india}/>);
 expect(studio.container.querySelector('.horosa-india-east-board')).toBeTruthy();
 expect(within(studio.container.querySelector('.horosa-vedic-studio') as HTMLElement).getByRole('radio',{name:'东印'})).toHaveAttribute('aria-checked','true');
 fireEvent.click(within(studio.container.querySelector('.horosa-vedic-studio') as HTMLElement).getByRole('radio',{name:'北印'}));
 expect(studio.container.querySelector('.horosa-india-north-board')).toBeTruthy();
 studio.unmount();
 const reopened=render(<IndiaZeriPanel {...props}/>);
 expect(screen.getByLabelText('印度择日盘式')).toHaveTextContent('北印');
 reopened.unmount();
});

it('服务端没有真实星盘时不绘制占位星盘',async()=>{
 vi.mocked(publicApi).mockResolvedValue({result:{jyotish:{panchanga:india.jyotish.panchanga}}} as any);
 const view=render(<IndiaZeriPanel {...props}/>);
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(screen.getByText(india.jyotish.panchanga.tithi.name,{exact:false})).toBeTruthy());
 expect(screen.getByText(/星盘.*未取数/)).toBeTruthy();
 expect(view.container.querySelector('.horosa-india-square-board')).toBeNull();
});


it('修改时刻后星盘提示上一次实算，排盘失败后清除旧星盘',async()=>{
 vi.mocked(publicApi).mockResolvedValueOnce({result:india} as any).mockRejectedValueOnce(new Error('排盘失败'));
 const view=render(<IndiaZeriPanel {...props}/>);
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(screen.getByLabelText('印度择日星盘')).toBeTruthy());
 view.rerender(<IndiaZeriPanel {...props} dateStr="2026-10-18"/>);
 expect(screen.getByRole('status')).toHaveTextContent('星盘显示上一次实算结果');
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('排盘失败'));
 expect(screen.queryByLabelText('印度择日星盘')).toBeNull();
});

it('响应缺上升点时不以默认白羊座绘制盘面',async()=>{
 vi.mocked(publicApi).mockResolvedValue({result:fixture} as any);
 const view=render(<IndiaZeriPanel {...props}/>);
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(screen.getByText(fixture.jyotish.panchanga.tithi.name,{exact:false})).toBeTruthy());
 expect(view.container.querySelector('.horosa-india-square-board')).toBeNull();
 expect(screen.getByText(/上升点/)).toBeTruthy();
});

it('择日盘不会自动冒充本命，期间改时刻也不会把旧月宿下发扫描',async()=>{
 let resolveChart!:(value:any)=>void;
 vi.mocked(publicApi).mockImplementationOnce(()=>new Promise(resolve=>{resolveChart=resolve;}));
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ResultCode:0,Result:{intervals:[]}} as any);
 const view=render(<IndiaZeriPanel {...props}/>);
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 view.rerender(<IndiaZeriPanel {...props} dateStr="2026-10-18"/>);
 await act(async()=>resolveChart({result:india}));
 expect(screen.getByRole('status')).toHaveTextContent('星盘显示上一次实算结果');
 expect(screen.getByText(/择日盘不会自动作为本命/)).toBeTruthy();
 expect(collectMountedAiSnapshots()[0].text).toContain('实算时间：2026-10-17');
 fireEvent.click(screen.getByRole('button',{name:'扫描命中时段（原生 Muhurta）'}));
 await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalled());
 expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[0][1]).not.toHaveProperty('natal');
});

it('用户单独选择本命月宿和月座，扫描按上游口径传入并独立于择日盘',async()=>{
 vi.mocked(publicApi).mockResolvedValueOnce({result:india} as any).mockResolvedValueOnce({result:{chart:{objects:[]}}} as any);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ResultCode:0,Result:{intervals:[]}} as any);
 render(<IndiaZeriPanel {...props}/>);
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(screen.getByLabelText('印度择日星盘')).toBeTruthy());
 chooseSelectOption('本命月宿',/^23\./);
 chooseSelectOption('本命月座','宝瓶');
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('jyotish.panchanga'));
 fireEvent.click(screen.getByRole('button',{name:'扫描命中时段（原生 Muhurta）'}));
 await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalled());
 expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[0][1]).toHaveProperty('natal',{moonNak:23,moonSign:10});
 chooseSelectOption('本命月宿','本命月宿·未设');
 chooseSelectOption('本命月座','白羊');
 fireEvent.click(screen.getByRole('button',{name:'扫描命中时段（原生 Muhurta）'}));
 await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2));
 expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[1][1]).toHaveProperty('natal',{moonSign:0});
 await waitFor(()=>expect(collectMountedAiSnapshots()[0].text).toContain('月座 白羊'));
});

it('存储配额不足时本次会话仍可切换并共享盘式',()=>{
 localStorage.setItem('globalSetup',JSON.stringify({indiaChartStyle:'south'}));
 vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new DOMException('quota','QuotaExceededError');});
 const view=render(<IndiaZeriPanel {...props}/>);
 chooseSelectOption('印度择日盘式','北印');
 expect(screen.getByLabelText('印度择日盘式')).toHaveTextContent('北印');
 view.unmount();
 const studio=render(<VedicStudio chart={{kind:'india',params:{date:'2003-11-28',time:'16:30:25'}}} result={india}/>);
 expect(studio.container.querySelector('.horosa-india-north-board')).toBeTruthy();
 studio.unmount();
 vi.restoreAllMocks();
 localStorage.setItem('globalSetup',JSON.stringify({indiaChartStyle:'east'}));
 act(()=>window.dispatchEvent(new StorageEvent('storage',{key:'globalSetup',newValue:localStorage.getItem('globalSetup')})));
 const reopened=render(<IndiaZeriPanel {...props}/>);
 expect(screen.getByLabelText('印度择日盘式')).toHaveTextContent('东印');
 reopened.unmount();
});

it('真交点经 HTTP 白名单传给原生排盘',async()=>{
 vi.mocked(publicApi).mockResolvedValue({result:india} as any);
 render(<IndiaZeriPanel {...props}/>);
 chooseSelectOption('印度交点','罗计·真交点');
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(publicApi).toHaveBeenCalled());
 const sent=sanitizeCalculateBody(vi.mocked(publicApi).mock.calls[0][2]) as any;
 expect(sent.params.options.indiaNodeType).toBe('true');
});

it('扫描进行中更改参数后，结果和 AI 快照保留原区间并提示已过期',async()=>{
 vi.mocked(publicApi).mockResolvedValue({result:india} as any);
 let resolveScan!:(value:any)=>void;
 vi.mocked(invokeUniversalBackendRpc).mockImplementationOnce(()=>new Promise(resolve=>{resolveScan=resolve;}));
 render(<IndiaZeriPanel {...props}/>);
 fireEvent.click(screen.getByRole('button',{name:'按时刻排盘（原生 india/chart）'}));
 await waitFor(()=>expect(screen.getByLabelText('印度择日星盘')).toBeTruthy());
 fireEvent.click(screen.getByRole('button',{name:'扫描命中时段（原生 Muhurta）'}));
 fireEvent.change(screen.getByLabelText('印度扫描结束日期'),{target:{value:'2026-11-18'}});
 await act(async()=>resolveScan({ResultCode:0,Result:{intervals:[{start:'2026-10-17 09:21',end:'2026-10-17 10:08',pick:'2026-10-17 09:30'}]}}));
 expect(screen.getByRole('status')).toHaveTextContent('上一次扫描结果');
 const snapshot=collectMountedAiSnapshots()[0].text;
 expect(snapshot).toContain('2026-10-17 → 2026-11-16');
 expect(snapshot).toContain('参数已改动');
});


it('择日主盘只显示参考默认星体，问事与校时保留在各自页签中',()=>{
 const view=render(<VedicStudio zeriMode chart={{kind:'india',params:{date:'2026-10-17',time:'09:20:00',zone:'+08:00',latitude:39.9,longitude:116.4}}} result={india}/>);
 const wheel=view.container.querySelector('.horosa-vedic-chart-stage')!;
 expect(wheel.textContent).toContain('Su');
 expect(wheel.textContent).not.toContain('Pl');
 expect(wheel.textContent).not.toContain('Pars Venus');
 expect(screen.queryByRole('heading',{name:/Prashna · KP/})).toBeNull();
 expect(screen.getByRole('tab',{name:'问事'})).toBeTruthy();
});
