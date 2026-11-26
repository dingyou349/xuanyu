import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {VedicParashariHoraryPanel} from "../src/renderers/vedic/VedicParashariHoraryPanel";
import {invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
  invokeUniversalBackendRpc:vi.fn()
}));
const fields={indiaAyanamsa:"lahiri",hsys:0,date:"1987/9/4",
  time:"23:48:51",latitude:19.076,longitude:72.8777};
const chartParams={zone:"+05:30"};
// UI shape-only example; the independently executed Python service
// oracle is checked by 131 complete Rust JSON comparison cases.
const valid={
  available:true,frame:"page",lagna:{sign:"Sagittarius",signLabel:"射手",lon:255.4421281641854},
  moon:{nakshatra:{index:14,name:"Chitra",label:"亢",lord:"Mars",pada:3},
    tithi:{name:"Pratipada",index:1,paksha:"Shukla",progress:0.63},paksha:null},
  yogas:[],
  arudha:{lagnaSign:"Sagittarius",
    houseArudhas:Array.from({length:12},(_,i)=>({
      house:i+1,label:"A"+(i+1),sign:"Aquarius"
    }))},
  supplementaryLagnas:{
    chandraLagna:{sign:"Libra",signLabel:"天秤"},
    paakaLagna:{sign:"Cancer",signLabel:"巨蟹"},
    karakamsa:{sign:"Pisces",signLabel:"双鱼"},
    swamsa:{sign:"Pisces",signLabel:"双鱼"},
    induLagna:{sign:"Scorpio",signLabel:"天蝎"},
    varnadaLagna:{sign:"Aquarius",signLabel:"水瓶"}
  },
  taraBala:{count:21,taraNumber:3,key:"vipat",name:"Vipat",label:"危宿",quality:"bad"},
  chandraBala:{house:10,good:true}
};
afterEach(cleanup);
beforeEach(()=>{vi.clearAllMocks();});
function freeze(){
  fireEvent.change(screen.getByLabelText("Parashari 问事时刻"),{
    target:{value:"2026-10-11T12:34"}});
}
describe("Parashari 原生问时 Panchanga、Arudha 和本命月亮",()=>{
  it("显示本命月亮关联、12 宫 Arudha 和特殊 Lagna，向 Rust 传出生日期",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:valid,completePrashnaAvailable:false
    });
    render(<VedicParashariHoraryPanel fields={fields} chartParams={chartParams}/>);
    freeze();
    fireEvent.click(screen.getByRole("button",{name:"计算 Parashari 问事"}));
    const result=await screen.findByLabelText("Parashari 原生问事分析");
    expect(result.textContent).toContain("Chitra");
    expect(result.textContent).toContain("Vipat");
    expect(result.textContent).toContain("Chandra");
    expect(result.textContent).toContain("天秤");
    expect(result.textContent).toContain("A12");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/prashna/parashari-page",expect.objectContaining({
        date:"1987/9/4",time:"23:48:51",lat:19.076,lon:72.8777,
        prashnaTime:"2026-10-11 12:34:00",withNatalMoon:true
      }));
  });
  it("关闭本命月亮参照时重算不复用旧本命 Tara",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:valid,completePrashnaAvailable:false
    });
    render(<VedicParashariHoraryPanel fields={fields} chartParams={chartParams}/>);
    freeze();
    fireEvent.click(screen.getByRole("button",{name:"计算 Parashari 问事"}));
    await screen.findByLabelText("Parashari 原生问事分析");
    fireEvent.click(screen.getByLabelText("Parashari 包含本命月亮"));
    expect(screen.queryByLabelText("Parashari 原生问事分析")).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"计算 Parashari 问事"}));
    await screen.findByLabelText("Parashari 原生问事分析");
    expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith(
      "india/prashna/parashari-page",expect.objectContaining({withNatalMoon:false}));
  });
  it("没有本命月亮时明确显示两个 null，而不生成假的 Tara",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...valid,taraBala:null,chandraBala:null},
      completePrashnaAvailable:false
    });
    render(<VedicParashariHoraryPanel fields={fields} chartParams={chartParams}/>);
    freeze();
    fireEvent.click(screen.getByRole("button",{name:"计算 Parashari 问事"}));
    const result=await screen.findByLabelText("Parashari 原生问事分析");
    expect(result.textContent).toContain("本命月亮未提供或无法计算");
  });
  it("关键宫位字段缺失时拒绝展示，避免示例盘冒充原版",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...valid,arudha:null},completePrashnaAvailable:false
    });
    render(<VedicParashariHoraryPanel fields={fields} chartParams={chartParams}/>);
    freeze();
    fireEvent.click(screen.getByRole("button",{name:"计算 Parashari 问事"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("字段缺失"));
    expect(screen.queryByLabelText("Parashari 原生问事分析")).toBeNull();
  });
  it("网页本地服务不可达时不得回退静态内置盘",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(
      "[TauriBridge] 本地预测服务不可达（india/prashna/parashari-page）：Failed to fetch"));
    render(<VedicParashariHoraryPanel fields={fields} chartParams={chartParams}/>);
    freeze();
    fireEvent.click(screen.getByRole("button",{name:"计算 Parashari 问事"}));
    expect((await screen.findByRole("alert")).textContent)
      .toContain("本地预测服务不可达");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
      "india/prashna/parashari-page",expect.any(Object));
  });
});
