import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {act,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {AstroReturnTimelineOriginalPanel} from "../src/direction/AstroReturnTimelineOriginalPanel";
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart,setDirectionSnapshotSource} from "../src/ai/techniqueSnapshots";
import {sourceSignature} from "../src/ai/sourceIdentity";
import {collectMountedAiSnapshots} from "../src/ai/snapshotRegistry";

/**
 * 回归轴（太阳/月亮返照时间轴）：
 * 单次聚合调用 `returns`（= 参考端 `/astroextra/returns`，`astroextra.py build_return_timeline`），
 * 回包 `{rows:[{year,solarReturn,lunarReturn,solarAsc,lunarAsc}]}`；无原生星历、本命数据缺失或
 * 回包行数/时刻不可验证时必须明确拒绝，不得生成模拟时间轴。
 */
const native=vi.hoisted(()=>({active:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:()=>native.active,
  invokeRustBackend:native.invoke,
  invokeUniversalBackendRpc:native.invoke,
  calculateChartNative:vi.fn(),
}));

const chart={
  params:{date:"1991/08/21",time:"14:30:00",zone:"+08:00",lat:"31n14",lon:"121e28",hsys:10},
};

/** 聚合回包的一行：时刻是带 `datetime` 的对象，上升是返照盘里真实的 Asc 对象。 */
const row=(year:number,solar:string,lunar:string,solarAsc:number,lunarAsc:number)=>({
  year,
  solarReturn:{datetime:solar,date:solar.slice(0,10),time:solar.slice(11)},
  lunarReturn:{datetime:lunar,date:lunar.slice(0,10),time:lunar.slice(11)},
  solarAsc:{id:"Asc",lon:solarAsc,sign:["Aries","Taurus","Gemini","Cancer"][Math.floor(solarAsc/30)],signlon:solarAsc%30},
  lunarAsc:{id:"Asc",lon:lunarAsc,sign:["Aries","Taurus","Gemini","Cancer"][Math.floor(lunarAsc/30)],signlon:lunarAsc%30},
});

const rowsFor=(startYear:number,count:number)=>({
  rows:Array.from({length:count},(_,i)=>{
    const y=startYear+i;
    return row(y,`${y}-08-21 14:30:00`,`${y}-09-17 03:12:00`,5.14,95.22);
  }),
});

beforeEach(()=>{
  __resetTechniqueSnapshots();
  native.active=true;
  native.invoke.mockReset().mockImplementation(async(_cmd:string,args:any)=>{
    return rowsFor(Number(args.params.startYear),Number(args.params.count));
  });
});

