import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import natal from "../../rust/horosa-shusuan/test-data/shusuan-shaozi-natal-original-oracle.json";
import foundations from "../../rust/horosa-shusuan/test-data/shusuan-shaozi-foundations-original-oracle.json";
import staticSource from "../../rust/horosa-shusuan/test-data/shusuan-shaozi-natal-static-source.json";
const bridge=vi.hoisted(()=>({invokeChartRpc:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
  invokeChartRpc:bridge.invokeChartRpc
}));
import {ShaoziNativePanel} from "../src/renderers/shusuan/ShaoziNativePanel";
import {ShuSuanBoard} from "../src/renderers/ShuSuanBoard";

/**
 * 严禁造假：邵子神数面板只消费 shusuan/shaozi-natal 与 shusuan/shaozi-foundations
 * 的星阙原版 Rust 实算输出。金标 1201 组（含 100 组无本命四类的半盘）直接取自
 * rust/horosa-shusuan/test-data（由原版 JS 生成），未取数字段只显示「未取数」，绝不补造。
 */
const verses=staticSource.verses as Record<string,string>;
const verseText=(n:number|null|undefined):string|null=>
  n===null||n===undefined?null:(verses[String(n)]??null);
const CATEGORIES=["性情","祖业","财运","职业"] as const;
const buildVerses=(reading:any)=>Object.fromEntries(CATEGORIES.map(cat=>[cat,{
  num:reading?.benming?.[cat]?.num??null,
  text:verseText(reading?.benming?.[cat]?.num)
}]));
const natalEnvelope=(reading:unknown)=>({ResultCode:0,Result:{reading,
  verses:buildVerses(reading),completeShusuanReportAvailable:false}});
const foundationsEnvelope=(result:unknown)=>({ResultCode:0,Result:result,
  completeShusuanReportAvailable:false});
const FULL=natal.cases[0]!;
const HALF=natal.cases[4]!;
const MIX=natal.cases.find(c=>c.expected.benming&&
  (c.expected.benming as any)["祖业"]===null&&
  (c.expected.benming as any)["性情"]?.num)!;
const FOUND=foundations.cases[0]!;
const foundFor=(request:unknown)=>foundations.cases.find(
  c=>JSON.stringify(c.request)===JSON.stringify(request))!;
const defaultRpc=async(action:string)=>action==="shusuan/shaozi-natal"
  ? natalEnvelope(FULL.expected):foundationsEnvelope(FOUND.expected);
const draw=(request:unknown)=>render(
  <ShaoziNativePanel chart={{params:request,result:{}}}/>);
const clickCompute=()=>fireEvent.click(
  screen.getByRole("button",{name:"使用 Rust 原生计算邵子神数"}));
beforeEach(()=>{
  bridge.invokeChartRpc.mockImplementation(defaultRpc);
});
afterEach(()=>{cleanup();vi.resetAllMocks();});

