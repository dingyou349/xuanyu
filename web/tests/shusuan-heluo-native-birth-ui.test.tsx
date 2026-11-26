import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import golden from "./fixtures/heluo-native-auto-birth-original-ui.json";
import boundary from "./fixtures/heluo-lichun-boundary-original-ui.json";
import snapshot from "./fixtures/heluo-full-snapshot-original-ui.json";
import boundarySnapshots from "./fixtures/heluo-full-snapshot-boundary-original-ui.json";
import civil from "../../rust/horosa-shusuan/test-data/shusuan-heluo-lunar-civil-original-oracle.json";
import {chooseSelectOption} from "./helpers/select";
const bridge=vi.hoisted(()=>({
  invokeChartRpc:vi.fn(),
  copyToClipboard:vi.fn(async()=>true),
}));
vi.mock("../src/platform/tauriBridge",()=>({
  invokeChartRpc:bridge.invokeChartRpc,
  copyToClipboard:bridge.copyToClipboard,
}));
import {HeluoNativePeriodPanel} from "../src/renderers/shusuan/HeluoNativePeriodPanel";
import {ShuSuanBoard} from "../src/renderers/ShuSuanBoard";
const birth=golden.request;
const {fourPillars,...actual}=golden.expected;
const response={ResultCode:0,Result:{
  birth:{fourPillars,ganzhiYearBase:golden.sourceGanzhiYearBase,yearNaYin:golden.sourceYearNaYin,yearNaYinElement:golden.sourceYearNaYin.slice(-1),rawParts:{year:1990},apparentParts:{year:1990}},
  ...actual,originalFullSnapshot:snapshot.expected.base,completeShusuanReportAvailable:false,
}};
const chart={kind:"heluo",params:{date:birth.date,time:birth.time,zone:birth.zone,
   gender:"male",timeAlg:1,lateZiHourUseNextDay:0,after23NewDay:0},result:{}};
const draw=()=>render(<HeluoNativePeriodPanel chart={chart}
  dateStr={birth.date} timeStr={birth.time} gender="male" ziShuMode="pair"/>);
