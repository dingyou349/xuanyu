import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import annual from "../../rust/horosa-shusuan/test-data/shusuan-canping-annual-source-oracle.json";
import {CanpingAnnualNativePanel} from "../src/renderers/shusuan/CanpingAnnualNativePanel";

/**
 * 数算网页生产信封端到端：不 mock tauriBridge，只有 fetch。
 * 浏览器下 invokeChartRpc 必须 POST /api/v1/chart-rpc，并把
 * `{ResultCode, Result}` 原样交给面板渲染真实原生结果。
 */
const fetchMock=vi.fn();
const reply=(body:unknown,status=200)=>Promise.resolve({
  ok:status>=200&&status<300,status,json:async()=>body,
} as Response);

beforeEach(()=>{
  if(typeof window!=="undefined"){
    delete (window as any).__TAURI_INTERNALS__;
    delete (window as any).__TAURI__;
  }
  vi.stubGlobal("fetch",fetchMock);
});
afterEach(()=>{
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("数算面板 · 网页 chart-rpc 生产信封",()=>{
  it("参评逐岁流年经 /api/v1/chart-rpc 取真实结果并渲染",async()=>{
    const one=annual.cases[0]!;
    fetchMock.mockImplementation(async()=>reply({ResultCode:0,Result:one.expected}));
    render(<CanpingAnnualNativePanel request={one.request}/>);
    fireEvent.change(screen.getByLabelText("流年截止虚岁"),{target:{value:"36"}});
    fireEvent.click(screen.getByRole("button",{name:"计算逐岁流年"}));
    const table=await screen.findByRole("table",{name:"参评原生流年结果表"});
    expect(table.querySelectorAll("tbody tr")).toHaveLength(36);
    await waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url,init]=fetchMock.mock.calls[0] as [string,RequestInit];
    expect(url).toBe("/api/v1/chart-rpc");
    expect(JSON.parse(String(init.body))).toMatchObject({
      action:"shusuan/canping-liunian-series",
      payload:{params:{startAge:1,endAge:36}},
    });
  });

  it("后端 INVALID_INPUT 时显示真实错误且不渲染结果表",async()=>{
    fetchMock.mockImplementation(async()=>reply(
      {code:"INVALID_INPUT",message:"参评流年岁数范围非法"},400));
    render(<CanpingAnnualNativePanel request={annual.cases[0]!.request}/>);
    fireEvent.change(screen.getByLabelText("流年截止虚岁"),{target:{value:"36"}});
    fireEvent.click(screen.getByRole("button",{name:"计算逐岁流年"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent)
      .toContain("参评流年岁数范围非法"));
    expect(screen.queryByRole("table")).toBeNull();
  });
});
