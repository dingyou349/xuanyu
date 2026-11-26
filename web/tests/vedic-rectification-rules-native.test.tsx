import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {VedicRectificationRulesPanel} from "../src/renderers/vedic/VedicRectificationRulesPanel";
import {invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
  invokeUniversalBackendRpc:vi.fn()
}));
beforeEach(()=>{vi.clearAllMocks();});
afterEach(cleanup);
function fill(el:string,value:string){
  fireEvent.change(screen.getByLabelText(el),{target:{value}});
}
function run(){fireEvent.click(screen.getByRole("button",{name:"计算校时判据"}));}
function mode(k:string){fill("校时判据模式",k);}
describe("原生印度出生时间校正判据（非完整扫描器）",()=>{
  it("实际向 Rust 传跨 360° 的上升采样和秒数，显示建议步长",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,completeRectificationAvailable:false,
      Result:{maxLagnaDeltaDeg:1.2,narrowestSubDeg:0.6667,
        adequate:false,stepSeconds:120,suggestedStepSeconds:66}
    });
    render(<VedicRectificationRulesPanel/>);
    fill("上升黄经序列","359.5,0.7,1.9");
    fill("采样间隔秒","120");run();
    const output=await screen.findByLabelText("校时判据 Rust 结果");
    expect(output.textContent).toContain("可能跳过 KP 子主区间");
    expect(output.textContent).toContain("66 秒");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/rectification/rule",expect.objectContaining({
        method:"resolution_diagnostics",lagnaLons:[359.5,0.7,1.9],stepSeconds:120,
        // 网页代理只转交 payload.params，必须含同一组参数与 method。
        params:expect.objectContaining({
          method:"resolution_diagnostics",lagnaLons:[359.5,0.7,1.9],stepSeconds:120
        })
      }));
  });
  it("Pranapada 第三宫中性不是吉或疑，null 月亮不假设位置",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,completeRectificationAvailable:false,
      Result:{overall:"neutral",score:0,
        fromLagna:{ref:"lagna",house:3,verdict:"neutral"},
        fromMoon:{ref:"moon",house:null,verdict:"unknown"},neutralNote:"第 3 宫"}
    });
    render(<VedicRectificationRulesPanel/>);
    mode("pranapada_verdict");fill("Pranapada 黄经","60");
    fill("Pranapada 参考上升","0");
    run();
    expect((await screen.findByLabelText("校时判据 Rust 结果")).textContent)
      .toContain("综合：neutral");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/rectification/rule",expect.objectContaining({
        method:"pranapada_verdict",pp:60,lagna:0,moon:null,
        params:expect.objectContaining({
          method:"pranapada_verdict",pp:60,lagna:0,moon:null
        })
      }));
  });
  it("候选 KP RP 自动自指剔除，变更原始判据清理旧报告",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,completeRectificationAvailable:false,
      Result:{rpSource:"candidate",rpCompared:["Rahu"],rpSelfExcluded:["Mars"],
        hits:{},score:0,maxScore:6}
    });
    render(<VedicRectificationRulesPanel/>);
    mode("rp_hit_score");
    fill("RP signLord","Mars");fill("RP starLord","Venus");
    fill("RP subLord","Saturn");fill("RP 参照主星","Mars,Rahu");
    fill("RP 来源","candidate");run();
    expect((await screen.findByLabelText("校时判据 Rust 结果")).textContent)
      .toContain("评分：0 / 6");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/rectification/rule",expect.objectContaining({
        method:"rp_hit_score",rpSource:"candidate",
        candidateLords:{signLord:"Mars",starLord:"Venus",subLord:"Saturn"},
        rpSet:["Mars","Rahu"],
        params:expect.objectContaining({
          method:"rp_hit_score",rpSource:"candidate",
          candidateLords:{signLord:"Mars",starLord:"Venus",subLord:"Saturn"},
          rpSet:["Mars","Rahu"]
        })
      }));
    fill("RP 参照主星","Mars,Venus");
    expect(screen.queryByLabelText("校时判据 Rust 结果")).toBeNull();
  });
  it("Ishta 日出前分钟必按原版数算，不使用静态示例",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,completeRectificationAvailable:false,
      Result:{totalMinutes:-25,ghati:-1,pala:-2.5,beforeSunrise:true}
    });
    render(<VedicRectificationRulesPanel/>);
    mode("ishta_kaal");fill("日出分钟距","-25");run();
    expect((await screen.findByLabelText("校时判据 Rust 结果")).textContent)
      .toContain("日出之前");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/rule",
      expect.objectContaining({method:"ishta_kaal",minutes:-25,
        params:expect.objectContaining({method:"ishta_kaal",minutes:-25})}));
  });
  it("网页本地服务不可达或响应伪造完成不得显示校时成功",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(
      "[TauriBridge] 本地预测服务不可达（india/rectification/rule）：Failed to fetch"));
    render(<VedicRectificationRulesPanel/>);
    fill("上升黄经序列","359,1");run();
    expect((await screen.findByRole("alert")).textContent)
      .toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/rectification/rule",
      expect.objectContaining({method:"resolution_diagnostics"}));
  });
  it("关键算法响应缺字段必须拒绝显示完整判据",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,completeRectificationAvailable:true,
      Result:{adequate:true,maxLagnaDeltaDeg:0.2,suggestedStepSeconds:60}
    });
    render(<VedicRectificationRulesPanel/>);
    fill("上升黄经序列","0,0.5");run();
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("字段缺失"));
    expect(screen.queryByLabelText("校时判据 Rust 结果")).toBeNull();
  });
});
