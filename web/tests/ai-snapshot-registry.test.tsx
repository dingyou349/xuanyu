import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {
  registerAiSnapshot,
  collectAiSnapshots,
  collectMountedAiSnapshots,
  renderAiSnapshots,
  __resetAiSnapshots,
} from "../src/ai/snapshotRegistry";
import {extractChartTechniqueContext} from "../src/aiTechniqueContext";
import {__resetTechniqueSnapshots} from "../src/ai/techniqueSnapshots";
import {AstroReturnTimelineOriginalPanel} from "../src/direction/AstroReturnTimelineOriginalPanel";

/**
 * 技法结果快照（原版 build*SnapshotText 同口径）：
 * 面板只有在取得真实原生结果后才注册快照；AI 上下文据此引用用户实际算出的推运结果。
 */
const native=vi.hoisted(()=>({active:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:()=>native.active,
  invokeRustBackend:native.invoke,
  invokeUniversalBackendRpc:native.invoke,
  calculateChartNative:vi.fn(),
}));

beforeEach(()=>{
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  native.active=true;
  // 回归轴聚合回包（= 参考端 `/astroextra/returns`）：`{rows:[{year,solarReturn,lunarReturn,solarAsc,lunarAsc}]}`。
  native.invoke.mockReset().mockImplementation(async(_cmd:string,args:any)=>{
    const startYear=Number(args.params.startYear);
    const count=Number(args.params.count);
    return {rows:Array.from({length:count},(_,i)=>{
      const year=startYear+i;
      const solar=`${year}-08-21 14:30:00`;
      const lunar=`${year}-09-17 03:12:00`;
      return {year,
        solarReturn:{datetime:solar,date:solar.slice(0,10),time:solar.slice(11)},
        lunarReturn:{datetime:lunar,date:lunar.slice(0,10),time:lunar.slice(11)},
        solarAsc:{id:"Asc",lon:5.14},lunarAsc:{id:"Asc",lon:5.14}};
    })};
  });
});

const chart={params:{date:"1991/08/21",time:"14:30:00",zone:"+08:00",lat:"31n14",lon:"121e28"}};

describe("技法结果快照注册中心",()=>{
  it("注册/注销/空快照过滤与段落渲染",()=>{
    const off=registerAiSnapshot("a",()=>({id:"a",title:"甲技法",text:"甲结果"}));
    const off2=registerAiSnapshot("b",()=>null);
    expect(collectAiSnapshots().map(s=>s.id)).toEqual(["a"]);
    off();
    off2();
    expect(collectAiSnapshots()).toEqual([]);
    expect(renderAiSnapshots([])).toBe("");
    const text=renderAiSnapshots([{id:"x",title:"乙技法",text:"乙结果"}]);
    expect(text).toContain("乙技法");
    expect(text).toContain("乙结果");
  });

  it("面板只在取得真实结果后注册快照，卸载即注销",async()=>{
    const view=render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
    // 未计算前没有快照（不得注册空/示例内容）；挂载视图专指「组件注册」这一来源。
    expect(collectMountedAiSnapshots()).toEqual([]);
    fireEvent.change(screen.getByLabelText("回归轴起始年"),{target:{value:"2024"}});
    fireEvent.change(screen.getByLabelText("回归轴年数"),{target:{value:"1"}});

    await waitFor(()=>expect(collectMountedAiSnapshots().length).toBe(1));
    const snapshot=collectMountedAiSnapshots()[0];
    expect(snapshot.id).toBe("direction.returntimeline");
    expect(snapshot.text).toContain("2024 年 太阳返照 2024-08-21 14:30:00");
    expect(snapshot.text).toContain("首个月亮返照 2024-09-17 03:12:00");
    expect(snapshot.text).toContain("牡羊 5.14°");

    view.unmount();
    expect(collectMountedAiSnapshots()).toEqual([]);
  });

  it("AI 上下文注入已注册的真实快照，并列入技法清单",async()=>{
    const off=registerAiSnapshot("direction.returntimeline",()=>({
      id:"direction.returntimeline",
      title:"回归轴（太阳/月亮返照年表）",
      text:"2024 年 太阳返照 2024-08-21 14:30:00",
    }));
    const context=extractChartTechniqueContext(
      {kind:"astrology",name:"本命",params:{date:"1991/08/21",time:"14:30:00",zone:"+08:00"},result:{chart:{objects:[],houses:[]}}},
      ["returntimeline"],
    );
    expect(context.fullText).toContain("已计算的技法结果快照");
    expect(context.fullText).toContain("2024 年 太阳返照 2024-08-21 14:30:00");
    expect(context.techniquesUsed).toContain("回归轴（太阳/月亮返照年表）");
    off();
    const without=extractChartTechniqueContext(
      {kind:"astrology",name:"本命",params:{date:"1991/08/21",time:"14:30:00",zone:"+08:00"},result:{chart:{objects:[],houses:[]}}},
      ["returntimeline"],
    );
    expect(without.fullText).not.toContain("已计算的技法结果快照");
  });
});

