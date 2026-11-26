import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
vi.mock('../src/shell/useDesktopLayout',()=>({useDesktopLayout:()=>true}));
const api=vi.hoisted(()=>({pc:vi.fn(),chart:vi.fn()}));
vi.mock('../src/platform/tauriBridge',async original=>({
  ...(await original<typeof import('../src/platform/tauriBridge')>()),pcOperation:api.pc,calculateChartNative:api.chart,
}));
vi.mock('../src/renderers/AstroInfoDeck',()=>({AstroInfoDeck:()=> <div>信息</div>}));
import { SynastryBoard } from '../src/renderers/SynastryBoard';
const result={chart:{objects:[{id:'Sun',lon:0},{id:'Moon',lon:60}],houses:Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30})),isDiurnal:true},params:{hsys:1},aspects:{normalAsp:{}}};
const chart={kind:'synastry',params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:26,longitude:119,hsys:1,zodiacal:0,
  options:{secondDate:'1987-03-15',secondTime:'12:00:00',secondZone:'+08:00',secondLatitude:26,secondLongitude:119}},result:{inner:result,outer:result}} as any;
beforeEach(()=>{localStorage.clear();sessionStorage.clear();vi.clearAllMocks();api.pc.mockResolvedValue({response:{ResultCode:0,Result:result}});api.chart.mockResolvedValue({params:chart.params,result});});
afterEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();});
describe('轮盘相位线控制与共享设置',()=>{
  it.each(['composite','midpoint','marks'] as const)('%s 轮盘按钮与侧栏双向同步',async variant=>{
    render(<SynastryBoard chart={chart} variant={variant}/>);
    const open=await screen.findByRole('button',{name:'星盘设置'});
    const sidebar=screen.getByRole('checkbox',{name:'相位线'});
    expect(sidebar).toBeChecked();
    fireEvent.click(open);
    const drawer=await screen.findByRole('dialog',{name:'星盘设置'});
    const toggle=within(drawer).getByRole('checkbox',{name:'相位线'});
    fireEvent.click(toggle);
    await waitFor(()=>expect(sidebar).not.toBeChecked());
    fireEvent.click(within(drawer).getByRole('button',{name:'关闭抽屉'}));
    fireEvent.click(sidebar);
    fireEvent.click(open);
    await waitFor(()=>expect(within(screen.getByRole('dialog',{name:'星盘设置'})).getByRole('checkbox',{name:'相位线'})).toBeChecked());
  });
});
