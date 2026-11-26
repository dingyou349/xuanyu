import React from 'react';
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,within,fireEvent,waitFor,act,cleanup} from '@testing-library/react';
import oldOracle from './fixtures/acg-original-source-oracle.json';
import eclipseOracle from '../../rust/horosa-western/test-data/acg-eclipse-v314.json';
import {AcgPanel} from '../src/renderers/acg/AcgPanel';
import {collectMountedAiSnapshots,__resetAiSnapshots} from '../src/ai/snapshotRegistry';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {buildAuxiliaryExportDocument} from '../src/platform/aiExport';
import {TECHNIQUE_MENU} from '../src/design/techniqueMenu';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
vi.mock('../src/platform/acg/AcgD3Map.jsx',()=>({STYLES:{classic:{name:'标准'}},acgColors:()=>({}),
  default:({value,climes,climesObliquity}:any)=><div data-testid="layer-map" data-eclipse={value?.eclipse?.type||''}
    data-climes={climes||'off'} data-obliquity={climesObliquity||'date'} data-ready={!!value} />,
}));
const before=eclipseOracle.cases.find(c=>c.name==='total-2017-west-zone')!;
const after=eclipseOracle.cases.find(c=>c.name==='postnatal-2024')!;
const base=(oldOracle as any).acgBackend.full[0].data;
const input:any={chart:{kind:'astrology',params:{date:'2017-08-22',time:'00:00:00',zone:'-05:00',lat:30,lon:120,ad:1}},
  dateStr:'2017-08-22',timeStr:'00:00:00',zone:'-05:00',lat:30,lon:120};
const mapSubtab=TECHNIQUE_MENU.find(menu=>menu.id==='auxchart')!.subtabs!.find(tab=>tab.variant==='acg')!;
function response(params:any){
  const c=params.eclipse==='postnatal'?after:before;
  return {Result:{...base,meta:{...base.meta,jd:c.birthJd,obliquity:23.44,mode:params.mode},
    eclipse:params.eclipse?{...c.expected,filter:params.eclipseFilter||'any'}:null}};
}
const mapCalls=()=>rpc.mock.calls.filter(([endpoint])=>endpoint==='/location/acg').length;
const openLayers=()=>{
  fireEvent.click(screen.getByRole('button',{name:'图层与设置'}));
  return screen.getByRole('dialog',{name:'图层与设置'});
};
const selectRadio=(panel:HTMLElement,group:string,label:string)=>fireEvent.click(within(within(panel).getByRole('radiogroup',{name:group})).getByRole('radio',{name:label}));
beforeEach(()=>{
  localStorage.removeItem('horosa.acg.settings.v1');__resetAiSnapshots();rpc.mockReset();
  rpc.mockImplementation(async(endpoint:string,params:any)=>{
    if(endpoint==='/location/acg')return response(params);
    throw Error(`Unexpected ${endpoint}`);
  });
});
afterEach(()=>{cleanup();localStorage.removeItem('horosa.acg.settings.v1');__resetAiSnapshots();});