describe("邵子神数原生面板 · 星阙原版实算接线",()=>{
  it("按 chart.params 原版入参调用两个原生 RPC，渲染基础盘/装卦/本命四类与条文",async()=>{
    draw(FULL.request as unknown);
    expect(screen.queryByLabelText("邵子神数五步基础盘")).toBeNull();
    clickCompute();
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    const actions=bridge.invokeChartRpc.mock.calls.map(c=>c[0]);
    expect(actions).toContain("shusuan/shaozi-natal");
    expect(actions).toContain("shusuan/shaozi-foundations");
    for(const call of bridge.invokeChartRpc.mock.calls){
      expect((call[1] as any).params).toEqual({pillars:["癸巳","戊午","乙巳","辛巳"],
        gender:"男",fatherAge:27,motherAge:26,lunarMonth:5,lunarDay:13,
        isLeapMonth:false,yuan:"zhong"});
    }
    const base=await screen.findByLabelText("邵子神数五步基础盘");
    expect(base.textContent).toContain("天风姤");
    expect(base.textContent).toContain("火雷噬嗑");
    expect(base.textContent).toContain("3534");
    expect(base.textContent).toContain("庚子");
    const dress=screen.getByLabelText("邵子神数本命装卦");
    expect(dress.textContent).toContain("父母");
    expect(dress.textContent).toContain("世");
    expect(dress.textContent).toContain("庚子");
    const four=screen.getByLabelText("邵子神数本命四类条文");
    for(const num of [4323,7872,8178,10378]){
      expect(four.textContent).toContain(String(num));
      expect(screen.getByText(verseText(num)!)).toBeDefined();
    }
    expect((screen.getByLabelText("邵子本命性情")).textContent)
      .toContain(verseText(4323)!);
  });
  it("原生本命返回结构不完整时明确拒绝，不显示任何结果区",async()=>{
    bridge.invokeChartRpc.mockImplementation(async(action:string)=>
      action==="shusuan/shaozi-natal"
        ? {ResultCode:0,Result:{reading:{...(FULL.expected as any),
            xianTian:{...(FULL.expected as any).xianTian,gua:null}},
            verses:buildVerses(FULL.expected),completeShusuanReportAvailable:false}}
        : foundationsEnvelope(FOUND.expected));
    draw(FULL.request as unknown);
    clickCompute();
    await waitFor(()=>expect(screen.getByRole("alert").textContent)
      .toContain("结构不完整"));
    expect(screen.queryByLabelText("邵子神数五步基础盘")).toBeNull();
    expect(screen.queryByLabelText("邵子神数本命装卦")).toBeNull();
    expect(screen.queryByLabelText("邵子神数本命四类条文")).toBeNull();
  });
  it("RPC 失败显示明确错误，不出现示意数据",async()=>{
    bridge.invokeChartRpc.mockRejectedValue(new Error("原生邵子神数计算未连接服务"));
    draw(FULL.request as unknown);
    clickCompute();
    await waitFor(()=>expect(screen.getByRole("alert").textContent)
      .toContain("原生邵子神数计算未连接服务"));
    expect(document.body.textContent).not.toContain("天风姤");
    expect(document.body.textContent).not.toContain("4323");
    expect(screen.queryByLabelText("邵子神数五步基础盘")).toBeNull();
  });
  it("网页环境不设 Tauri 硬门，仍经生产 chart_rpc 通道取邵子原生结果",async()=>{
    draw(FULL.request as unknown);
    expect(screen.queryByLabelText("邵子原生连接状态")).toBeNull();
    clickCompute();
    await waitFor(()=>expect(bridge.invokeChartRpc).toHaveBeenCalledTimes(2));
    expect(bridge.invokeChartRpc.mock.calls.map(c=>c[0]).sort())
      .toEqual(["shusuan/shaozi-foundations","shusuan/shaozi-natal"]);
    expect(await screen.findByLabelText("邵子神数五步基础盘")).toBeTruthy();
  });
  it("参数缺少原生入参时逐项显示未取数，按钮不可计算且绝不补造",()=>{
    draw({date:"2003-11-28",time:"16:30:25",gender:"male"});
    const status=screen.getByLabelText("邵子入参状态");
    expect(status.textContent).toContain("未取数");
    for(const label of ["年柱","月柱","日柱","时柱","父龄","母龄","农历月","农历日"]){
      expect(status.textContent).toContain(label);
    }
    expect((screen.getByLabelText("邵子性别") as HTMLSelectElement).value).toBe("男");
    const button=screen.getByRole("button",{name:"使用 Rust 原生计算邵子神数"});
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(bridge.invokeChartRpc).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("天风姤");
    expect(document.body.textContent).not.toContain("4323");
  });
  it("金标半盘（人命数未命中）只显示原生说明与未取数，不生成本命四类",async()=>{
    const found=foundFor(HALF.request);
    bridge.invokeChartRpc.mockImplementation(async(action:string)=>
      action==="shusuan/shaozi-natal"
        ? natalEnvelope(HALF.expected):foundationsEnvelope(found.expected));
    draw(HALF.request as unknown);
    clickCompute();
    const base=await screen.findByLabelText("邵子神数五步基础盘");
    expect(base.textContent).toContain("风雷益");
    expect(base.textContent).toContain("未取数");
    const four=screen.getByLabelText("邵子神数本命四类条文");
    expect(four.textContent).toContain("未取数");
    expect(screen.getByLabelText("邵子原生说明").textContent)
      .toContain("人命数不可得");
    expect(document.body.textContent).not.toContain("4323");
  });
  it("本命四类中缺失的类别显示未取数，其余类别照常呈现原版条文",async()=>{
    const found=foundFor(MIX.request);
    bridge.invokeChartRpc.mockImplementation(async(action:string)=>
      action==="shusuan/shaozi-natal"
        ? natalEnvelope(MIX.expected):foundationsEnvelope(found.expected));
    draw(MIX.request as unknown);
    clickCompute();
    const four=await screen.findByLabelText("邵子神数本命四类条文");
    expect(screen.getByLabelText("邵子本命祖业").textContent).toContain("未取数");
    expect(screen.getByLabelText("邵子本命性情").textContent).toContain("1363");
    expect(four.textContent).toContain("1268");
    expect(four.textContent).toContain("2688");
    expect(screen.getByText(verseText(1363)!)).toBeDefined();
  });
  it("ShuSuanBoard 主邵子消费通用主盘，正传 natal RPC 不混入主入口",()=>{
    render(<ShuSuanBoard chart={{kind:"shusuan",params:FULL.request,result:{shaozi:{tiaowenId:"2771",tiaowenText:"主邵子条文"}}}}/>);
    expect(screen.getByLabelText("邵子神数盘面")).toHaveTextContent("2771");
    expect(screen.queryByRole("button",{name:"使用 Rust 原生计算邵子神数"})).toBeNull();
    expect(bridge.invokeChartRpc).not.toHaveBeenCalled();
  });
});
