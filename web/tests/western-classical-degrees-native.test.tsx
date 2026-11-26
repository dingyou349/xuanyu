import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import type {Chart} from "../src/types";
import {WesternClassicalDegreesPanel} from "../src/components/result/WesternClassicalDegreesPanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const chart={kind:"astro",name:"Actual natal",coreVersion:"native",
  calculatedAt:"2026-10-12",params:{},
  result:{chart:{objects:[{id:"Sun",lon:0.25},{id:"Moon",lon:359.99},
    {id:"Venus",lon:135.6}]}}
} as unknown as Chart;
const seven={
  mansion:{idx:1,name:"Al-Sharatain",cn:"初星",nature:"吉",
    use:"出行·开端",startDeg:0},
  gender:"masculine",
  monomoiria:"Saturn",
  ninthPart:"Aries",
  darijan:"Mars",
  quality:"D",
  special:{pitted:true}
};
beforeEach(()=>{vi.clearAllMocks();vi.mocked(isTauri).mockReturnValue(true);});
afterEach(cleanup);
function run(){fireEvent.click(screen.getByRole("button",{name:"计算七种古典度数技法"}));}
describe("星阙七套古典度数原生工作台入口",()=>{
  it("统一调用七套原生技法，展示二十八月站及特殊度数",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:seven,completeWesternClassicalAvailable:false});
    render(<WesternClassicalDegreesPanel chart={chart}/>);
    run();
    const panel=await screen.findByLabelText("古典七技法原生结果");
    expect(panel.textContent).toContain("Al-Sharatain");
    expect(panel.textContent).toContain("Monomoiria");
    expect(panel.textContent).toContain("陷度");
    expect(panel.querySelectorAll("tbody tr")).toHaveLength(7);
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("western/classical/compute",
      {method:"all",lon:0.25,sign:"Aries",signlon:0.25});
  });
  it("切换真实本命月亮位置后，绕回至双鱼座并清除旧结果",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:seven,completeWesternClassicalAvailable:false});
    render(<WesternClassicalDegreesPanel chart={chart}/>);
    run();await screen.findByLabelText("古典七技法原生结果");
    fireEvent.change(screen.getByLabelText("古典度数星体"),{target:{value:"Moon"}});
    expect(screen.queryByLabelText("古典七技法原生结果")).toBeNull();
    run();
    await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith(
      "western/classical/compute",
      expect.objectContaining({sign:"Pisces",signlon:expect.closeTo(29.99,3)})));
  });
  it("没有真实本命黄经时禁用计算",()=>{
    render(<WesternClassicalDegreesPanel chart={{
      ...chart,result:{chart:{objects:[]}}} as Chart}/>);
    expect(screen.getByRole("button",{name:"计算七种古典度数技法"})
      .hasAttribute("disabled")).toBe(true);
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });
  it("缺失字段的响应失败关闭、不显示虚构结果",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{mansion:null},completeWesternClassicalAvailable:false});
    render(<WesternClassicalDegreesPanel chart={chart}/>);
    run();
    expect((await screen.findByRole("alert")).textContent).toContain("结构不完整");
    expect(screen.queryByLabelText("古典七技法原生结果")).toBeNull();
  });
  it("后端返回错误时透传服务原文，null 特殊度数按留空",async()=>{
    vi.mocked(isTauri).mockReturnValue(false);
    const backendError=
      "[TauriBridge] 本地预测服务返回错误（western/classical/compute·all，HTTP 400）：INVALID_INPUT";
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(backendError));
    render(<WesternClassicalDegreesPanel chart={chart}/>);
    run();
    expect((await screen.findByRole("alert")).textContent).toBe(backendError);
    expect(screen.getByRole("alert").textContent).not.toContain("未取数");
    expect(invokeUniversalBackendRpc).toHaveBeenCalled();
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...seven,special:null},completeWesternClassicalAvailable:false});
    run();
    expect((await screen.findByLabelText("古典七技法原生结果")).textContent)
      .toContain("本端无对应标注");
  });
});
