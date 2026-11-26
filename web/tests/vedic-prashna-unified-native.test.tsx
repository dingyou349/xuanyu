import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {VedicUnifiedPrashnaPanel} from "../src/renderers/vedic/VedicUnifiedPrashnaPanel";
import {invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
  invokeUniversalBackendRpc:vi.fn()
}));
const fields={date:"1987/9/4",time:"23:48:51",latitude:19.076,longitude:72.8777,
  indiaAyanamsa:"lahiri",hsys:0};
const params={zone:"+05:30"};
// UI test shape stub only; 406 real Python source cases live in Rust test.
const expected={available:true,questionTime:"2026-10-11 12:34:00",matter:"marriage",
  schools:["kp","parashari","tajika"],
  kp:{available:true,number:127,judgement:{verdict:"favorable"},
    timingWindows:[{lord:"Mars",start:"2026-10-11 12:34",end:"2026-10-12 13:00",score:2.5}]},
  parashari:{available:true,lagna:{sign:"Sagittarius",signLabel:"射手"},
    moon:{nakshatra:{name:"Chitra"},tithi:{name:"Pratipada"}},
    taraBala:{label:"危宿"},chandraBala:{house:7}},
  tajika:{available:true,lagnaLord:"Jupiter",karyaLord:"Mercury",
    ithasala:{type:"Ithasala",aspect:"trine"},
    saham:{key:"vivaha",lon:121.12}}
};
beforeEach(()=>{vi.clearAllMocks();});
afterEach(cleanup);
function enter(){fireEvent.change(screen.getByLabelText("Prashna 冻结问事时刻"),
  {target:{value:"2026-10-11T12:34"}});}
function submit(){fireEvent.click(screen.getByRole("button",{name:"计算统一 Prashna"}));}
describe("Unified three-school original Prashna RPC consumer",()=>{
  it("统一问事传递参考端的宫始定法和主判宫",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:expected,completePrashnaAvailable:true
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enter();
    fireEvent.change(screen.getByLabelText("Prashna 宫始定法"),
      {target:{value:"time_placidus"}});
    fireEvent.change(screen.getByLabelText("Prashna 主判宫"),
      {target:{value:"9"}});
    submit();
    await screen.findByLabelText("Prashna 三流派原生结果");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full",
      expect.objectContaining({prashnaCuspMode:"time_placidus",prashnaPrimaryHouse:9}));
  });
  it("主判宫允许留空，但不允许越界",()=>{
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enter();
    const primary=screen.getByLabelText("Prashna 主判宫");
    fireEvent.change(primary,{target:{value:"13"}});
    expect(screen.getByRole("button",{name:"计算统一 Prashna"})).toBeDisabled();
    fireEvent.change(primary,{target:{value:""}});
    expect(screen.getByRole("button",{name:"计算统一 Prashna"})).toBeEnabled();
  });
  it("清空保存的主判宫时使用事项默认宫",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:expected,completePrashnaAvailable:true
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={{...params,prashnaPrimaryHouse:9}}/>);
    enter();
    fireEvent.change(screen.getByLabelText("Prashna 主判宫"),{target:{value:""}});
    submit();
    await screen.findByLabelText("Prashna 三流派原生结果");
    const fullCall=vi.mocked(invokeUniversalBackendRpc).mock.calls.find(call=>call[0]==="india/prashna/full");
    expect(fullCall?.[1]).not.toHaveProperty("prashnaPrimaryHouse");
  });
  it("计算期间更改宫始定法不会显示旧结果",async()=>{
    let resolve!:(value:any)=>void;
    vi.mocked(invokeUniversalBackendRpc).mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enter();submit();
    fireEvent.change(screen.getByLabelText("Prashna 宫始定法"),
      {target:{value:"time_placidus"}});
    await act(async()=>resolve({ResultCode:0,Result:expected,completePrashnaAvailable:true}));
    expect(screen.queryByLabelText("Prashna 三流派原生结果")).toBeNull();
    expect(screen.getByRole("button",{name:"计算统一 Prashna"})).toBeEnabled();
  });
  it("冻结一次问时组合三个流派及实际本命出生参数",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:expected,completePrashnaAvailable:true
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enter();
    fireEvent.change(screen.getByLabelText("Prashna 事项"),
      {target:{value:"marriage"}});
    submit();
    const result=await screen.findByLabelText("Prashna 三流派原生结果");
    expect(result.textContent).toContain("危宿");
    expect(result.textContent).toContain("Ithasala");
    expect(result.textContent).toContain("候选应期：1 项");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full",
      expect.objectContaining({prashnaTime:"2026-10-11 12:34:00",
        prashnaNumber:127,prashnaSchools:"kp,parashari,tajika",
        prashnaMatter:"marriage",date:"1987/9/4",lon:72.8777}));
  });
  it("可以只选择 Tajika；流派切换清除旧结果",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...expected,schools:["tajika"],kp:undefined,parashari:undefined},
      completePrashnaAvailable:true
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enter();
    fireEvent.click(screen.getByText("KP 问数", { selector: "label" }));
    expect(screen.getByRole("checkbox", { name: "KP 问数" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Parāśarī 问时" }));
    submit();
    await screen.findByLabelText("Prashna 三流派原生结果");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full",
      expect.objectContaining({prashnaSchools:"tajika"}));
    fireEvent.click(screen.getByRole("checkbox", { name: "KP 问数" }));
    expect(screen.queryByLabelText("Prashna 三流派原生结果")).toBeNull();
  });
  it("缺本命时传显式 null，防止借问时月亮构造 Tara",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...expected,parashari:{...expected.parashari,
        taraBala:null,chandraBala:null}},completePrashnaAvailable:true
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enter();
    fireEvent.click(screen.getByLabelText("Prashna 使用真实本命盘"));
    submit();
    const result=await screen.findByLabelText("Prashna 三流派原生结果");
    expect(result.textContent).toContain("无本命月亮／不可用");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full",
      expect.objectContaining({natal:null}));
  });
  it("网页环境同样经统一 RPC 取数（不因非 Tauri 提前拒绝）",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:expected,completePrashnaAvailable:true
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enter();submit();
    await screen.findByLabelText("Prashna 三流派原生结果");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("india/prashna/full",
      expect.objectContaining({prashnaSchools:"kp,parashari,tajika"}));
  });
  it("统一响应缺一流派时拒绝显示完整结果",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...expected,tajika:undefined},completePrashnaAvailable:true
    });
    render(<VedicUnifiedPrashnaPanel fields={fields} chartParams={params}/>);
    enter();submit();
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("缺少必要字段"));
    expect(screen.queryByLabelText("Prashna 三流派原生结果")).toBeNull();
  });
});
