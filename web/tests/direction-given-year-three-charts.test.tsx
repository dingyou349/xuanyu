import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {AstroTrueSolarArcTransitPanel} from "../src/direction/AstroTrueSolarArcTransitPanel";

/**
 * 原版流年法（AstroGivenYear.js）三盘：天象盘 / 原命盘 / 对比盘（含内外圈切换）。
 * 数据只来自原生行运结果，缺数据时不得绘制任何盘面。
 */
const native=vi.hoisted(()=>({active:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:()=>native.active,
  invokeUniversalBackendRpc:native.invoke,
  calculateChartNative:vi.fn(),
}));

const natalChart={
  kind:"astrology",
  name:"本命",
  params:{date:"1990/01/01",time:"12:00:00",zone:"+08:00",lat:"31n14",lon:"121e28",hsys:10},
  result:{chart:{
    objects:[{id:"Moon",lon:190.2,sign:"天秤",signlon:10.2},
      {id:"Asc",lon:15,sign:"白羊",signlon:15},
      {id:"MC",lon:280,sign:"摩羯",signlon:10}],
    houses:[{id:"House1",lon:15},{id:"House2",lon:45}],
  }},
};

const transitPayload={
  target:{date:"2026-10-01",time:"12:00:00"},
  positions:[{id:"Sun",lon:190.5,sign:"天秤",signlon:10.5}],
  aspectsToNatal:[{a:"Sun",b:"Moon",aspect:0,orb:0.5}],
  chart:{
    objects:[{id:"Sun",lon:190.5,sign:"天秤",signlon:10.5},
      {id:"Asc",lon:20,sign:"白羊",signlon:20}],
    houses:[{id:"House1",lon:20},{id:"House2",lon:50}],
  },
  natal:natalChart.result,
};

beforeEach(()=>{
  native.active=true;
  native.invoke.mockReset().mockResolvedValue(transitPayload);
});

describe("原版流年法三盘",()=>{
  it("渲染天象盘/原命盘/对比盘三视图，并对对比盘提供内外圈切换",async()=>{
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="transits"/>);
    // 三视图页签
    const transitTab=await screen.findByRole("tab",{name:"天象盘"});
    expect(transitTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab",{name:"原命盘"})).toBeTruthy();
    const compareTab=screen.getByRole("tab",{name:"对比盘"});

    // 天象盘：真实行运结果驱动（默认视图）
    expect(screen.getByLabelText("流年天象盘")).toBeTruthy();

    // 原命盘
    fireEvent.click(screen.getByRole("tab",{name:"原命盘"}));
    expect(screen.getByLabelText("流年原命盘")).toBeTruthy();

    // 对比盘 + 内外圈
    fireEvent.click(compareTab);
    expect(screen.getByLabelText("流年对比盘")).toBeTruthy();
    const inverse=screen.getByLabelText("流年对比盘内外圈") as HTMLSelectElement;
    expect(inverse.value).toBe("natal-inner");
    fireEvent.change(inverse,{target:{value:"transit-inner"}});
    expect(inverse.value).toBe("transit-inner");
    expect(screen.getByLabelText("流年对比盘")).toBeTruthy();
  });

  it("网页环境同样经 RPC 取真实行运并绘制三盘",async()=>{
    native.active=false;
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="transits"/>);
    expect(await screen.findByLabelText("流年天象盘")).toBeTruthy();
    expect(screen.getByRole("tab",{name:"对比盘"})).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
      expect.objectContaining({method:"transits"}));
  });

  it("请求体带契约要求的 datetime（givenyear 读 params.datetime，缺则后端 InvalidInput）",async()=>{
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="transits"/>);
    await screen.findByLabelText("流年天象盘");
    const [, payload] = native.invoke.mock.calls[0];
    const params = (payload as any).params;
    expect(typeof params.datetime).toBe("string");
    expect(params.datetime).toMatch(/^\d{4}[-/]\d{2}[-/]\d{2} \d{1,2}:\d{2}(:\d{2})?$/);
    expect(typeof params.targetDate).toBe("string");
    // 容许度用契约白名单键 asporb（TARGET_MOMENT），不再只给 orb
    expect(params.asporb).toBeDefined();
  });

  it("太阳弧 age 模式同样换算 targetDate（web 契约只认 targetDate，不认 targetAge）",async()=>{
    native.invoke.mockResolvedValue({chart:{objects:[],houses:[]},aspects:[]});
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="solar_arc"/>);
    await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
    const [, payload] = native.invoke.mock.calls[0];
    const params = (payload as any).params;
    expect(String(params.targetDate)).toMatch(/^\d{4}/);
    expect(params.asporb).toBeDefined();
  });

  it("原生未返回真实行运盘时同样不绘制三盘",async()=>{
    native.invoke.mockResolvedValue({
      target:{date:"2026-10-01",time:"12:00:00"},
      positions:[],aspectsToNatal:[],
    });
    render(<AstroTrueSolarArcTransitPanel chart={natalChart} chartParams={natalChart.params} method="transits"/>);
    await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
    expect(screen.queryByLabelText("流年天象盘")).toBeNull();
    expect(screen.queryByRole("tab",{name:"对比盘"})).toBeNull();
  });
});
