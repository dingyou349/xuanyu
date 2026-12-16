import React from "react";
import {describe,it,beforeEach,afterEach,vi,expect} from "vitest";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {FenZhiJieQiBoard} from "../src/renderers/fenzhi/FenZhiJieQiBoard";
import {invokeUniversalBackendRpc,isTauri} from "../src/platform/tauriBridge";
import {clearJieqiYearCache} from "../src/platform/jieqiYear";
import referenceYear from "./fixtures/fenzhi-reference-year-fuzhou.json";
vi.mock("../src/platform/tauriBridge",()=>({invokeUniversalBackendRpc:vi.fn(),isTauri:vi.fn()}));
vi.mock("../src/renderers/astro/AstroWheel",()=>({AstroWheel:()=> <div data-testid="real-astro-wheel">real-astro-wheel</div>}));
vi.mock("../src/SpaceChart",()=>({SpaceChart:()=> <div>real-3d-wheel</div>}));
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers()});
beforeEach(()=>{
 vi.useFakeTimers({toFake:["Date"]});
 vi.setSystemTime(new Date("2026-11-20T00:00:00Z"));
 clearJieqiYearCache();
 vi.resetAllMocks();localStorage.clear();vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (cmd,parameters)=>{
  const p=parameters as Record<string,any>;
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
