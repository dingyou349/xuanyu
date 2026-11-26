import React from 'react';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {AstroEphemerisOriginalPanel} from '../src/direction/AstroEphemerisOriginalPanel';
import {__resetTechniqueSnapshots, resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const chart:any={kind:'astrology',name:'合成案例',params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const view={start:'2026-03-01',end:'2026-03-05',tab:'事件' as const};
const base={params:{limits:{}},ingresses:[],stations:[],lunarPhases:[],eclipses:[],transitAspects:[],dailyPositions:[],riseSet:[],phenomena:[],heliacal:[]};
const response=(value:any)=>({ResultCode:0,Result:{...base,...value}});
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();rpc.mockReset();});
afterEach(()=>__resetTechniqueSnapshots());

it('入座与留行位置从实际黄经还原，页面和 AI 快照同源且不跨星座',async()=>{
 rpc.mockResolvedValue(response({
  ingresses:[
   {datetime:'顺行入座',body:'Sun',toSign:'Cancer',lon:89.999999992},
   {datetime:'逆行入座',body:'Mercury',toSign:'Gemini',lon:90.000000008},
   {datetime:'缺少位置',body:'Mars',toSign:'Aries',lon:null},
  ],
  stations:[{datetime:'转向',body:'Venus',direction:'顺行',lon:30.123}],
 }));
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('顺行入座');
 const ing=within(screen.getByRole('table',{name:'入座'}));
 expect(ing.getByText('巨蟹 0.00°')).toBeTruthy();
 expect(ing.getByText('双子 29.99°')).toBeTruthy();
 expect(ing.getByText('缺少位置').closest('tr')?.querySelectorAll('td')[3].textContent).toBe('-');
 expect(within(screen.getByRole('table',{name:'留与顺逆转向'})).getByText('金牛 0.12°')).toBeTruthy();
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)?.content).toContain('巨蟹 0.00°'));
 const snapshot=resolveTechniqueSnapshotForChart('ephemeris',chart)!.content;
 expect(snapshot).toContain('双子 29.99°');
 expect(snapshot).toContain('金牛 0.12°');
 expect(snapshot).toContain('| 缺少位置 | 火 | 牡羊 | - |');
});

it('同一本命重算失败时标明旧表，空日期和换命盘不会显示旧表',async()=>{
 rpc.mockResolvedValueOnce(response({ingresses:[{datetime:'旧表',body:'Sun',toSign:'Aries',lon:0}]}))
  .mockRejectedValueOnce(new Error('服务不可用'));
 render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('旧表');
 fireEvent.change(screen.getByLabelText('星历开始日期'),{target:{value:'2026-03-02'}});
 expect(await screen.findByRole('alert')).toHaveTextContent('服务不可用；以下仍为上次结果');
 expect(screen.getByText('旧表')).toBeTruthy();
 expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).toBeNull();
 fireEvent.change(screen.getByLabelText('星历开始日期'),{target:{value:''}});
 expect(screen.queryByText('旧表')).toBeNull();
});

it('同一本命改区间时保留上次表并标识更新，换盘立刻清除旧表且 AI 不使用旧结果',async()=>{
 let finish!:(value:any)=>void;
 rpc.mockResolvedValueOnce(response({ingresses:[{datetime:'旧表',body:'Sun',toSign:'Aries',lon:0}]}))
  .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}))
  .mockResolvedValueOnce(response({ingresses:[{datetime:'新命盘',body:'Moon',toSign:'Taurus',lon:30}]}));
 const page=render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view}/>);
 await screen.findByText('旧表');
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).not.toBeNull());
 fireEvent.change(screen.getByLabelText('星历开始日期'),{target:{value:'2026-03-02'}});
 await waitFor(()=>expect(finish).toBeTypeOf('function'));
 expect(screen.getByText('旧表')).toBeTruthy();
 expect(screen.getByRole('status')).toHaveTextContent('上次结果');
 expect(resolveTechniqueSnapshotForChart('ephemeris',chart)).toBeNull();
 const other={...chart,params:{...chart.params,lon:'121e00'}};
 page.rerender(<AstroEphemerisOriginalPanel chart={other} chartParams={other.params} savedView={view}/>);
 expect(screen.queryByText('旧表')).toBeNull();
 expect(await screen.findByText('新命盘')).toBeTruthy();
 await act(async()=>finish(response({ingresses:[{datetime:'迟到旧表',body:'Sun',lon:0}]})));
 expect(screen.queryByText('迟到旧表')).toBeNull();
});
