import { chooseSelectOption } from "./helpers/select";
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { invoke, recalc, openMulti, native } = vi.hoisted(() => ({ invoke: vi.fn(), recalc: vi.fn(), openMulti: vi.fn(), native: vi.fn() }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: invoke }));
vi.mock("../src/ai/original/astro/derivedAstroSnapshot", () => ({ saveDerivedAstroSnapshot: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: native, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false }));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: ({ settings, showToolbar, showLegend }: any) => <div aria-label="分盘轮盘" data-aspects={JSON.stringify(settings.referenceAspects.enabled)} data-toolbar={String(showToolbar)} data-legend={String(showLegend)}>{settings.wheelStyle}/{settings.ringStyle}/{String(settings.showAspectLines)}</div> }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: () => <div>分盘信息页</div> }));
vi.mock("../src/components/CityPickerModal", () => ({ CityPickerModal: ({ onConfirm }: any) => <div role="dialog" aria-label="地点选择"><button onClick={() => onConfirm({latitude:51.5,longitude:-0.12,zone:"+00:00",fullName:"伦敦"})}>选择伦敦</button></div> }));
import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";
import { AuxiliaryDerivedSidebar } from "../src/renderers/auxiliary/AuxiliaryDerivedSidebar";
import { __resetClassicalGlobalsCacheForTest } from "../src/renderers/astroClassical/classicalChartGlobals.js";

const params = { date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,lat:30,lon:120,hsys:1,zodiacal:0,gender:"male" };
const chart = {kind:"astrology",name:"测试盘",params,result:{chart:{objects:[{id:"Sun",lon:280}],houses:[{id:"House1",lon:0}]}}} as any;
function Harness({variant="thirteen"}: {variant?:string}) {
  const [source, setSource] = useState(chart);
  return <AuxiliaryChartBoard chart={source} variant={variant} onOpenMulti={openMulti} onRecalculate={(next: any) => { recalc(next); setSource({...source,params:next}); }} />;
}
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.unstubAllGlobals(); });
beforeEach(() => {
  __resetClassicalGlobalsCacheForTest();
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  invoke.mockImplementation(async (_endpoint, payload) => ({chart:{chart:{objects:[{id:"Sun",lon:1}],houses:[{id:"House1",lon:0}]},params:payload.params}}));
});

