import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
const api=vi.hoisted(()=>({pc:vi.fn(),chart:vi.fn()}));
vi.mock('../src/shell/useDesktopLayout',()=>({useDesktopLayout:()=>true}));
vi.mock('../src/platform/tauriBridge',async original=>({
  ...(await original<typeof import('../src/platform/tauriBridge')>()),pcOperation:api.pc,calculateChartNative:api.chart,
}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:({settings}:any)=><div aria-label="测试轮盘"
  data-lines={String(settings.showAspectLines)} data-aspects={JSON.stringify(settings.referenceAspects.enabled)}/> }));
vi.mock('../src/renderers/AstroInfoDeck',()=>({AstroInfoDeck:()=> <div>信息</div>}));
import {SynastryBoard} from '../src/renderers/SynastryBoard';
import {__resetClassicalGlobalsCacheForTest} from '../src/renderers/astroClassical/classicalChartGlobals.js';
const body={chart:{objects:[{id:'Sun',lon:0},{id:'Moon',lon:60}],houses:Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}))},params:{hsys:1}};
const chart={kind:'synastry',params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:26,longitude:119,hsys:1,zodiacal:0,
  options:{secondDate:'1987-03-15',secondTime:'12:00:00',secondZone:'+08:00',secondLatitude:26,secondLongitude:119}},result:{inner:body,outer:body}} as any;
beforeEach(()=>{localStorage.clear();sessionStorage.clear();__resetClassicalGlobalsCacheForTest();vi.clearAllMocks();
  api.pc.mockImplementation(async ({params}:any)=>({response:{ResultCode:0,Result:params.relative===2?{inner:body,outer:body}:body}}));
  api.chart.mockResolvedValue({params:chart.params,result:body});
});
afterEach(()=>{cleanup();localStorage.clear();sessionStorage.clear();__resetClassicalGlobalsCacheForTest();});

describe('参考轮盘的设置入口',()=>{
  it.each(['composite','davison','midpoint','marks'] as const)('%s 提供星盘和相位抽屉',async variant=>{
    render(<SynastryBoard chart={chart} variant={variant}/>);
    await screen.findByLabelText('测试轮盘');
    fireEvent.click(screen.getByRole('button',{name:'相位设置'}));
    const aspects=await screen.findByRole('dialog',{name:'相位设置'});
    const selection=within(aspects).getByRole('checkbox',{name:/45º/});
    expect(selection).not.toBeChecked();
    fireEvent.click(selection);
    expect(JSON.parse(screen.getByLabelText('测试轮盘').getAttribute('data-aspects')||'[]')).toContain('Asp45');
    fireEvent.click(within(aspects).getByRole('button',{name:'关闭抽屉'}));
    fireEvent.click(screen.getByRole('button',{name:'星盘设置'}));
    const settings=await screen.findByRole('dialog',{name:'星盘设置'});
    const lines=within(settings).getByRole('checkbox',{name:'相位线'});
    fireEvent.click(lines);
    expect(screen.getByLabelText('测试轮盘')).toHaveAttribute('data-lines','false');
    expect(within(screen.getByRole('complementary',{name:'合盘设置',hidden:true})).getByRole('checkbox',{name:'相位线',hidden:true})).not.toBeChecked();
  });

  it('抽屉中的古典口径重排当前盘并在等待结果时保持打开',async()=>{
    let finish!:(value:any)=>void;
    api.pc.mockResolvedValueOnce({response:{ResultCode:0,Result:body}})
      .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    render(<SynastryBoard chart={chart} variant="composite"/>);
    await screen.findByLabelText('测试轮盘');
    fireEvent.click(screen.getByRole('button',{name:'星盘设置'}));
    const dialog=await screen.findByRole('dialog',{name:'星盘设置'});
    const group=within(dialog).getByRole('radiogroup',{name:'月交点（真 / 平 · 全盘随动）'});
    fireEvent.click(within(group).getByRole('radio',{name:'真交点'}));
    await waitFor(()=>expect(api.pc.mock.lastCall?.[0].params.westNodeType).toBe('true'));
    expect(screen.getByRole('dialog',{name:'星盘设置'})).toBeVisible();
    finish({response:{ResultCode:0,Result:body}});
    await screen.findByLabelText('测试轮盘');
    expect(screen.getByRole('dialog',{name:'星盘设置'})).toBeVisible();
  });
});
