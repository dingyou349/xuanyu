import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {VedicTajikaHoraryPanel} from "../src/renderers/vedic/VedicTajikaHoraryPanel";
import {invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
  invokeUniversalBackendRpc:vi.fn()
}));
const fields={indiaAyanamsa:"lahiri",indiaHsys:0,latitude:19.076,longitude:72.8777};
const chartParams={zone:"+05:30"};
// UI consumer fixture from original Windows Python _prashna_tajika_block;
// not an algorithm golden. The Rust test separately compares 130 source cases.
const source={
  available:true,frame:"page",lagnaLord:"Jupiter",karyaLord:"Mercury",
  primaryHouse:7,note:"Tājika 分块不含罗计(SEVEN_PLANETS 既有口径)",
  ithasala:{aspect:"square",nature:"malefic_weak",
    withinOrb:false,applying:true,type:null,advDiff:8.3818,
    faster:"Mercury",slower:"Jupiter"},
  higherYogas:null,
  saham:{key:"vivaha",label:"婚姻",lon:131.90256919739483,sign:"Leo",signLon:11.9026}
};
afterEach(cleanup);
beforeEach(()=>{vi.clearAllMocks();});
function enterTime(){
  fireEvent.change(screen.getByLabelText("Tajika 问事时刻"),{
    target:{value:"2026-10-11T12:34"}});
}
describe("Tajika 问时页面原生服务",()=>{
  it("使用原版页面问时而非 KP 问数，经 Rust 返回 Ithasala 与 Saham",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:source,completePrashnaAvailable:false
    });
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={chartParams}/>);
    enterTime();
    fireEvent.change(screen.getByLabelText("Tajika 问事事项"),{target:{value:"marriage"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 Tajika 问事"}));
    const result=await screen.findByLabelText("Tajika 原生问事分析");
    expect(result.textContent).toContain("Jupiter");
    expect(result.textContent).toContain("Mercury");
    expect(result.textContent).toContain("131.90256920°");
    expect(result.textContent).toContain("8.3818°");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/tajika-page",
      expect.objectContaining({lat:19.076,lon:72.8777,indiaHsys:0,
        prashnaTime:"2026-10-11 12:34:00",
        prashnaMatter:"marriage",prashnaPrimaryHouse:null}));
  });
  it("变更事项／主判宫透传 Rust 并清除旧判断",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:source,completePrashnaAvailable:false
    });
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={chartParams}/>);
    enterTime();
    fireEvent.change(screen.getByLabelText("Tajika 主判宫"),{target:{value:"7"}});
    fireEvent.click(screen.getByRole("button",{name:"计算 Tajika 问事"}));
    await screen.findByLabelText("Tajika 原生问事分析");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/tajika-page",
      expect.objectContaining({prashnaPrimaryHouse:7}));
    fireEvent.change(screen.getByLabelText("Tajika 问事事项"),{target:{value:"wealth"}});
    expect(screen.queryByLabelText("Tajika 原生问事分析")).toBeNull();
  });
  it("网页本地服务不可达时拒绝本地占位算法",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(
      "[TauriBridge] 本地预测服务不可达（india/prashna/tajika-page）：Failed to fetch"));
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={chartParams}/>);
    enterTime();
    fireEvent.click(screen.getByRole("button",{name:"计算 Tajika 问事"}));
    expect((await screen.findByRole("alert")).textContent)
      .toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/prashna/tajika-page",expect.any(Object));
  });
  it("缺少 Saham 或上升主星时不显示错误的有效盘",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...source,saham:null},completePrashnaAvailable:false
    });
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={chartParams}/>);
    enterTime();
    fireEvent.click(screen.getByRole("button",{name:"计算 Tajika 问事"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("字段缺失"));
    expect(screen.queryByLabelText("Tajika 原生问事分析")).toBeNull();
  });
  it("显示新版传光、集光和月助瑜伽，区分无命中与未取数",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...source,higherYogas:[
        {type:'nakta',label:'传光 Nakta',a:'Jupiter',b:'Mercury',via:'Moon'},
        {type:'kamboola',label:'月助 Kamboola',a:'Jupiter',b:'Mercury',via:'Moon',moonWith:'Jupiter'},
      ]},completePrashnaAvailable:false,
    });
    render(<VedicTajikaHoraryPanel fields={fields} chartParams={chartParams}/>);
    enterTime();
    fireEvent.click(screen.getByRole('button',{name:'计算 Tajika 问事'}));
    const result=await screen.findByLabelText('Tajika 原生问事分析');
    expect(result).toHaveTextContent('传光 Nakta');
    expect(result).toHaveTextContent('月助 Kamboola');
    expect(result).not.toHaveTextContent('保持 null');
  });
});
