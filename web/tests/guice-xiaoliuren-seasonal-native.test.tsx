import React from "react";
import {describe,it,beforeEach,afterEach,vi,expect} from "vitest";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {OtherDivinationSourcePanel} from "../src/renderers/OtherDivinationSourcePanel";
import {FenZhiJieQiBoard} from "../src/renderers/FenZhiJieQiBoard";
import {invokeUniversalBackendRpc,isTauri} from "../src/platform/tauriBridge";
import {clearJieqiYearCache} from "../src/platform/jieqiYear";
import referenceYear from "./fixtures/fenzhi-reference-year-fuzhou.json";
vi.mock("../src/platform/tauriBridge",()=>({invokeUniversalBackendRpc:vi.fn(),isTauri:vi.fn()}));
vi.mock("../src/renderers/AstroWheel",()=>({AstroWheel:()=> <div data-testid="real-astro-wheel">real-astro-wheel</div>}));
vi.mock("../src/SpaceChart",()=>({SpaceChart:()=> <div>real-3d-wheel</div>}));
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers()});
beforeEach(()=>{
 vi.useFakeTimers({toFake:["Date"]});
 vi.setSystemTime(new Date("2026-11-20T00:00:00Z"));
 clearJieqiYearCache();
 vi.resetAllMocks();localStorage.clear();vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (cmd,parameters)=>{
  const p=parameters as Record<string,any>;
  if(cmd==="cnyibu/interpretation-history"){
    const result=p.method==="qiKe"?{
      chuan:["大安","留连","小吉"],analysis:{stages:[
        {name:"大安",role:"我/事件主体",info:{wuxing:"木"}},
        {name:"留连",role:"他人与外界因素",info:{wuxing:"木"}},
        {name:"小吉",role:"事情的结果",info:{wuxing:"水"}}
      ],pairs:[{relText:"大安木与留连木比和",note:"文档未系断语"}],
      teLi:[],baiJie:[],across:{rel:"被生",note:"原文无定论"}}
    }:p.method==="zhiNianGua"?
      {gua:"鼎",huajia:{start:1984},shiGua:{gua:"鼎"}}:
      {gua:"姤"};
    return{ResultCode:0,Result:result,completeModuleAvailable:false} as any;
  }
  if(cmd==="jieqi/year"){
   return{ResultCode:0,Result:{jieqi24:referenceYear.rows}} as any;
  }
  if(cmd==="jieqi/season-real-swiss"){
   return{ResultCode:0,Result:{nativeSwiss:true,result:{chart:{objects:[],houses:[]},aspects:{normalAsp:{}}},
    params:{hsys:p.hsys,zodiacal:p.zodiacal}},completeOriginalJieqiAvailable:false}as any;
  }
  throw Error("unexpected live Rust op "+cmd);
 });
});
describe("其他卜术真算法页面输入恢复及三传断语",()=>{
 it("两派与三数传给真正原生Rust；显示结果并保存用户输入",async()=>{
  render(<OtherDivinationSourcePanel/>);
  fireEvent.change(screen.getByLabelText("第一数"),{target:{value:"8"}});
  fireEvent.change(screen.getByLabelText("小六壬流派"),{target:{value:"main"}});
  fireEvent.click(screen.getByRole("button",{name:"Rust 起课与判读"}));
  await waitFor(()=>expect(screen.getByText(/大安木与留连木比和/)).toBeTruthy());
  expect(screen.getByLabelText("小六壬判读结果").textContent).toContain("小吉");
  expect(screen.getByLabelText("皇极轨策值年与辟卦").textContent).toContain("鼎");
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(3);
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[0][1]).toMatchObject({
   family:"xiaoliuren",method:"qiKe",args:[{m:8,school:"main"}]
  });
  await waitFor(()=>expect(localStorage.getItem("horosa.cnyibu.original.xiaoliuren.guice.inputs")).toContain('"m":8'));
 });
 it("网页本地预测服务失败时显式未取数，不模拟古法推演",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.stubGlobal("fetch",vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
  render(<OtherDivinationSourcePanel/>);
  fireEvent.click(screen.getByRole("button",{name:"Rust 起课与判读"}));
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("未取数"));
  expect(screen.queryByLabelText("小六壬判读结果")).toBeNull();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("非法输入先拒绝，不下发默认三数",()=>{
  render(<OtherDivinationSourcePanel/>);
  fireEvent.change(screen.getByLabelText("第二数"),{target:{value:"0"}});
  fireEvent.click(screen.getByRole("button",{name:"Rust 起课与判读"}));
  expect(screen.getByRole("status").textContent).toContain("正整数");
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.filter(([,p])=>(p as any).method==="qiKe")).toEqual([]);
  expect(screen.queryByLabelText("小六壬判读结果")).toBeNull();
 });
});
describe("分至盘使用真实交节时刻、四柱和星盘",()=>{
 it("二十四节气年表显示参考端交节时刻和四柱纳音",async()=>{
  render(<FenZhiJieQiBoard/>);
  const heading=await screen.findByRole("heading",{name:/^春分$/});
  const card=heading.closest("article");
  const spring=referenceYear.rows.find(({jieqi})=>jieqi==="春分")!;
  expect(card).toHaveTextContent(spring.time);
  expect(card).toHaveTextContent(spring.bazi.fourColumns.day.ganzi);
  expect(card).toHaveTextContent(spring.bazi.fourColumns.day.naying);
  expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/year",referenceYear.input);
 });
 it("从节气年表进入春分星盘使用当前节气的 Swiss 星盘",async()=>{
  render(<FenZhiJieQiBoard/>);
  fireEvent.click(await screen.findByRole("button",{name:"打开春分星盘"}));
  expect(await screen.findByTestId("real-astro-wheel")).toBeTruthy();
  expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/season-real-swiss",expect.objectContaining({term:"春分",include3d:false}));
  expect(screen.getByRole("heading",{name:"春分星盘"})).toBeInTheDocument();
 });
 it("非原生Web预览：24 节气与四季盘都走白名单代理真实取数",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  render(<FenZhiJieQiBoard/>);
  await screen.findByRole("heading",{name:/^春分$/});
  expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/year",referenceYear.input);
  expect(screen.queryByText(/网页预览/)).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"打开春分星盘"}));
  // 四季盘端点已入 /predict/native 白名单：网页与桌面同源取真实 Swiss 盘。
  await waitFor(()=>expect(screen.getByTestId("real-astro-wheel")).toBeTruthy());
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.some(([c])=>c==="jieqi/season-real-swiss")).toBe(true);
 });
});
