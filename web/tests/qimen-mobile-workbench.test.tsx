import React, { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QiMenNinePalaceBoard } from "../src/renderers/QiMenNinePalaceBoard";
import { QiMenJinhanNativeBoard } from "../src/renderers/qimen/QiMenJinhanNativeBoard";
import { chooseSelectValue } from "./helpers/select";
import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import jinhanSource from "../../rust/horosa-qimen/test-data/qimen-jinhan-birth-original-source-oracle.json";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lon: 120, lat: 30,
  options: { paiPanType: 3, qijuMethod: "chaibu" } };
const chart = { params, result: { selected: {
  排局: "阳遁一局", 節氣: "冬至", 旬首: "戊",
  值符值使: { 值符星宮: ["天蓬", "坎"], 值使門宮: ["休门", "坎"] },
  神: { 坎: "值符" }, 星: { 坎: "天蓬" }, 門: { 坎: "休门" },
  天盤: { 坎: "戊" }, 地盤: { 坎: "戊" },
} } };

beforeEach(() => vi.stubGlobal("matchMedia", (query: string) => ({
  media: query, matches: query === "(max-width: 767px)",
  addEventListener: vi.fn(), removeEventListener: vi.fn(),
})));
afterEach(() => vi.unstubAllGlobals());

it("关闭手机参数后快捷起局仍取最新设置，此刻按盘面时区起局", () => {
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(new Date("2026-11-16T23:30:00Z"));
  const recalculate = vi.fn(), save = vi.fn();
  const view = render(<TechniqueQuickFunctionsProvider kind="qimen">
    <QiMenNinePalaceBoard chart={{...chart, params:{...params, zone:"-05:00"}}}
      onRecalculate={recalculate} onSave={save} />
  </TechniqueQuickFunctionsProvider>);
  try {
    const quick = within(screen.getByRole("group", {name:"遁甲快捷功能"}));
    fireEvent.click(screen.getByRole("button", {name:"遁甲参数"}));
    chooseSelectValue("起局", "zhirun");
    fireEvent.click(within(screen.getByRole("dialog", {name:"遁甲参数"})).getByRole("button", {name:"关闭"}));
    recalculate.mockClear();
    fireEvent.click(quick.getByRole("button", {name:"起局"}));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"1990-01-01", zone:"-05:00",
      options:expect.objectContaining({qijuMethod:"zhirun"})}));
    fireEvent.click(quick.getByRole("button", {name:"此刻起局"}));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({date:"2026-11-16", time:"18:30:00", zone:"-05:00",
      options:expect.objectContaining({qijuMethod:"zhirun"})}));
    fireEvent.click(quick.getByRole("button", {name:"保存"}));
    expect(save).toHaveBeenCalledOnce();
  } finally { view.unmount(); vi.useRealTimers(); }
});

it("手机盘面、参数和判读共享选择，外部入口也能打开设置", () => {
  const recalculate = vi.fn();
  function Workspace() {
    const [open, setOpen] = useState(false);
    return <><button onClick={() => setOpen(true)}>外部设置入口</button>
      <QiMenNinePalaceBoard chart={chart} onRecalculate={recalculate}
        showMobileDrawer={open} setShowMobileDrawer={setOpen} /></>;
  }
  const view = render(<Workspace />);
  try {
    expect(screen.getByRole("grid", { name: "奇门九宫方阵盘" })).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "遁甲参数" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
    expect(screen.getByText("左右滑动查看")).toBeVisible();
    expect(screen.getByRole("grid", { name: "奇门九宫方阵盘" }).parentElement).toHaveClass("is-zoomed");
    fireEvent.click(screen.getByRole("button", { name: "适合屏幕" }));
    const cell = screen.getByRole("button", { name: "坎宫详细格局" });
    cell.focus();
    fireEvent.click(cell);
    expect(cell).toHaveAttribute("aria-pressed", "true");
    const details = screen.getByRole("dialog", { name: "遁甲判读" });
    expect(within(details).getByRole("tab", { name: /坎宫剖析/ })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "遁甲参数" }));
    let settings = screen.getByRole("dialog", { name: "遁甲参数" });
    chooseSelectValue("起局", "zhirun");
    expect(within(settings).getByRole("combobox", { name: "起局" })).toHaveTextContent("置闰");
    expect(recalculate).toHaveBeenCalled();
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "外部设置入口" }));
    settings = screen.getByRole("dialog", { name: "遁甲参数" });
    expect(within(settings).getByRole("combobox", { name: "起局" })).toHaveTextContent("置闰");
  } finally { view.unmount(); }
});

it("金函盘同样在手机使用底部参数与判读，保留所选宫位", () => {
  const pan = jinhanSource.cases.find(item => item.nativeInput.options.jinhanMenPai === "book")!.expected;
  const view = render(<QiMenJinhanNativeBoard chart={{ params, result: { pan } } as any} />);
  try {
    expect(screen.getByLabelText("金函日家奇门九宫")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "金函巽宫" }));
    fireEvent.click(screen.getByRole("button", { name: "遁甲判读" }));
    const details = screen.getByRole("dialog", { name: "遁甲判读" });
    expect(within(details).getByRole("tab", { name: /巽宫剖析/ })).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "遁甲参数" }));
    expect(screen.getByRole("dialog", { name: "遁甲参数" })).toBeVisible();
  } finally { view.unmount(); }
});