describe("十三与十二分盘参考工作台", () => {
  it("自定流派的切换提示可取消，确认后才应用", async () => {
    render(<AuxiliaryDerivedSidebar params={{ ...params, termsVariant: 3 }} onApply={recalc} />);
    const trigger = screen.getByRole("combobox", { name: "分盘流派预设" });
    expect(trigger).toHaveTextContent("自定"); recalc.mockClear();
    chooseSelectOption("分盘流派预设", "Ptolemy");
    const dialog = await screen.findByRole("dialog", { name: "切换流派" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "切换流派" })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus(); expect(recalc).not.toHaveBeenCalled();
    chooseSelectOption("分盘流派预设", "Ptolemy");
    fireEvent.click(await screen.findByRole("button", { name: "继续切换" }));
    await waitFor(() => expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({ hsys: 9, termsVariant: 1 })));
  });

  it("各已访问分盘保留自己的折叠状态，重新挂载时恢复最近保存的状态", async () => {
    const view = render(<Harness variant="thirteen" />);
    await screen.findByLabelText("分盘轮盘");
    const style = screen.getByRole("button", { name: "星盘样式" });
    expect(style).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(style);
    expect(style).toHaveAttribute("aria-expanded", "false");

    view.rerender(<Harness variant="twelve" />);
    await waitFor(() => expect(invoke.mock.calls.some(([, request]) => request.method === "chart12")).toBe(true));
    const twelveStyle = screen.getByRole("button", { name: "星盘样式" });
    expect(twelveStyle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(twelveStyle);
    expect(twelveStyle).toHaveAttribute("aria-expanded", "true");

    const calls = invoke.mock.calls.length;
    view.rerender(<Harness variant="thirteen" />);
    await waitFor(() => expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "false"));
    expect(invoke).toHaveBeenCalledTimes(calls);
    view.unmount();
    render(<Harness variant="thirteen" />);
    expect(screen.getByRole("button", { name: "星盘样式" })).toHaveAttribute("aria-expanded", "true");
  });
  it("保留隐藏分盘时，古典设置只由当前页提交一次", async () => {
    const view = render(<Harness variant="thirteen" />);
    await screen.findByLabelText("分盘轮盘");
    view.rerender(<Harness variant="twelve" />);
    await waitFor(() => expect(invoke.mock.calls.some(([, request]) => request.method === "chart12")).toBe(true));
    recalc.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
    const popup = screen.getByRole("dialog", { name: "显示与样式" });
    fireEvent.click(within(popup).getByRole("radio", { name: "真交点" }));
    await waitFor(() => expect(recalc).toHaveBeenCalledTimes(1));
    expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({ westNodeType: "true" }));
    view.rerender(<Harness variant="thirteen" />);
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({
      method: "chart13", params: expect.objectContaining({ westNodeType: "true" }),
    })));
    expect(recalc).toHaveBeenCalledTimes(1);
  });
  it.each(["thirteen", "twelve"])("%s 轮盘提供参考端设置抽屉并与侧栏共用显示选项", async variant => {
    render(<Harness variant={variant}/>);
    const wheel = await screen.findByLabelText("分盘轮盘");
    expect(wheel).toHaveAttribute("data-toolbar", "false");
    expect(wheel).toHaveAttribute("data-legend", "false");
    fireEvent.click(screen.getByRole("button", { name: "相位设置" }));
    const aspects = await screen.findByRole("dialog", { name: "相位设置" });
    fireEvent.click(within(aspects).getByRole("checkbox", { name: /45º/ }));
    expect(JSON.parse(wheel.getAttribute("data-aspects") || "[]")).toContain("Asp45");
    fireEvent.click(within(aspects).getByRole("button", { name: "关闭抽屉" }));
    fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
    const settings = await screen.findByRole("dialog", { name: "星盘设置" });
    fireEvent.click(within(settings).getByRole("checkbox", { name: "相位线" }));
    expect(screen.getByLabelText("分盘轮盘")).toHaveTextContent("false");
    expect(within(screen.getByRole("region", { name: "命盘设置", hidden: true })).getByRole("checkbox", { name: "相位线", hidden: true })).not.toBeChecked();
  });

  it("轮盘抽屉中的古典设置触发重算，等待期间保留抽屉和当前选择", async () => {
    let finish!: (result: unknown) => void;
    invoke.mockResolvedValueOnce({chart:{chart:{objects:[{id:"Sun",lon:1}],houses:[{id:"House1",lon:0}]},params}})
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<Harness />); await screen.findByLabelText("分盘轮盘");
    fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
    const dialog = await screen.findByRole("dialog", { name: "星盘设置" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "真交点" }));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ westNodeType: "true" }) })));
    expect(screen.getByRole("dialog", { name: "星盘设置" })).toBeVisible();
    expect(within(dialog).getByRole("radio", { name: "真交点" })).toBeChecked();
    finish({chart:{chart:{objects:[{id:"Sun",lon:1}],houses:[{id:"House1",lon:0}]},params}});
    await screen.findByLabelText("分盘轮盘");
    expect(screen.getByRole("dialog", { name: "星盘设置" })).toBeVisible();
  });
  it.each(["thirteen", "twelve"])("%s 快捷相位选择立即更新轮盘并保留设置", async variant => {
    const view = render(<Harness variant={variant}/>);
    const wheel = await screen.findByLabelText("分盘轮盘");
    const calls = invoke.mock.calls.length;
    fireEvent.click(screen.getByText("快捷切换"));
    fireEvent.click(screen.getByRole("checkbox", { name: "60º（P）" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "45º（O）" }));
    await waitFor(() => expect(JSON.parse(wheel.getAttribute("data-aspects") || "[]")).toEqual(expect.arrayContaining(["Asp0", "Asp45"])));
    expect(JSON.parse(wheel.getAttribute("data-aspects") || "[]")).not.toContain("Asp60");
    expect(invoke).toHaveBeenCalledTimes(calls);
    view.unmount();
    render(<Harness variant={variant}/>);
    expect(JSON.parse((await screen.findByLabelText("分盘轮盘")).getAttribute("data-aspects") || "[]")).toContain("Asp45");
  });
  it.each(["thirteen", "twelve"])("%s 展示设置栏并让样式与相位开关作用于轮盘", async variant => {
    render(<Harness variant={variant}/>);
    expect(await screen.findByLabelText("分盘轮盘")).toHaveTextContent("classic/current/");
    expect(screen.getByRole("region",{name:"命盘设置"})).toBeVisible();
    expect(screen.queryByLabelText("宫制")).toBeNull();
    expect(screen.queryByLabelText("黄道")).toBeNull();
    chooseSelectOption("盘面美术", "中世纪盘");
    expect(screen.getByLabelText("分盘轮盘")).toHaveTextContent("medieval/current/");
    expect(screen.getByRole("combobox", { name: "外环样式" })).toBeDisabled();
    chooseSelectOption("盘面美术", "经典圆盘");
    chooseSelectOption("外环样式", "经典");
    expect(screen.getByLabelText("分盘轮盘")).toHaveTextContent("classic/original/");
    const aspects = screen.getByRole("checkbox", { name: "相位线" });
    expect(aspects).toBeChecked();
    fireEvent.click(aspects);
    expect(aspects).not.toBeChecked();
    expect(screen.getByLabelText("分盘轮盘")).toHaveTextContent("false");
  });
  it.each(["thirteen", "twelve"])("%s 的显示弹层提供古典口径，并把修改和恢复默认值传入实际计算", async variant => {
    render(<Harness variant={variant} />); await screen.findByLabelText("分盘轮盘");
    expect(screen.getByRole("button", { name: "宫位与黄道" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
    const popup = screen.getByRole("dialog", { name: "显示与样式" });
    expect(within(popup).getByRole("checkbox", { name: "相位线" })).toBeChecked();
    fireEvent.click(within(popup).getByRole("radio", { name: "真交点" }));
    await waitFor(() => expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({ westNodeType: "true" })));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ westNodeType: "true" }) })));
    fireEvent.click(within(popup).getByRole("radio", { name: "平交点" }));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ westNodeType: "mean" }) })));
    chooseSelectOption("恒星平轨值", "3°");
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ starOrb: 3 }) })));
  });
  it("时间、地点和流派变更传回母盘并重算实际分盘", async () => {
    render(<Harness/>); await screen.findByLabelText("分盘轮盘");
    fireEvent.doubleClick(screen.getByRole("button",{name:"分盘时间"}));
    fireEvent.change(screen.getByLabelText("分盘快捷时间"),{target:{value:"19900102130405"}});
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native",expect.objectContaining({params:expect.objectContaining({date:"1990/01/02",time:"13:04:05"})})));
    expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-02",time:"13:04:05",latitude:30,longitude:120}));
    chooseSelectOption("时间步长", "四分钟");
    fireEvent.click(screen.getByRole("button", { name: "时间前进" }));
    await waitFor(() => expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-02",time:"13:08:05"})));
    fireEvent.click(screen.getByRole("button",{name:/选择地点/}));
    fireEvent.click(screen.getByRole("button",{name:"选择伦敦"}));
    await waitFor(() => expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({latitude:51.5,longitude:-0.12,zone:"+00:00",cityName:"伦敦"})));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native",expect.objectContaining({params:expect.objectContaining({lat:51.5,lon:-0.12,zone:"+00:00"})})));
    chooseSelectOption("分盘流派预设", "Ptolemy");
    await waitFor(() => expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({hsys:9,zodiacal:0,termsVariant:1,triplicity:"Ptolemaic",lotReversal:0,sectBuffer:"ptolemy5",orbs:{Venus:7}})));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native",expect.objectContaining({params:expect.objectContaining({termsVariant:1,triplicity:"Ptolemaic",lotReversal:0,sectBuffer:"ptolemy5",orbs:{Venus:7}})})));
  });
  it.each(["thirteen", "twelve"])("%s 的单多盘入口和时间弹层遵循参考端", async variant => {
    render(<Harness variant={variant}/>); await screen.findByLabelText("分盘轮盘");
    expect(screen.getByRole("button",{name:"单盘"})).toHaveAttribute("aria-pressed","true");
    fireEvent.click(screen.getByRole("button",{name:"多盘"}));
    expect(openMulti).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button",{name:"分盘时间"}));
    chooseSelectOption("时区", "-05:00");
    await waitFor(() => expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({zone:"-05:00"})));
    chooseSelectOption("纪元", "BC");
    await waitFor(() => expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({date:"-1990-01-01",ad:-1})));
    chooseSelectOption("纪元", "AD");
    await waitFor(() => expect(recalc).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-01",ad:1})));
  });
  it("本命重算期间保留时间弹层，可连续编辑且不显示旧分盘", async () => {
    const pending: { params: any; resolve: (value: any) => void }[] = [];
    native.mockImplementation(({ params: request }) => request.time === "12:00:00"
      ? Promise.resolve({ ...chart, params: request })
      : new Promise(resolve => pending.push({ params: request, resolve })));
    function QuantHarness() {
      const [source, setSource] = useState({ ...chart, result: { tnp: [] } });
      return <AuxiliaryChartBoard chart={source} variant="thirteen" onRecalculate={(next: any) => setSource({ ...source, params: next })} />;
    }
    render(<QuantHarness />); await screen.findByLabelText("分盘轮盘");
    fireEvent.click(screen.getByRole("button", { name: "分盘时间" }));
    chooseSelectOption("分钟", "1分");
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(screen.getByRole("dialog", { name: "分盘时间编辑器" })).toBeVisible();
    expect(screen.queryByLabelText("分盘轮盘")).toBeNull();
    chooseSelectOption("分钟", "2分");
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[0].resolve({ ...chart, params: pending[0].params });
    await Promise.resolve();
    expect(screen.queryByLabelText("分盘轮盘")).toBeNull();
    pending[1].resolve({ ...chart, params: pending[1].params });
    expect(await screen.findByLabelText("分盘轮盘")).toBeVisible();
    expect(screen.getByRole("dialog", { name: "分盘时间编辑器" })).toBeVisible();
    expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ time: "12:02:00" }) }));
  });
});
