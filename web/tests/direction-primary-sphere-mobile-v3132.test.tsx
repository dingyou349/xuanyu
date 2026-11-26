import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {PrimaryDirSpherePanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>true,invokeUniversalBackendRpc:native.invoke}));
const chart={params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:154}]}}};
const sky={frame:{armc:276.95,phi:39.9,eps:23.44,epsMean:23.44,jd:2451545,pdMethod:'core_alchabitius',pdType:0,pdTimeKey:'Ptolemy'},
 points:{'N_Asc_0':{lon:11,lat:33,ra:355,decl:34,raZ:10,declZ:4,kind:'angle'},
 'S_Neptune_90':{lon:110,lat:0,ra:112,decl:21,raZ:112,declZ:21,kind:'aspect'}},
 circles:{'N_Asc_0':{type:'horizon-east'}},
 rows:[{i:0,arc:1.12,prom:'S_Neptune_90',sig:'N_Asc_0',cat:'Z',date:'2001-02-14 01:06:59'}]};
beforeEach(()=>{
 sessionStorage.clear();localStorage.clear();native.invoke.mockReset().mockResolvedValue(sky);
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机先显示天球，设置与时间轴分开，选真实事件后返回球面',async()=>{
 const view=render(<TechniqueVisibility.Provider value><PrimaryDirSpherePanel chart={chart}/></TechniqueVisibility.Provider>);
 const stage=await screen.findByLabelText('主限三维球面画布');
 expect(stage).toBeVisible();
 expect(screen.queryByRole('group',{name:'主限三维控制'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'主限天球参数'}));
 let settings=screen.getByRole('dialog',{name:'主限天球参数'});
 expect(within(settings).getByRole('group',{name:'主限三维控制'})).toBeVisible();
 fireEvent.click(within(settings).getByRole('checkbox',{name:'主限三维显示赤道网格'}));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'主限天球时间轴'}));
 const timeline=screen.getByRole('dialog',{name:'主限天球时间轴'});
 fireEvent.click(within(timeline).getByRole('button',{name:/主限事件 1/}));
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'主限天球时间轴'})).toBeNull());
 expect(screen.getByLabelText('天球所选事件')).toHaveTextContent('2001-02-14');
 expect(screen.getByLabelText('主限三维球面画布')).toBe(stage);
 fireEvent.click(screen.getByRole('button',{name:'主限天球参数'}));
 settings=screen.getByRole('dialog',{name:'主限天球参数'});
 expect(within(settings).getByRole('checkbox',{name:'主限三维显示赤道网格'})).not.toBeChecked();
 view.rerender(<TechniqueVisibility.Provider value={false}><PrimaryDirSpherePanel chart={chart}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'主限天球参数'})).toBeNull();
 expect(screen.queryByRole('dialog',{name:'主限天球参数'})).toBeNull();
});