describe('v3.14 map layers through the rendered workbench',()=>{
  it('calculates eclipse options, redraws climate options locally, saves preferences and exposes a keyboard-readable table',async()=>{
    const view=render(<AcgPanel {...input} referenceLayout />);
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-ready','true'));
    const panel=openLayers();
    selectRadio(panel,'日食路径','生前');
    await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('/location/acg',expect.objectContaining({eclipse:'prenatal',eclipseFilter:'any'})));
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-eclipse','total'));
    selectRadio(panel,'食型','只找中心食');
    await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('/location/acg',expect.objectContaining({eclipse:'prenatal',eclipseFilter:'central'})));
    const count=mapCalls();
    selectRadio(panel,'气候带','七带');selectRadio(panel,'黄赤交角','经典');
    expect(mapCalls()).toBe(count);
    expect(screen.getByTestId('layer-map')).toHaveAttribute('data-climes','klimata');
    expect(screen.getByTestId('layer-map')).toHaveAttribute('data-obliquity','ptolemy');
    const snapshot=collectMountedAiSnapshots().find(s=>s.id==='acg.map')?.text||'';
    expect(snapshot).toContain('◆ 日食路径:');expect(snapshot).toContain('七气候带');expect(snapshot).toContain('23.8556°');
    const exported=buildAuxiliaryExportDocument({subtab:mapSubtab,chart:input.chart});
    expect(exported?.hasSnapshot).toBe(true);expect(exported?.text).toContain(snapshot);
    expect(collectMountedAiSnapshots(sourceSignature(input.chart)).find(s=>s.id==='acg.map')).toBeTruthy();
    const details=within(panel).getByText('查看日食与气候带数据').closest('details')!;
    details.open=true;fireEvent(details,new Event('toggle',{bubbles:true}));
    expect(await within(panel).findByRole('table',{name:'气候带纬度'})).toHaveTextContent('中本都');
    const saved=JSON.parse(localStorage.getItem('horosa.acg.settings.v1')||'{}');
    expect(JSON.stringify(saved)).not.toMatch(/2017|relDate|ccgDate/);
    view.unmount();rpc.mockClear();render(<AcgPanel {...input} referenceLayout />);
    await waitFor(()=>expect(rpc).toHaveBeenCalledWith('/location/acg',expect.objectContaining({eclipse:'prenatal',eclipseFilter:'central'})));
    expect(screen.getByTestId('layer-map')).toHaveAttribute('data-climes','klimata');
  });

  it('discards a late eclipse response while hidden and resumes the pending current request once visible',async()=>{
    let resolve!:(v:any)=>void;
    const pending=new Promise<any>(ok=>{resolve=ok;});
    rpc.mockImplementation((endpoint:string,params:any)=>params.eclipse==='prenatal'?pending:Promise.resolve(response(params)));
    const view=render(<AcgPanel {...input} referenceLayout active />);
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-ready','true'));
    const panel=openLayers();selectRadio(panel,'日食路径','生前');
    await waitFor(()=>expect(mapCalls()).toBe(2));
    view.rerender(<AcgPanel {...input} referenceLayout active={false} />);
    await act(async()=>{resolve(response({eclipse:'prenatal',mode:'mundo'}));await pending;});
    expect(screen.getByTestId('layer-map')).toHaveAttribute('data-eclipse','');
    expect(collectMountedAiSnapshots().find(s=>s.id==='acg.map')).toBeUndefined();
    rpc.mockImplementation(async(_endpoint:string,params:any)=>response(params));
    view.rerender(<AcgPanel {...input} referenceLayout active />);
    await waitFor(()=>expect(mapCalls()).toBe(3));
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-eclipse','total'));
  });

  it('stops CCG playback when hidden without losing its selected date',async()=>{
    const view=render(<AcgPanel {...input} referenceLayout active />);
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-ready','true'));
    const panel=openLayers();fireEvent.change(within(panel).getByPlaceholderText('选择日期'),{target:{value:'2025-01-31'}});
    await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('/location/acg',expect.objectContaining({ccgDate:'2025/01/31'})));
    fireEvent.click(within(panel).getByRole('button',{name:/播放/}));
    view.rerender(<AcgPanel {...input} referenceLayout active={false} />);
    const count=mapCalls();await act(async()=>{await new Promise(ok=>setTimeout(ok,1100));});
    expect(mapCalls()).toBe(count);
    view.rerender(<AcgPanel {...input} referenceLayout active />);
    const reopened=openLayers();expect(within(reopened).getByPlaceholderText('选择日期')).toHaveValue('2025-01-31');
  });

  it('shows unavailable eclipse data honestly and retries without drawing malformed coordinates',async()=>{
    rpc.mockImplementation(async(_endpoint:string,params:any)=>{
      const result=response(params);
      if(params.eclipse)result.Result.eclipse={...before.expected,greatest:{lat:null,lon:200}} as any;
      return result;
    });
    render(<AcgPanel {...input} referenceLayout />);
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-ready','true'));
    const panel=openLayers();selectRadio(panel,'日食路径','生前');
    expect(await within(panel).findByText(/本次未取得日食路径/)).toBeInTheDocument();
    expect(screen.getByTestId('layer-map')).toHaveAttribute('data-eclipse','');
    rpc.mockImplementation(async(_endpoint:string,params:any)=>response(params));
    fireEvent.click(within(panel).getByRole('button',{name:'重试日食路径'}));
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-eclipse','total'));
  });

  it('exports only a visible completed map for the exact source host, including when a separate natal chart is used for rendering',async()=>{
    const host={...input.chart,kind:'germany'};
    const options={subtab:mapSubtab,chart:host};
    const view=render(<AcgPanel {...input} sourceChart={host} referenceLayout />);
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-ready','true'));
    expect(buildAuxiliaryExportDocument(options)?.hasSnapshot).toBe(true);
    expect(buildAuxiliaryExportDocument({...options,chart:{...host,params:{...host.params,date:'1990-01-01'}}})?.hasSnapshot).toBe(false);
    view.rerender(<AcgPanel {...input} sourceChart={host} referenceLayout active={false} />);
    const missing=buildAuxiliaryExportDocument(options);
    expect(missing?.title).toContain('占星地图');expect(missing?.hasSnapshot).toBe(false);
    expect(missing?.text).not.toContain('【占星地图】');
  });

  it('keeps network failure and its retry accessible inside the open layer drawer',async()=>{
    render(<AcgPanel {...input} referenceLayout />);
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-ready','true'));
    const panel=openLayers();rpc.mockRejectedValueOnce(Error('[TauriBridge] /location/acg: Failed to fetch'));
    selectRadio(panel,'日食路径','生前');
    expect(await within(panel).findByText(/日食路径计算失败：无法连接计算服务/)).toBeInTheDocument();
    expect(buildAuxiliaryExportDocument({subtab:mapSubtab,chart:input.chart})?.hasSnapshot).toBe(false);
    fireEvent.click(within(panel).getByRole('button',{name:'重试日食路径'}));
    await waitFor(()=>expect(screen.getByTestId('layer-map')).toHaveAttribute('data-eclipse','total'));
  });

  it('does not present classical fallback latitude as the birth obliquity when the base request fails',async()=>{
    rpc.mockRejectedValue(Error('离线'));
    render(<AcgPanel {...input} referenceLayout />);
    await screen.findByRole('alert');
    const panel=openLayers();selectRadio(panel,'气候带','七带');
    const details=within(panel).getByText('查看日食与气候带数据').closest('details')!;
    details.open=true;fireEvent(details,new Event('toggle',{bubbles:true}));
    expect(await within(panel).findByText(/未取得出生时刻黄赤交角/)).toBeInTheDocument();
    expect(within(panel).queryByRole('table',{name:'气候带纬度'})).toBeNull();
    selectRadio(panel,'黄赤交角','经典');
    expect(await within(panel).findByRole('table',{name:'气候带纬度'})).toHaveTextContent('中本都');
  });
});
