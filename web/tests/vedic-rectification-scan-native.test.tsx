import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {VedicRectificationScanPanel} from "../src/renderers/vedic/VedicRectificationScanPanel";
import {invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
  invokeUniversalBackendRpc:vi.fn()
}));
const fields={date:"1987/9/4",time:"23:48:51",
  latitude:19.076,longitude:72.8777,indiaAyanamsa:"lahiri",hsys:0};
const chartParams={zone:"+05:30"};
// UI response-shape fixture only; Rust independently compares all original
// full Python+Swiss scan responses in india-rectification-full-source-oracle.
const candidate={offsetSeconds:0,time:"23:48:51",
  ascLon:46.88,moonLon:299.97,cuspMode:"placidus",
  lagnaSignLord:"Venus",lagnaStarLord:"Moon",lagnaSubLord:"Saturn",
  rp:{score:6},pranapada:{overall:"neutral"},events:[],
  score:{total:12,parts:{pranapada:0,rp:6,events:0}}};
const source={
  available:true,anchorTime:"1987-09-04 23:48:51",
  windowMinutes:1,stepSeconds:60,candidates:1,rpSource:"anchor",
  vara:{civil:"Venus",sunrise:"Venus"},anchorRp:{set:["Venus","Moon"]},
  criteriaActive:["rp","pranapada","boundary"],
  resolution:{adequate:true,maxLagnaDeltaDeg:0.2,suggestedStepSeconds:60},
  runs:{lagnaSubLord:[{value:"Saturn",fromTime:"23:48:51",toTime:"23:48:51",count:1}]},
  top:[candidate],samples:[candidate],disclaimer:"半自动校时",elapsedMs:1.7
};
beforeEach(()=>{vi.clearAllMocks();});
afterEach(cleanup);
function fill(label:string,value:string){
  fireEvent.change(screen.getByLabelText(label),{target:{value}});
}
function clickScan(){fireEvent.click(screen.getByRole("button",{name:"执行原生出生时间校正扫描"}));}
describe("真实瑞士星历出生时间扫描的移动端消费",()=>{
  it("真实出生日期经纬时区、窗口/步长、KP 模式和 Top-K 传给 Rust",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:source,completeRectificationAvailable:true
    });
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams}/>);
    fill("校时扫描窗口","1");
    fill("校时扫描步长","60");
    fill("校时 Top-K","1");
    clickScan();
    const result=await screen.findByLabelText("出生时间校正原生扫描结果");
    expect(result.textContent).toContain("23:48:51");
    expect(result.textContent).toContain("KP 子主步长充分");
    expect(result.textContent).toContain("总分 12");
    expect(result.textContent).toContain("Saturn");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/rectification/scan",expect.objectContaining({
        date:"1987/9/4",time:"23:48:51",lat:19.076,lon:72.8777,
        zone:"+05:30",indiaAyanamsa:"lahiri",indiaHsys:0,
        rectifyWindowMinutes:1,rectifyStepSeconds:60,
        rectifyTopK:1,rectifyRpSource:"anchor",rectifyEvents:[]
      }));
  });
  it("历史事件和自定义 RP 组合真实透传，同时保留事件宫位",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...source,rpSource:"custom",criteriaActive:[
        ...source.criteriaActive,"events"
      ]},completeRectificationAvailable:true
    });
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams}/>);
    fill("校时 RP 来源","custom");
    fill("校时自定义 RP","Moon,Mars");
    fireEvent.click(screen.getByRole("button",{name:"添加历史事件"}));
    fill("校时事件1类型","custom");
    fill("校时事件1日期","2010-08-09");
    fill("校时事件1宫位","2,6,11");
    clickScan();
    await screen.findByLabelText("出生时间校正原生扫描结果");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/rectification/scan",expect.objectContaining({
        rectifyRpSource:"custom",rectifyCustomRp:"Moon,Mars",
        rectifyEvents:[{kind:"custom",date:"2010-08-09",houses:[2,6,11]}]
      }));
  });
  it("更改扫描参数后抹除旧排名证据，不复用上次结果",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:source,completeRectificationAvailable:true
    });
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams}/>);
    clickScan();
    await screen.findByLabelText("出生时间校正原生扫描结果");
    fill("校时扫描步长","30");
    expect(screen.queryByLabelText("出生时间校正原生扫描结果")).toBeNull();
  });
  it("网页本地服务不可达时拒绝渲染伪造静态结果",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(
      "[TauriBridge] 本地预测服务不可达（india/rectification/scan）：Failed to fetch"));
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams}/>);
    clickScan();
    expect((await screen.findByRole("alert")).textContent)
      .toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/rectification/scan",expect.any(Object));
  });
  it("缺任一候选依据时失败关闭，不把模型占位输出当成完整扫描",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...source,top:[{time:"23:48:51",score:{total:1}}]},
      completeRectificationAvailable:true
    });
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams}/>);
    clickScan();
    await waitFor(()=>expect(screen.getByRole("alert").textContent)
      .toContain("缺少完整候选证据"));
    expect(screen.queryByLabelText("出生时间校正原生扫描结果")).toBeNull();
  });
  it("非法窗口与缺历史日期时不能提交",()=>{
    render(<VedicRectificationScanPanel fields={fields} chartParams={chartParams}/>);
    fill("校时扫描窗口","241");
    expect(screen.getByRole("button",{name:"执行原生出生时间校正扫描"}))
      .toHaveProperty("disabled",true);
    fill("校时扫描窗口","10");
    fireEvent.click(screen.getByRole("button",{name:"添加历史事件"}));
    expect(screen.getByRole("button",{name:"执行原生出生时间校正扫描"}))
      .toHaveProperty("disabled",true);
  });
});