beforeEach(()=>{
  bridge.invokeChartRpc.mockImplementation(async(action:string,request:any)=>{
     if(action!=="shusuan/heluo-from-birth")throw Error("Wrong native action "+action);
     if(request.params.quHuaGong==="siFangBoOnly")
       throw Error("备用星阙金标不在 UI 本机 mock：必须请求真正的 Rust 化工重新计算");
     if(request.params.opts.liunianStep2!=="ying"
       ||request.params.opts.huangdiOffset!==2697)
       throw Error("完整星阙报告参数已修改：必须请求原生 Rust 重新计算");
     const params=request.params;
     if(params.after23NewDay!==0||params.timeAlg!==1)throw Error("需要按新设置重新计算，测试未伪造金标");
     const srcCivil=civil.cases.find(x=>x.date===params.inspectionDate);
     if(!srcCivil)throw Error(" lunar-javascript 源样本不含此公历日期："+params.inspectionDate);
     return {...response,Result:{...response.Result,
       lunarInspection:{...srcCivil.expected,zone:params.zone,
         source:"native original lunar-javascript 1.7.7"}}};
  });
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("河洛原生出生时刻自动四柱",()=>{
  it("derives the full four pillars and real selected original verses from existing UI, no manual input",async()=>{
    draw();
    expect(screen.getByRole("combobox",{name:"四柱来源"})).toHaveTextContent("按出生时刻自动起四柱");
    expect(screen.getByLabelText("出生时区 UTC 偏移")).toHaveProperty("value","+08:00");
    expect(screen.getByRole("button",{name:"使用 Rust 原生排盘"}).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/heluo-from-birth",{
      params:expect.objectContaining({date:"1990-05-18",time:"23:30:00",zone:"+08:00",
        gender:1,timeAlg:1,after23NewDay:0,lateZiHourUseNextDay:0,
        period:{segmentIndex:0,yearIndex:0,month:1,day:1},
        opts:expect.objectContaining({ziShuMode:"pair",jiGongMode:"manualSanYuan"})})
    });
    await waitFor(()=>expect(screen.getByLabelText("原生自动四柱")).toBeDefined());
    for(const gz of Object.values(fourPillars))expect(screen.getAllByText(gz).length).toBeGreaterThan(0);
    expect(screen.getByText("干支年起运基准（立春交节）")).toBeDefined();
    expect(screen.getByText(golden.sourceGanzhiYearBase+"年")).toBeDefined();
    expect(screen.getByText(golden.sourceYearNaYin)).toBeDefined();
    expect(screen.getByText(golden.expected.texts.day.yao.yaoci,{exact:false})).toBeDefined();
  });
  for(const row of boundary.cases){
    it("renders original 立春 precise annual anchor "+row.baziOracleIndex,async()=>{
      const expected=row.expected;
      const actual={ResultCode:0,Result:{
        birth:{fourPillars:expected.fourPillars,ganzhiYearBase:expected.sourceGanzhiYearBase,
          yearNaYin:expected.sourceYearNaYin,yearNaYinElement:expected.sourceYearNaYin.slice(-1),
          rawParts:{year:2026},apparentParts:{year:2026}},
        reading:expected.reading,daYun:expected.daYun,selected:expected.selected,
        texts:expected.texts,solarTerm:expected.solarTerm,
        judgement:expected.judgement,analysisStatus:expected.analysisStatus,
        lunarInspection:expected.lunarInspection,
        originalFullSnapshot:boundarySnapshots.find(c=>c.baziOracleIndex===row.baziOracleIndex)?.expected.base,
        completeShusuanReportAvailable:false,
      }};
      bridge.invokeChartRpc.mockResolvedValueOnce(actual);
      const chartAtBoundary={kind:"heluo",params:{
        date:row.request.date,time:row.request.time,zone:row.request.zone,
        gender:"male",timeAlg:1,after23NewDay:0,lateZiHourUseNextDay:1},result:{}};
      render(<HeluoNativePeriodPanel chart={chartAtBoundary}
        dateStr={row.request.date} timeStr={row.request.time}
        gender="male" ziShuMode="pair"/>);
      fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
      const b=await screen.findByLabelText("原生自动四柱");
      expect(b.textContent).toContain("干支年起运基准（立春交节）");
      expect(b.textContent).toContain(String(expected.sourceGanzhiYearBase)+"年");
      expect(b.textContent).toContain(expected.sourceYearNaYin);
      expect(screen.getByRole("combobox",{name:"流年"})).toHaveTextContent(
        `${expected.daYun.all[0].ageStart}虚岁 · ${expected.daYun.all[0].yearStart}年`);
      expect(screen.getByLabelText("原生真实农历日期").textContent).toContain(
        expected.lunarInspection.lunarDayText);
      expect(bridge.invokeChartRpc).toHaveBeenCalledWith("shusuan/heluo-from-birth",{
        params:expect.objectContaining({date:row.request.date,time:row.request.time,
          zone:row.request.zone,period:{segmentIndex:0,yearIndex:0,month:1,day:1}})
      });
    });
  }
  it("shows and copies complete original StarQue source snapshot with entire lifetime",async()=>{
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    const full=await screen.findByLabelText("河洛完整命运报告");
    expect(full.textContent).toContain("[起命]");
    expect(full.textContent).toContain("[命运篇]");
    expect(full.textContent).toContain("[起卦详情]");
    expect(full.textContent).toContain("[流年·岁运]");
    expect(full.textContent).toContain("[断验]");
    expect(full.textContent).toContain(snapshot.expected.base);
    expect(snapshot.expected.base).toContain(
      "五命："+golden.expected.fourPillars.year+"生人・"+golden.sourceYearNaYin);
    fireEvent.click(screen.getByRole("button",{name:"复制完整报告"}));
    await waitFor(()=>expect(bridge.copyToClipboard).toHaveBeenCalledWith(snapshot.expected.base));
    expect(bridge.copyToClipboard).toHaveBeenCalledTimes(1);
  });
  it("cannot pass missing or shortened report as complete StarQue snapshot",async()=>{
    bridge.invokeChartRpc.mockResolvedValueOnce({...response,Result:{
      ...response.Result,originalFullSnapshot:"[起命]\n[断验]",
    }});
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("返回结构不完整"));
    expect(screen.queryByRole("button",{name:"复制完整报告"})).toBeNull();
    expect(bridge.copyToClipboard).not.toHaveBeenCalled();
  });
  it("forwards both original annual keys and real Huangdi epoch into native full report",async()=>{
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await screen.findByRole("button",{name:"复制完整报告"});
    chooseSelectOption("流年变爻法","逐爻法");
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    expect(bridge.invokeChartRpc.mock.calls[1]![1].params.opts)
      .toEqual(expect.objectContaining({
        liuNianStep2:"sequential",liunianStep2:"sequential",huangdiOffset:2697}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("必须请求原生 Rust 重新计算"));
    fireEvent.change(screen.getByLabelText("黄帝纪年偏移"),
      {target:{value:"2701"}});
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(3));
    expect(bridge.invokeChartRpc.mock.calls[2]![1].params.opts)
      .toEqual(expect.objectContaining({
        liuNianStep2:"sequential",liunianStep2:"sequential",huangdiOffset:2701}));
  });
  it("refuses a stale birth-year NaYin unrelated to the true original judgement",async()=>{
    bridge.invokeChartRpc.mockResolvedValueOnce({...response,Result:{
      ...response.Result,birth:{...response.Result.birth,yearNaYin:"天河水",yearNaYinElement:"水"},
    }});
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("返回结构不完整"));
    expect(screen.queryByLabelText("河洛完整命运报告")).toBeNull();
  });
  it("renders original source solar term and 11-field judgement without a second page",async()=>{
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    const section=await screen.findByLabelText("节气化工与河洛命运判断");
    const text=section.textContent||"";
    expect(text).toContain(golden.expected.solarTerm!.term);
    expect(text).toContain(golden.expected.solarTerm!.houLabel);
    expect(text).toContain(golden.expected.solarTerm!.hg.join("、"));
    expect(text).toContain(golden.expected.judgement!.extras.jianDuan);
    expect(screen.getByText(/年纳音居本位：/)).toBeDefined();
    expect(text).toContain(golden.expected.judgement!.mingGe.jiGe);
    expect(text).toContain("十吉判据");
    expect(screen.getByText(/河洛流日固定为五卦各六日/)).toBeDefined();
  });
  it("changing source 化工 schools invokes real Rust recalculation rather than old JS cache",async()=>{
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await screen.findByLabelText("节气化工与河洛命运判断");
    chooseSelectOption("节气取化工法","四方卦不取土用");
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    expect(bridge.invokeChartRpc.mock.calls[1]![1].params.quHuaGong).toBe("siFangBoOnly");
    expect(screen.queryByLabelText("节气化工与河洛命运判断")).toBeNull();
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("必须请求真正的 Rust 化工重新计算"));
  });
  it("rejects fake complete native judgement response in automatic birth mode",async()=>{
    bridge.invokeChartRpc.mockResolvedValueOnce({...response,Result:{
       ...response.Result,analysisStatus:"verified",solarTerm:null,judgement:null,
    }});
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("返回结构不完整"));
    expect(screen.queryByLabelText("节气化工与河洛命运判断")).toBeNull();
  });
  it("renders true lunar leap month and 29-day small month independently of schematic Helo days",async()=>{
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    const calendar=await screen.findByLabelText("原生真实农历日期");
    expect(calendar.textContent).toContain("农历");
    expect(screen.getByLabelText("查询公历日期")).toHaveProperty("value",birth.date);
    expect(screen.getByText(/不会自动修改河洛的十二地支流月/)).toBeDefined();
    fireEvent.change(screen.getByLabelText("查询公历日期"),{target:{value:"2023-03-22"}});
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    const secondParams=bridge.invokeChartRpc.mock.calls[1]![1].params;
    expect(secondParams.inspectionDate).toBe("2023-03-22");
    expect(secondParams.period).toEqual({segmentIndex:0,yearIndex:0,month:1,day:1});
    const updated=await screen.findByLabelText("原生真实农历日期");
    await waitFor(()=>expect(updated.textContent).toContain("小月（29日）"));
    expect(updated.textContent).toContain("闰");
    expect(updated.textContent).toContain("初一");
    expect(screen.getByRole("combobox",{name:"流日"})).toHaveTextContent("第1日");
    expect(screen.getByText(golden.expected.texts.day.yao.yaoci,{exact:false})).toBeDefined();
  });
  it("real civil month transition never remaps HeLuo original selected month/day",async()=>{
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await screen.findByLabelText("原生真实农历日期");
    fireEvent.change(screen.getByLabelText("查询公历日期"),{target:{value:"2023-04-19"}});
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    await waitFor(()=>expect(screen.getByLabelText("原生真实农历日期").textContent).toContain("2023-04-19"));
    const before=screen.getByLabelText("原生真实农历日期").textContent;
    fireEvent.change(screen.getByLabelText("查询公历日期"),{target:{value:"2023-04-20"}});
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(3));
    await waitFor(()=>expect(screen.getByLabelText("原生真实农历日期").textContent).toContain("2023-04-20"));
    expect(screen.getByLabelText("原生真实农历日期").textContent).not.toBe(before);
    expect(bridge.invokeChartRpc.mock.calls[2]![1].params.period).toEqual(
      bridge.invokeChartRpc.mock.calls[1]![1].params.period);
  });
  it("rejects fake successful native birth when real calendar fields are missing",async()=>{
    bridge.invokeChartRpc.mockResolvedValueOnce({...response,Result:{
      ...response.Result,lunarInspection:null,
    }});
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("返回结构不完整"));
    expect(screen.queryByLabelText("原生真实农历日期")).toBeNull();
  });
  it("late Zi/day-boundary option flows to native and rejects stale incompatible golden",async()=>{
    draw();fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await waitFor(()=>expect(screen.getByLabelText("原生自动四柱")).toBeDefined());
    chooseSelectOption("子时换日","23点子初换日");
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    expect(bridge.invokeChartRpc.mock.calls[1]![1].params.after23NewDay).toBe(1);
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("需要按新设置重新计算"));
    expect(screen.queryByLabelText("原生自动四柱")).toBeNull();
    chooseSelectOption("晚子时起干","按次日日干起时");
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(3));
    expect(bridge.invokeChartRpc.mock.calls[2]![1].params.lateZiHourUseNextDay).toBe(1);
  });
  it("true solar time cannot silently run without longitude, then forwards actual coordinate",async()=>{
    draw();
    chooseSelectOption("出生时间取法","真太阳时");
    expect(screen.getByRole("button",{name:"使用 Rust 原生排盘"}).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(/真太阳时和平太阳时还需要出生经度/)).toBeDefined();
    fireEvent.change(screen.getByLabelText("出生经度"),{target:{value:"118.45"}});
    expect(screen.getByRole("button",{name:"使用 Rust 原生排盘"}).hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button",{name:"使用 Rust 原生排盘"}));
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    expect(bridge.invokeChartRpc.mock.calls[0]![1].params).toEqual(
      expect.objectContaining({timeAlg:0,lon:118.45}));
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("需要按新设置重新计算"));
  });
  it("from original nine-technique page opens auto birth panel without second route",()=>{
    render(<ShuSuanBoard chart={chart}/>);
    expect(screen.getByLabelText("河洛理数原生选运")).toBeDefined();
    expect(screen.getByRole("combobox",{name:"四柱来源"})).toHaveTextContent("按出生时刻自动起四柱");
    expect(screen.getByLabelText("出生时区 UTC 偏移")).toHaveProperty("value","+08:00");
    expect(screen.getByRole("navigation",{name:"数算技法导航"})).toBeDefined();
  });
  it("web environment keeps the production chart_rpc path instead of a Tauri hard gate",async()=>{
    draw();
    const button=screen.getByRole("button",{name:"使用 Rust 原生排盘"});
    expect(button.hasAttribute("disabled")).toBe(false);
    fireEvent.click(button);
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(1));
    expect(bridge.invokeChartRpc.mock.calls[0]![0]).toBe("shusuan/heluo-from-birth");
  });
});
