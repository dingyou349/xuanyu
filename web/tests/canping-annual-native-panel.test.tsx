import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import annual from "../../rust/horosa-shusuan/test-data/shusuan-canping-annual-source-oracle.json";
import {CanpingAnnualNativePanel} from "../src/renderers/shusuan/CanpingAnnualNativePanel";
import {invokeChartRpc} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
  invokeChartRpc:vi.fn()
}));
afterEach(cleanup);
beforeEach(()=>{
  vi.clearAllMocks();
});

describe("参评逐岁流年只消费真实 Rust 原生序列",()=>{
  it("将输入岁数与四柱透传给 Rust，逐岁展示源对验结果与条文",async()=>{
    const one=annual.cases[0]!;
    vi.mocked(invokeChartRpc).mockResolvedValue({ResultCode:0,Result:one.expected});
    render(<CanpingAnnualNativePanel request={one.request}/>);
    fireEvent.change(screen.getByLabelText("流年截止虚岁"),{target:{value:"36"}});
    fireEvent.click(screen.getByRole("button",{name:"计算逐岁流年"}));
    const table=await screen.findByRole("table",{name:"参评原生流年结果表"});
    expect(table.querySelectorAll("tbody tr")).toHaveLength(36);
    expect(invokeChartRpc).toHaveBeenCalledWith("shusuan/canping-liunian-series",{
      params:expect.objectContaining({
        yearGz:one.request.yearGz,birthYear:1980,startAge:1,endAge:36
      })
    });
    fireEvent.click(screen.getByRole("button",{name:"查看1岁流年条文"}));
    expect(screen.getByRole("article",{name:"所选流年条文"})).toBeDefined();
    expect(screen.getByText((_,node)=>node?.tagName==="P" &&
      node.textContent===`顺 ${one.expected.rows[0]!.verses.numShun}：${one.expected.rows[0]!.verses.textShun}`))
      .toBeDefined();
  });
  it("网页环境不设 Tauri 硬门，仍经生产 invokeChartRpc 通道取数",async()=>{
    const one=annual.cases[0]!;
    vi.mocked(invokeChartRpc).mockResolvedValue({ResultCode:0,Result:one.expected});
    render(<CanpingAnnualNativePanel request={one.request}/>);
    fireEvent.change(screen.getByLabelText("流年截止虚岁"),{target:{value:"36"}});
    fireEvent.click(screen.getByRole("button",{name:"计算逐岁流年"}));
    await screen.findByRole("table",{name:"参评原生流年结果表"});
    expect(invokeChartRpc).toHaveBeenCalledWith("shusuan/canping-liunian-series",
      expect.objectContaining({params:expect.objectContaining({endAge:36})}));
  });
  it("服务端缺失岁数或条文时拒绝展示不完整响应",async()=>{
    vi.mocked(invokeChartRpc).mockResolvedValue({ResultCode:0,
      Result:{...annual.cases[0]!.expected,rows:[]}});
    render(<CanpingAnnualNativePanel request={annual.cases[0]!.request}/>);
    fireEvent.change(screen.getByLabelText("流年截止虚岁"),{target:{value:"36"}});
    fireEvent.click(screen.getByRole("button",{name:"计算逐岁流年"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent)
      .toContain("响应结构不完整"));
    expect(screen.queryByRole("table")).toBeNull();
  });
});
