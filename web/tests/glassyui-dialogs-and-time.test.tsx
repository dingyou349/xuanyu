import React, { createRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import PlanetariumBabylon from "../src/planetarium/PlanetariumBabylon";
import { DateTime } from "../src/planetarium/dateTime";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { QiZhengSettingsSidebar } from "../src/renderers/qizheng/QiZhengSettingsSidebar";
import { chooseSelectOption, chooseSelectValue, openSelect } from "./helpers/select";

vi.mock("../src/planetarium/PlanetariumRenderer", () => ({
  default: class {}, asterismColor: vi.fn(), toSkyVector: vi.fn(), toSkyVectorInto: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem("xuanyu:qizheng-view-mode");
  localStorage.removeItem("xuanyu:qizheng-pin-settings");
  localStorage.removeItem("xuanyu.studio.qizheng.viewMode");
  localStorage.removeItem("xuanyu.studio.qizheng.pinnedSidebar");
});

function mountAt(time: DateTime) {
  const prototype = PlanetariumBabylon.prototype as unknown as {
    componentDidMount: () => void;
    requestState: (options: unknown) => void;
  };
  vi.spyOn(prototype, "componentDidMount").mockImplementation(() => {});
  const request = vi.spyOn(prototype, "requestState").mockImplementation(() => {});
  const ref = createRef<PlanetariumBabylon>();
  render(<PlanetariumBabylon ref={ref} fields={{ time: { value: time }, zone: { value: time.zone } }} />);
  return { ref, request };
}

const qizhengChart = { kind: "qizhengkin", params: {} };
const pressEscape = () => fireEvent.keyDown(document.activeElement!, { key: "Escape" });

describe("天文馆时间编辑", () => {
  it("使用共享观测浮层，白昼和民用晨昏下提高底色密度", () => {
    const { ref } = mountAt(new DateTime({ year: 2024, month: 6, date: 1, hour: 12, zone: "+08:00" }));
    const readout = screen.getByText("JD").parentElement;
    expect(readout).toHaveAttribute("data-canvas-glass", "dense");
    for (const [mode, material] of [["night", "standard"], ["day", "dense"], ["civilTwilight", "dense"]]) {
      act(() => ref.current!.setState({ data: { sky: { mode } } }));
      expect(readout).toHaveAttribute("data-canvas-glass", material);
    }
  });

  it("四分钟步进立即更新观测钟面，确定立即提交完整天空请求并恢复焦点", async () => {
    const { ref, request } = mountAt(new DateTime({ year: 1999, month: 12, date: 31, hour: 23, minute: 59, second: 59, zone: "+05:30" }));
    const trigger = screen.getByRole("button", { name: /^修改观测时间/ });
    trigger.focus(); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "调整观测时间" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(within(dialog).getByRole("combobox", { name: "时区" })).toHaveTextContent("+05:30");
    openSelect("观测时间步长");
    expect(screen.getAllByRole("option").map((option) => option.getAttribute("data-value"))).toEqual(["1y", "1mo", "1d", "1h", "4m"]);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "观测时间步长" }), { key: "Escape" });
    fireEvent.click(within(dialog).getByRole("button", { name: "观测时间向后" }));
    expect(ref.current!.state.time.format("YYYY-MM-DD HH:mm:ss")).toBe("2000-01-01 00:03:59");
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ requestKind: "full", reason: "time-edit" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "调整观测时间" })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("编辑字段及完整时区即时更新钟面，确定前采用去抖，Esc 关闭并恢复焦点", async () => {
    const { ref, request } = mountAt(new DateTime({ year: 2024, month: 12, date: 31, hour: 12, zone: "+08:00" }));
    const trigger = screen.getByRole("button", { name: /^修改观测时间/ });
    trigger.focus(); fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "调整观测时间" });
    chooseSelectOption("月份", "3月"); chooseSelectOption("日期", "5");
    chooseSelectOption("小时", "8点"); chooseSelectOption("分钟", "6分"); chooseSelectOption("秒", "4秒"); chooseSelectOption("时区", "+05:30");
    expect(ref.current!.state.time.format("YYYY-MM-DD HH:mm:ss")).toBe("2024-03-05 08:06:04");
    expect(ref.current!.state.time.zone).toBe("+05:30");
    expect(request).not.toHaveBeenCalled();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "调整观测时间" })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("年步进跨越公元纪年时没有零年", async () => {
    const { ref } = mountAt(new DateTime({ ad: -1, year: 1, month: 12, date: 15, hour: 12, zone: "+08:00" }));
    fireEvent.click(screen.getByRole("button", { name: /^修改观测时间/ }));
    const dialog = await screen.findByRole("dialog", { name: "调整观测时间" });
    chooseSelectValue("观测时间步长", "1y");
    fireEvent.click(within(dialog).getByRole("button", { name: "观测时间向后" }));
    expect(ref.current!.state.time.ad).toBe(1); expect(ref.current!.state.time.year).toBe(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "观测时间向前" }));
    expect(ref.current!.state.time.ad).toBe(-1); expect(ref.current!.state.time.year).toBe(1);
  });

  it("步进不会越过天文馆支持的年份范围", async () => {
    const { ref, request } = mountAt(new DateTime({ year: 16799, month: 1, date: 1, hour: 12, zone: "+08:00" }));
    fireEvent.click(screen.getByRole("button", { name: /^修改观测时间/ }));
    const dialog = await screen.findByRole("dialog", { name: "调整观测时间" });
    chooseSelectValue("观测时间步长", "1y");
    fireEvent.click(within(dialog).getByRole("button", { name: "观测时间向后" }));
    expect(ref.current!.state.time.year).toBe(16799);
    expect(within(dialog).getByRole("alert")).toHaveTextContent("年份超出范围");
    expect(request).not.toHaveBeenCalled();
  });
});

