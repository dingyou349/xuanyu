import {afterEach, describe, expect, it, vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {ShuSuanBoard} from "../src/renderers/ShuSuanBoard";
import source from "../../rust/horosa-shusuan/test-data/shusuan-canping-source-oracle.json";

afterEach(cleanup);

describe("数算真实 Rust 计算消费边界",()=>{
  it("renders actual 星阙 oracle's full canping reading, not synthetic 2242/3242 example",()=>{
    const fixture=source.cases[4]!;
    const data=fixture.expected as any;
    const chart={kind:"canping",params:{date:"2003-11-28",time:"16:30:25",
      gender:fixture.request.gender==="女"?"female":"male"},
      result:{...data,nativePillars:{year:fixture.request.yearGz,
        month:"乙"+fixture.request.monthBranch,day:"丙"+fixture.request.dayBranch,
        hour:"丁"+fixture.request.hourBranch}}};
    render(<ShuSuanBoard chart={chart}/>);
    expect(screen.getByRole("main", {name:"邵子参评数盘面"})).toBeDefined();
    expect(screen.getAllByText(String(data.benming.verses.numShun)).length)
      .toBeGreaterThan(0);
    expect(screen.getAllByText(data.benming.verses.textShun).length)
      .toBeGreaterThan(0);
    expect(screen.getByText((_,node)=>node?.tagName==="STRONG" &&
      node.textContent===data.element+" · "+data.partName)).toBeDefined();
    expect(screen.queryByText("命带木火金相生，早岁文章显大名。衣冠楚楚朝天子，福禄丰盈享百春。")).toBeNull();
  });
  it("unsupported numerology cannot display fixed sample charts or verses after switching",()=>{
    const onSelectSchool=vi.fn();
    render(<ShuSuanBoard chart={{kind:"shaozi",params:{date:"2003-11-28"},
      result:{}}} onSelectSchool={onSelectSchool}/>);
    // 邵子神数今起挂载真实原生面板；未取数时只显示明确状态，绝不出现示例条文
    expect(screen.getByLabelText("邵子神数盘面")).toBeDefined();
    expect(screen.queryByText("花开棠棣各芬芳 兄弟五人不行 雁行排列召原反 造成早已有主张")).toBeNull();
    expect(screen.queryByText("4165")).toBeNull();
    const item=screen.getAllByText("铁板神数").find(el=>el.closest("button"));
    expect(item).toBeDefined();
    fireEvent.click(item!.closest("button")!);
    expect(onSelectSchool).toHaveBeenCalledWith("tieban");
    // 铁板框架层已本地实算（原版 184 例金标）；无四柱时面板显式未取数，仍不出示例条文
    expect(screen.getByLabelText("铁板神数框架层")).toBeDefined();
    // E14：ResultShell 工具条也会带「未取数」降级说明（无法组稿导出），故按集合断言而非唯一文本。
    expect(screen.getAllByText(/未取数/).length).toBeGreaterThan(0);
  });
  it("user's canping method and three luck-rule settings go through recalculate",async ()=>{
    const callback=vi.fn();
    const data=source.cases[0]!.expected as any;
    render(<ShuSuanBoard chart={{kind:"canping",params:{
      date:"2003-11-28",time:"16:30:25",gender:"male"},
      result:data}} onRecalculate={callback}/>);
    const method=screen.getByLabelText("取法");
    const rule=screen.getByLabelText("大运排法");
    expect(method).toBeDefined();
    expect(rule).toBeDefined();
    fireEvent.click(method);
    const methodOption = await screen.findByRole("option", { name: "古法（八字日支）" });
    fireEvent.pointerDown(methodOption, { pointerType: "mouse" });
    fireEvent.click(methodOption);
    await waitFor(() => expect(method).toHaveAttribute("aria-expanded", "false"));
    expect(callback).toHaveBeenLastCalledWith(expect.objectContaining({ technique:"canping", canpingMethod:"gu" }));
    for (const [label, value] of [
      ["命宫顺行 · 生日推起运", "mingGongQiyun"],
      ["命宫顺行 · 恒一岁起", "mingGongOne"],
      ["八字大运法（同源）", "baziStyle"],
    ]) {
      fireEvent.click(rule);
      const option = await screen.findByRole("option", { name: label });
      fireEvent.pointerDown(option, { pointerType: "mouse" });
      fireEvent.click(option);
      await waitFor(() => expect(rule).toHaveAttribute("aria-expanded", "false"));
      await waitFor(() => expect(rule).toHaveTextContent(label));
      expect(callback).toHaveBeenLastCalledWith(expect.objectContaining({
        technique:"canping",canpingMethod:"gu",dayunRule:value,
        options:expect.objectContaining({canpingMethod:"gu",dayunRule:value}),
      }));
      fireEvent.click(within(screen.getByRole("complementary",{name:"数算设置"})).getByRole("button",{name:"起盘"}));
      expect(callback).toHaveBeenLastCalledWith(expect.objectContaining({
        technique:"canping",canpingMethod:"gu",dayunRule:value,
        date:"2003-11-28"}));
    }
  });
});
