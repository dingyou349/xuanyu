import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>true,invokeUniversalBackendRpc:native.invoke}));
vi.mock('../src/direction/AstroPrimaryDirectedEventPanel',()=>({
 AstroPrimaryDirectedEventPanel:()=> <div aria-label="选中事件盘">事件盘内容</div>,
}));
const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const response={pdlist:[[8.4,'N_Sun_0','N_Mercury_0','Z','1998-05-29 12:00:00'],
 [9.5,'N_Moon_0','N_Sun_0','Z','1999-06-01 12:00:00']],count:2,projection:'ptolemy',limitations:[]};
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();native.invoke.mockReset().mockResolvedValue(response);
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机先显示事件卡片，时间轴与事件盘可反复打开并随页面隐藏',async()=>{
 const view=render(<TechniqueVisibility.Provider value><AstroPrimaryDirectionTable chart={chart} chartParams={params}/></TechniqueVisibility.Provider>);
 const cards=await screen.findByRole('region',{name:'主限推运事件流卡片'});
 expect(within(cards).getAllByRole('article')).toHaveLength(2);
 expect(screen.queryByRole('region',{name:'主限真实事件生命时间轴'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'主限法时间轴'}));
 let timeline=screen.getByRole('dialog',{name:'主限法时间轴'});
 expect(within(timeline).getByRole('region',{name:'主限真实事件生命时间轴'})).toHaveTextContent('2 条已计算事件');
 fireEvent.click(within(timeline).getByRole('button',{name:'下一实际事件'}));
 expect(within(timeline).getByRole('button',{name:'上一实际事件'})).toBeEnabled();
 fireEvent.click(within(timeline).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'主限法时间轴'}));
 timeline=screen.getByRole('dialog',{name:'主限法时间轴'});
 expect(within(timeline).getByRole('button',{name:'上一实际事件'})).toBeEnabled();
 fireEvent.click(within(timeline).getByRole('button',{name:'关闭'}));
 fireEvent.click(within(cards).getByRole('button',{name:'选择第1条主限事件法盘'}));
 const event=screen.getByRole('dialog',{name:'主限法事件盘'});
 expect(within(event).getByLabelText('选中事件盘')).toBeVisible();
 view.rerender(<TechniqueVisibility.Provider value={false}><AstroPrimaryDirectionTable chart={chart} chartParams={params}/></TechniqueVisibility.Provider>);
 expect(screen.queryByRole('dialog',{name:'主限法事件盘'})).toBeNull();
 expect(screen.queryByRole('button',{name:'主限法时间轴'})).toBeNull();
});