describe("果老七政玻璃窗口与抽屉", () => {
  it("统一参数设置抽屉有独立焦点，可用关闭按钮与 Escape 关闭", async () => {
    render(<QiZhengStudio chart={qizhengChart} result={{}} />);
    const trigger = screen.getByRole("button", { name: "七政参数设置" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "七政参数设置抽屉" });
    expect(within(dialog).getByLabelText("常用显示开关")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "关闭抽屉" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "七政参数设置抽屉" })).not.toBeInTheDocument());
  });

  it("神煞筛选保留勾选和恢复全选，关闭后返回入口", async () => {
    const changed = vi.fn();
    function Fixture() {
      const [display, setDisplay] = useState<Record<string, any>>({});
      return (
        <QiZhengSettingsSidebar
          fields={{}}
          display={display}
          onFieldsChange={() => {}}
          onDisplayChange={(patch) => {
            changed(patch);
            setDisplay((old) => ({ ...old, ...patch }));
          }}
        />
      );
    }
    render(<Fixture />);
    fireEvent.click(screen.getByRole("tab", { name: "显示" }));
    const trigger = screen.getByRole("button", { name: /神煞与容许度筛选/ });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "盘面显示与神煞筛选" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    const checkbox = within(within(dialog).getByRole("group", { name: "本命神煞" })).getByRole("checkbox", { name: "劫杀" });
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);
    expect(changed).toHaveBeenLastCalledWith({ hiddenGodsBirth: ["劫杀"] });
    fireEvent.click(within(dialog).getByRole("button", { name: "恢复全选" }));
    expect(changed).toHaveBeenLastCalledWith({ hiddenGodsBirth: [], hiddenGodsTransit: [] });
    expect(checkbox).toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", { name: "完成" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("资料速查在一个窗口内提供七类立成表并支持键盘切换", async () => {
    render(<QiZhengStudio chart={qizhengChart} result={{}} />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    fireEvent.click(screen.getByRole("button", { name: "七政参数设置" }));
    const drawer = await screen.findByRole("dialog", { name: "七政参数设置抽屉" });
    fireEvent.click(within(drawer).getByRole("tab", { name: "显示" }));
    const trigger = within(drawer).getByRole("button", { name: "七政四余 · 资料速查" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: /七政四余 · 资料速查/ });
    const scope = within(dialog);
    const tab = scope.getByRole("tab", { name: "二十八宿", selected: true });
    expect(within(scope.getByRole("tabpanel", { name: "二十八宿" })).getAllByRole("row")).toHaveLength(29);
    tab.focus();
    fireEvent.keyDown(tab, { key: "ArrowRight" });
    const palaceTab = scope.getByRole("tab", { name: "十二宫" });
    await waitFor(() => expect(palaceTab).toHaveFocus());
    fireEvent.click(palaceTab);
    expect(within(scope.getByRole("tabpanel", { name: "十二宫" })).getAllByRole("row")).toHaveLength(13);
    for (const [title, rows] of [["庙旺", 8], ["化曜", 22], ["四余", 5], ["洞微大限", 13], ["流派对照", 5]] as const) {
      fireEvent.click(scope.getByRole("tab", { name: title }));
      expect(within(scope.getByRole("tabpanel", { name: title })).getAllByRole("row")).toHaveLength(rows);
    }
    pressEscape();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /七政四余 · 资料速查/ })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("设置抽屉中的嵌套筛选分层关闭并恢复焦点", async () => {
    function Fixture() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>打开七政设置</button>
          <QiZhengStudio chart={qizhengChart} result={{}} showMobileDrawer={open} setShowMobileDrawer={setOpen} />
        </>
      );
    }
    render(<Fixture />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    const trigger = screen.getByRole("button", { name: "打开七政设置" });
    trigger.focus();
    fireEvent.click(trigger);
    const drawer = await screen.findByRole("dialog", { name: "七政参数设置抽屉" });
    fireEvent.click(within(drawer).getByRole("tab", { name: "显示" }));
    const filterTrigger = within(drawer).getByRole("button", { name: /神煞与容许度筛选/ });
    filterTrigger.focus();
    fireEvent.click(filterTrigger);
    const filter = await screen.findByRole("dialog", { name: "盘面显示与神煞筛选" });
    await waitFor(() => expect(filter.contains(document.activeElement)).toBe(true));
    pressEscape();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "盘面显示与神煞筛选" })).not.toBeInTheDocument());
    expect(filterTrigger).toHaveFocus();
    fireEvent.click(within(drawer).getByRole("button", { name: "关闭抽屉" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "七政参数设置抽屉" })).not.toBeInTheDocument());
  });
});