describe("回归轴 · 太阳/月亮返照时间轴",()=>{
  it("支持公元前起始年并展示跨越公元前后、没有零年的真实回包",async()=>{
    const historical=[
      row(-1,"-0001-01-01 17:35:46","-0001-01-18 14:38:55",104.77,79.70),
      row(1,"0002-01-01 05:16:45","0001-01-07 13:03:23",254.52,42.14),
    ];
    native.invoke.mockResolvedValue({rows:historical});
    render(<AstroReturnTimelineOriginalPanel chart={{params:{...chart.params,date:"-0002/01/01",ad:-1}}}/>);
    fireEvent.change(screen.getByLabelText("回归轴起始年"),{target:{value:"-1"}});
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"2"}});
    expect(await screen.findByText("-0001-01-01 17:35:46")).toBeTruthy();
    expect(screen.getByText("0001-01-07 13:03:23")).toBeTruthy();
    expect(native.invoke).toHaveBeenLastCalledWith("astro_predictive_native",expect.objectContaining({params:expect.objectContaining({startYear:-1,count:2})}));
  });
  it("一次聚合调用取回逐年太阳/月亮返照时刻与两上升，全部来自原生求根",async()=>{
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getByLabelText("回归轴起始年"),{target:{value:"2024"}});
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"2"}});

    const table=await screen.findByRole("table",{name:"太阳月亮返照时间轴"});
    await waitFor(()=>expect(table.querySelectorAll("tbody tr")).toHaveLength(2));
    expect(screen.getByText("2024-08-21 14:30:00")).toBeTruthy();
    expect(screen.getByText("2024-09-17 03:12:00")).toBeTruthy();
    expect(screen.getByText("2025-08-21 14:30:00")).toBeTruthy();
    // 原版上升按星座内十进制度显示。
    expect(screen.getAllByText(/牡羊 5.14°/).length).toBe(2);
    expect(screen.getAllByText(/巨蟹 5.22°/).length).toBe(2);
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
      method:"returns",
      params:expect.objectContaining({startYear:2024,count:2}),
    });
  });
  it("回归轴快照绑定本命来源，换盘后不继续提供旧正文",async()=>{
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getByLabelText("回归轴起始年"),{target:{value:"2024"}});
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"2"}});
    await screen.findByText("2024-08-21 14:30:00");
    await waitFor(()=>expect(loadTechniqueSnapshot("returntimeline")?.meta).toMatchObject({
      sourceSignature:sourceSignature(chart),startYear:2024,count:2,
    }));
    expect(resolveTechniqueSnapshotForChart("returntimeline",chart)).not.toBeNull();
    const changed={...chart,params:{...chart.params,lon:"121e16"}};
    expect(resolveTechniqueSnapshotForChart("returntimeline",changed)).toBeNull();
  });

  it("快照保留返照日期和上升点，刷新重新计算并返回原始正文",async()=>{
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getByLabelText("回归轴起始年"),{target:{value:"2024"}});
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"2"}});
    await waitFor(()=>expect(loadTechniqueSnapshot("returntimeline")?.content).toContain("2024-08-21 14:30:00"));
    expect(loadTechniqueSnapshot("returntimeline")?.content).toContain("牡羊 5.14°");
    native.invoke.mockImplementation(async(_cmd:string,args:any)=>({rows:rowsFor(Number(args.params.startYear),Number(args.params.count)).rows.map(r=>({...r,solarReturn:{...r.solarReturn,datetime:r.solarReturn.datetime.replace('14:30:00','16:45:00')}}))}));
    const detail:{module:string;snapshotText?:string}={module:"returntimeline"};
    act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
    await waitFor(()=>expect(detail.snapshotText).toContain('2024-08-21 16:45:00'));
    expect(detail.snapshotText).toContain('牡羊 5.14°');
    expect(detail.snapshotText?.trim()).toBe(loadTechniqueSnapshot('returntimeline')?.content);
    expect(detail.snapshotText?.endsWith('\n')).toBe(true);
  });

  it("来源门禁改变后，完成的回归轴刷新不返回旧快照",async()=>{
    const old={...chart,calculationId:'old'},next={...chart,calculationId:'next'};
    setDirectionSnapshotSource(old);
    render(<AstroReturnTimelineOriginalPanel chart={old}/>);
    fireEvent.change(screen.getByLabelText('回归轴起始年'),{target:{value:'2024'}});
    fireEvent.change(screen.getByLabelText('回归轴年数'),{target:{value:'2'}});
    await waitFor(()=>expect(resolveTechniqueSnapshotForChart('returntimeline',old)).not.toBeNull());
    const accepted:{module:string;snapshotText?:string}={module:'returntimeline'};
    act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:accepted})));
    await waitFor(()=>expect(accepted.snapshotText).toBeTruthy());
    expect(accepted.snapshotText?.trim()).toBe(resolveTechniqueSnapshotForChart('returntimeline',old)?.content);
    act(()=>setDirectionSnapshotSource(next));
    let finish!:(value:any)=>void;
    native.invoke.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));
    const rejected:{module:string;snapshotText?:string}={module:'returntimeline'};
    act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:rejected})));
    await waitFor(()=>expect(finish).toBeTypeOf('function'));
    await act(async()=>{finish(rowsFor(2024,2));await Promise.resolve();});
    expect(rejected.snapshotText||'').toBe('');
  });

  it("旧区间的刷新迟到时不能覆盖新结果或返回旧快照",async()=>{
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getByLabelText("回归轴起始年"),{target:{value:"2024"}});
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"2"}});
    await waitFor(()=>expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('2024-08-21'));
    let resolveOld!:(value:any)=>void;
    native.invoke.mockImplementationOnce(()=>new Promise(resolve=>{resolveOld=resolve}));
    const detail:{module:string;snapshotText?:string}={module:'returntimeline'};
    act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
    await waitFor(()=>expect(resolveOld).toBeTypeOf('function'));
    fireEvent.change(screen.getByLabelText('回归轴起始年'),{target:{value:'2025'}});
    await waitFor(()=>expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('区间：2025 年起 2 年'));
    await act(async()=>{resolveOld(rowsFor(2024,2));await Promise.resolve()});
    expect(detail.snapshotText).toBeUndefined();
    expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('区间：2025 年起 2 年');
  });

  it("AI 刷新请求在途或失败时不向已挂载的快照提供旧结果",async()=>{
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getByLabelText('回归轴起始年'),{target:{value:'2024'}});
    fireEvent.change(screen.getByLabelText('回归轴年数'),{target:{value:'2'}});
    await waitFor(()=>expect(collectMountedAiSnapshots().some(x=>x.id==='direction.returntimeline')).toBe(true));
    let rejectRefresh!:(error:Error)=>void;
    native.invoke.mockImplementationOnce(()=>new Promise((_resolve,reject)=>{rejectRefresh=reject}));
    const detail:{module:string;snapshotText?:string}={module:'returntimeline'};
    act(()=>window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail})));
    await waitFor(()=>expect(rejectRefresh).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshotForChart('returntimeline',chart)).toBeNull();
    expect(collectMountedAiSnapshots().some(x=>x.id==='direction.returntimeline')).toBe(false);
    await act(async()=>{rejectRefresh(Error('刷新失败'));await Promise.resolve()});
    expect(detail.snapshotText).toBe('');
    expect(collectMountedAiSnapshots().some(x=>x.id==='direction.returntimeline')).toBe(false);
  });

  it("同一命盘改年数时保留旧表等待计算，但不能把旧表提供给 AI",async()=>{
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getByLabelText("回归轴起始年"),{target:{value:"2024"}});
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"2"}});
    await waitFor(()=>expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('2024-08-21'));
    let resolveNext!:(value:any)=>void;
    native.invoke.mockImplementationOnce(()=>new Promise(resolve=>{resolveNext=resolve}));
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"3"}});
    await waitFor(()=>expect(resolveNext).toBeTypeOf('function'));
    expect(screen.getByRole('table',{name:'太阳月亮返照时间轴'}).querySelectorAll('tbody tr')).toHaveLength(2);
    expect(screen.getByLabelText('回归轴太阳月亮返照时间轴')).toHaveAttribute('aria-busy','true');
    expect(resolveTechniqueSnapshotForChart('returntimeline',chart)).toBeNull();
    expect(collectMountedAiSnapshots().some(x=>x.id==='direction.returntimeline')).toBe(false);
    await act(async()=>{resolveNext(rowsFor(2024,3));await Promise.resolve()});
    await waitFor(()=>expect(screen.getByRole('table',{name:'太阳月亮返照时间轴'}).querySelectorAll('tbody tr')).toHaveLength(3));
    expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('区间：2024 年起 3 年');
  });

  it("无效的数字草稿即使数值相同，也立即撤回旧 AI 快照",async()=>{
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getByLabelText('回归轴起始年'),{target:{value:'2024'}});
    fireEvent.change(screen.getByLabelText('回归轴年数'),{target:{value:'2'}});
    await waitFor(()=>expect(resolveTechniqueSnapshotForChart('returntimeline',chart)).not.toBeNull());
    fireEvent.change(screen.getByLabelText('回归轴起始年'),{target:{value:'2024.0'}});
    expect(resolveTechniqueSnapshotForChart('returntimeline',chart)).toBeNull();
    expect(collectMountedAiSnapshots().some(item=>item.id==='direction.returntimeline')).toBe(false);
    expect(screen.getByText(/区间无效.*上次结果/)).toBeTruthy();
  });

  it("换命盘时立即隐藏旧表，新的命盘请求失败也不能复用旧快照",async()=>{
    const view=render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getByLabelText("回归轴起始年"),{target:{value:"2024"}});
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"2"}});
    await waitFor(()=>expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('2024-08-21'));
    let rejectNext!:(error:Error)=>void;
    native.invoke.mockImplementationOnce(()=>new Promise((_resolve,reject)=>{rejectNext=reject}));
    const changed={...chart,params:{...chart.params,lon:'121e16'}};
    view.rerender(<AstroReturnTimelineOriginalPanel chart={changed}/>);
    await waitFor(()=>expect(rejectNext).toBeTypeOf('function'));
    expect(screen.queryByRole('table',{name:'太阳月亮返照时间轴'})).toBeNull();
    expect(resolveTechniqueSnapshotForChart('returntimeline',changed)).toBeNull();
    await act(async()=>{rejectNext(Error('计算失败'));await Promise.resolve()});
    expect(await screen.findByRole('alert')).toHaveTextContent('计算失败');
    expect(collectMountedAiSnapshots().some(x=>x.id==='direction.returntimeline')).toBe(false);
  });

  it("网页环境同样发起真实聚合请求，不使用模拟时间轴",async()=>{
    native.active=false;
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    const table=await screen.findByRole("table",{name:"太阳月亮返照时间轴"});
    await waitFor(()=>expect(table.querySelectorAll("tbody tr").length).toBeGreaterThan(0));
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
      expect.objectContaining({method:"returns"}));
  });

  it("缺出生日期时拒绝；回包行数不足时报错且不写入任何行",async()=>{
    render(<AstroReturnTimelineOriginalPanel chart={{params:{zone:"+08:00"}}}/>);
    expect(await screen.findByRole("status")).toHaveTextContent(/需要真实本命出生日期/);
    expect(native.invoke).not.toHaveBeenCalled();

    // 只回 1 行却请求 3 年：必须整条拒绝，不拿残缺时间轴顶替。
    native.invoke.mockImplementation(async()=>({
      rows:[row(2024,"2024-08-21 14:30:00","2024-09-17 03:12:00",5.14,95.22)]}));
    render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    fireEvent.change(screen.getAllByLabelText("回归轴起始年")[1],{target:{value:"2024"}});
    fireEvent.change(screen.getAllByLabelText("回归轴年数")[1],{target:{value:"3"}});
    expect(await screen.findByText(/未返回完整的 3 年/)).toBeTruthy();
    expect(screen.queryByRole("table",{name:"太阳月亮返照时间轴"})).toBeNull();
  });
});
