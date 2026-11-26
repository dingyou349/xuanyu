import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroMobileEphemerisPanel} from '../src/direction/AstroMobileEphemerisPanel';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
vi.mock('../src/direction/AstroSwissOriginalPanels',()=>({SwissEphemerisPanel:()=> <p>月表内容</p>}));
const chart:any={params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const view={start:'2026-03-01',end:'2026-03-05',tab:'事件' as const};
const data={params:{limits:{}},ingresses:[{datetime:'入座样例',body:'Sun',toSign:'Aries',lon:0}],stations:[],lunarPhases:[],eclipses:[],
 transitAspects:[{datetime:'触发样例',transitBody:'Sun',aspect:0,natalPoint:'Moon',orb:0}],dailyPositions:[{date:'逐日样例',positions:{}}],riseSet:[],phenomena:[],heliacal:[]};
beforeEach(()=>{
 localStorage.clear();rpc.mockReset().mockResolvedValue({ResultCode:0,Result:data});
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)'||query==='(max-width: 1023px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机先显示事件结果，参数面板与各视图共用当前数据并在切换月表后保留状态',async()=>{
 const page=render(<TechniqueVisibility.Provider value><AstroMobileEphemerisPanel chart={chart} savedView={view}/></TechniqueVisibility.Provider>);
 expect(await screen.findByText('入座样例')).toBeVisible();
 expect(screen.getByLabelText('星历开始日期')).not.toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'星历参数'}));
 const settings=screen.getByRole('dialog',{name:'星历参数'});
 fireEvent.change(within(settings).getByLabelText('星历开始日期'),{target:{value:'2026-03-02'}});
 chooseSelectValue('行运触发本命','false');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astroextra/ephemeris',expect.objectContaining({startDate:'2026-03-02',includeTransits:false})));
 fireEvent.click(screen.getByRole('button',{name:'每日位置'}));
 expect(screen.getByText('逐日样例')).toBeVisible();
 const eventTab=screen.getByRole('tab',{name:'事件星历'});
 eventTab.focus();fireEvent.keyDown(eventTab,{key:'ArrowRight'});
 const monthTab=screen.getByRole('tab',{name:'月表与扩展'});
 await waitFor(()=>expect(monthTab).toHaveFocus());
 expect(monthTab).toHaveAttribute('aria-selected','true');
 const monthPanel=screen.getByRole('tabpanel',{name:'月表与扩展'});
 expect(monthTab.getAttribute('aria-controls')).toBe(monthPanel.id);
 expect(screen.getByText('月表内容')).toBeVisible();
 expect(screen.queryByRole('button',{name:'星历参数'})).toBeNull();
 fireEvent.click(screen.getByRole('tab',{name:'事件星历'}));
 expect(screen.getByText('逐日样例')).toBeVisible();
 fireEvent.click(screen.getByRole('button',{name:'星历参数'}));
 expect(within(screen.getByRole('dialog',{name:'星历参数'})).getByLabelText('星历开始日期')).toHaveValue('2026-03-02');
 page.rerender(<TechniqueVisibility.Provider value={false}><AstroMobileEphemerisPanel chart={chart} savedView={view}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('button',{name:'星历参数'})).toBeNull();
});
